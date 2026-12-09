-- CloverDrive Build 261208a Migration: 그룹 링크와 username
-- 1) groups: 그룹 목록 (orche = 오케, beomsa = 범죄와사회). 주소 ?key=그룹 id 로 들어온다
-- 2) devices: 그룹 링크로 들어온 기기마다 고유 키 + username
-- 3) recordings: group_id(올린 그룹), is_global(서민재 녹음처럼 모두에게 공개)
-- 4) 녹음 목록은 이제 함수로만 읽는다. 공개 녹음 + 내 그룹 녹음만 돌려주고, 관리자는 전부
-- 5) 녹음 올리기도 함수로만. 그룹은 서버가 기기 키로 정한다(화면에서 속일 수 없게)
-- 주의: 이 SQL을 실행하면 261206b 이하 옛 화면은 녹음 목록을 못 읽어요. 261208a 빌드를 바로 배포하세요.
-- 옛 CloverDrive 프로젝트든 새 Primer 공용 프로젝트(1_setup.sql 다음)든 그대로 실행하면 됩니다. 여러 번 실행해도 안전합니다.

create extension if not exists pgcrypto;

-- 1) groups
create table if not exists public.groups (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);
insert into public.groups (id, name) values
  ('orche', '오케'),
  ('beomsa', '범죄와사회')
on conflict (id) do nothing;
alter table public.groups enable row level security;
drop policy if exists "groups_select_all" on public.groups;
create policy "groups_select_all" on public.groups for select using (true);
grant select on public.groups to anon, authenticated;

-- 2) devices (화면에서 직접 읽거나 쓰지 못함. 함수로만)
create table if not exists public.devices (
  device_key text primary key,
  group_id text not null references public.groups(id) on update cascade,
  username text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
alter table public.devices enable row level security;
revoke all on public.devices from anon, authenticated;

-- 3) recordings 칸
alter table public.recordings add column if not exists group_id text references public.groups(id) on update cascade;
alter table public.recordings add column if not exists is_global boolean not null default false;
create index if not exists idx_recordings_group on public.recordings (group_id);

-- 지금까지의 녹음은 모두 오케 단톡방에서 모은 것: 그룹을 orche로, 서민재 녹음은 모두에게 공개
update public.recordings set group_id = 'orche' where group_id is null;
update public.recordings
  set is_global = true
  where regexp_replace(coalesce(recorder, ''), '\s+', '', 'g') in ('서민재', '민재');

-- 4) 녹음은 이제 표에서 바로 읽거나 넣지 못함
drop policy if exists "recordings_select_all" on public.recordings;
drop policy if exists "recordings_insert_all" on public.recordings;
revoke select, insert on public.recordings from anon, authenticated;

-- 기기 키로 그룹 찾기 (없거나 틀리면 null)
create or replace function public.cd_device_group(p_device_key text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select group_id from public.devices where device_key = nullif(trim(p_device_key), '');
$$;

-- 그룹 링크로 들어와 username을 정하면 기기 키를 발급
create or replace function public.join_group(p_group_id text, p_username text)
returns table (device_key text, group_id text, group_name text, username text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_name text;
  v_user text;
begin
  select g.name into v_name from public.groups g where g.id = lower(trim(p_group_id));
  if v_name is null then
    raise exception 'GROUP_NOT_FOUND';
  end if;
  v_user := left(nullif(trim(p_username), ''), 20);
  if v_user is null then
    raise exception 'USERNAME_REQUIRED';
  end if;
  v_key := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  insert into public.devices (device_key, group_id, username)
  values (v_key, lower(trim(p_group_id)), v_user);
  return query select v_key, lower(trim(p_group_id)), v_name, v_user;
end;
$$;

create or replace function public.get_device(p_device_key text)
returns table (group_id text, group_name text, username text)
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.devices set last_seen_at = now() where device_key = nullif(trim(p_device_key), '');
  return query
  select d.group_id, g.name, d.username
  from public.devices d join public.groups g on g.id = d.group_id
  where d.device_key = nullif(trim(p_device_key), '');
end;
$$;

create or replace function public.set_username(p_device_key text, p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user text := left(nullif(trim(p_username), ''), 20);
begin
  if v_user is null then
    return false;
  end if;
  update public.devices set username = v_user where device_key = nullif(trim(p_device_key), '');
  return found;
end;
$$;

-- 녹음 목록: 공개 녹음 + 내 그룹 녹음. 관리자 PIN이 맞으면 전부
create or replace function public.list_recordings(p_device_key text, p_admin_pin text default null)
returns setof public.recordings
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_group text := public.cd_device_group(p_device_key);
  v_admin boolean := coalesce(nullif(p_admin_pin, ''), null) is not null and public.verify_admin_pin(p_admin_pin);
begin
  return query
  select r.* from public.recordings r
  where v_admin
     or r.is_global
     or (v_group is not null and r.group_id = v_group)
  order by r.created_at desc;
end;
$$;

-- 이미 있는 링크인지 (화면에 안 보이는 다른 그룹 녹음까지 포함해서 검사)
create or replace function public.recording_url_exists(p_urls text[])
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select r.url from public.recordings r where r.url = any(p_urls);
$$;

-- 녹음 올리기 (한 개든 여러 개든). 그룹 링크로 들어온 기기나 관리자만
--  p_rows: [{url, subject, week, week_label, lecture_date, professor, recorder, duration_min, tags, note, source, visibility}]
--  visibility: 관리자만 쓸 수 있음. 'global' | 그룹 id. 없으면 기기 그룹(관리자는 orche)
create or replace function public.add_recordings(p_device_key text, p_admin_pin text, p_rows jsonb)
returns setof public.recordings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group text := public.cd_device_group(p_device_key);
  v_admin boolean := coalesce(nullif(p_admin_pin, ''), null) is not null and public.verify_admin_pin(p_admin_pin);
  v_row jsonb;
  v_vis text;
  v_target_group text;
  v_global boolean;
  v_new public.recordings;
begin
  if v_group is null and not v_admin then
    raise exception 'NO_GROUP';
  end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    v_vis := nullif(trim(v_row->>'visibility'), '');
    v_global := false;
    v_target_group := v_group;
    if v_admin then
      if v_vis = 'global' then
        v_global := true;
        v_target_group := coalesce(v_group, 'orche');
      elsif v_vis is not null and exists (select 1 from public.groups where id = v_vis) then
        v_target_group := v_vis;
      else
        v_target_group := coalesce(v_group, 'orche');
      end if;
    end if;

    insert into public.recordings (
      url, subject, week, week_label, lecture_date, professor, recorder,
      duration_min, tags, note, source, added_by, submitter_key, group_id, is_global
    ) values (
      v_row->>'url',
      v_row->>'subject',
      nullif(v_row->>'week', '')::int,
      nullif(v_row->>'week_label', ''),
      v_row->>'lecture_date',
      nullif(v_row->>'professor', ''),
      coalesce(nullif(trim(v_row->>'recorder'), ''), '익명'),
      nullif(v_row->>'duration_min', '')::int,
      coalesce(array(select jsonb_array_elements_text(coalesce(v_row->'tags', '[]'::jsonb))), '{}'),
      nullif(v_row->>'note', ''),
      coalesce(nullif(v_row->>'source', ''), 'web'),
      case when v_admin then 'admin' else 'user' end,
      nullif(trim(p_device_key), ''),
      v_target_group,
      v_global
    )
    returning * into v_new;
    return next v_new;
  end loop;
end;
$$;

-- 관리자: 녹음 공개 범위 바꾸기 ('global' 또는 그룹 id)
create or replace function public.admin_set_recording_visibility(p_pin text, p_recording_id uuid, p_visibility text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.verify_admin_pin(p_pin) then
    return false;
  end if;
  if p_visibility = 'global' then
    update public.recordings set is_global = true where id = p_recording_id;
  elsif exists (select 1 from public.groups where id = p_visibility) then
    update public.recordings set is_global = false, group_id = p_visibility where id = p_recording_id;
  else
    return false;
  end if;
  return found;
end;
$$;

-- 관리자: 기기(username) 목록
create or replace function public.admin_list_devices(p_pin text)
returns table (group_id text, username text, created_at timestamptz, last_seen_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.verify_admin_pin(p_pin) then
    return;
  end if;
  return query
  select d.group_id, d.username, d.created_at, d.last_seen_at
  from public.devices d
  order by d.last_seen_at desc
  limit 500;
end;
$$;

grant execute on function public.cd_device_group(text) to anon, authenticated;
grant execute on function public.join_group(text, text) to anon, authenticated;
grant execute on function public.get_device(text) to anon, authenticated;
grant execute on function public.set_username(text, text) to anon, authenticated;
grant execute on function public.list_recordings(text, text) to anon, authenticated;
grant execute on function public.recording_url_exists(text[]) to anon, authenticated;
grant execute on function public.add_recordings(text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_set_recording_visibility(text, uuid, text) to anon, authenticated;
grant execute on function public.admin_list_devices(text) to anon, authenticated;
