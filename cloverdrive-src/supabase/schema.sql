-- CloverDrive (a Primer project) Supabase Schema
-- Run this entire script once in Supabase SQL Editor.

create extension if not exists pgcrypto;

-- 1. Subjects table
create table if not exists public.subjects (
  id text primary key,
  name text not null,
  category text not null check (category in ('전공필수', '전공선택', '교양')),
  aliases text[] not null default '{}',
  slots jsonb not null default '[]'::jsonb,
  typical_duration_min int not null default 150,
  created_at timestamptz not null default now()
);

-- 2. Recordings table (append-only for regular users)
create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https?://([a-zA-Z0-9-]+\.)?clovanote\.naver\.com/'),
  subject text not null references public.subjects(id) on update cascade,
  week int,
  week_label text,
  lecture_date text not null,
  professor text,
  recorder text not null default '익명',
  duration_min int check (duration_min is null or (duration_min > 0 and duration_min <= 400)),
  tags text[] not null default '{}',
  note text,
  source text not null default 'web' check (source in ('web', 'kakao')),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_recordings_subject_created
  on public.recordings (subject, created_at desc);

-- 3. Likes table (1 vote per voter_key per recording)
create table if not exists public.likes (
  recording_id uuid not null references public.recordings(id) on delete cascade,
  voter_key text not null,
  created_at timestamptz not null default now(),
  primary key (recording_id, voter_key)
);

-- 4. App settings table (admin_pin is never exposed via public RLS)
create table if not exists public.app_settings (
  id int primary key check (id = 1),
  semester_start_date text not null default '2026-09-01',
  admin_pin text not null default '0000'
);

-- 5. Activity logs table (admin-only read via RPC)
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null check (action in ('create', 'refresh', 'admin_edit', 'hide', 'restore')),
  actor text not null default '익명',
  recording_id uuid references public.recordings(id) on delete set null,
  subject_id text,
  week_label text,
  summary text not null,
  source text not null default 'web',
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created_at
  on public.activity_logs (created_at desc);

-- Seed initial subjects
insert into public.subjects (id, name, category, aliases, slots, typical_duration_min)
values
  ('med-research-3', '의과학연구기초III', '전공필수', array['의과연', '의과학연구기초'], '[{"weekday": 1, "start": "15:00", "end": "17:45"}]'::jsonb, 90),
  ('fusion-med', '융합의과학', '전공선택', array['융의공', '융합의공학'], '[{"weekday": 2, "start": "13:30", "end": "16:15"}]'::jsonb, 120),
  ('med-genetics', '의학유전학', '전공필수', array['의유', '유전학'], '[{"weekday": 3, "start": "09:00", "end": "11:45"}]'::jsonb, 150),
  ('social-brain', '사회적뇌와인간행동', '전공필수', array['사뇌인', '사놔인'], '[{"weekday": 3, "start": "13:30", "end": "16:15"}]'::jsonb, 150),
  ('biochem', '생화학', '전공필수', array['생화'], '[{"weekday": 5, "start": "09:00", "end": "11:45"}]'::jsonb, 150),
  ('biochem-lab', '생화학실습', '전공필수', array['생화학 실습', '생화실'], '[{"weekday": 5, "start": "13:30", "end": "17:45"}]'::jsonb, 120)
on conflict (id) do nothing;

insert into public.app_settings (id, semester_start_date, admin_pin)
values (1, '2026-09-01', '0000')
on conflict (id) do nothing;

-- Enable Row Level Security
alter table public.subjects enable row level security;
alter table public.recordings enable row level security;
alter table public.likes enable row level security;
alter table public.app_settings enable row level security;
alter table public.activity_logs enable row level security;

-- Subjects: anyone can read
drop policy if exists "subjects_select_all" on public.subjects;
create policy "subjects_select_all" on public.subjects
  for select using (true);

-- Recordings: anyone can read and insert; NO public update or delete
drop policy if exists "recordings_select_all" on public.recordings;
create policy "recordings_select_all" on public.recordings
  for select using (true);

drop policy if exists "recordings_insert_all" on public.recordings;
create policy "recordings_insert_all" on public.recordings
  for insert with check (true);

-- Likes: anyone can read, insert, and remove their own like
drop policy if exists "likes_select_all" on public.likes;
create policy "likes_select_all" on public.likes
  for select using (true);

drop policy if exists "likes_insert_all" on public.likes;
create policy "likes_insert_all" on public.likes
  for insert with check (true);

drop policy if exists "likes_delete_all" on public.likes;
create policy "likes_delete_all" on public.likes
  for delete using (true);

-- Public settings reader (excludes admin_pin)
create or replace function public.get_public_settings()
returns table (semester_start_date text)
language sql
security definer
set search_path = public
as $$
  select semester_start_date from public.app_settings where id = 1;
$$;

-- Admin PIN verification & privileged operations
create or replace function public.verify_admin_pin(p_pin text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_settings where id = 1 and admin_pin = p_pin
  );
$$;

create or replace function public.trg_log_recording_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subj_name text;
  v_week_lbl text;
begin
  select name into v_subj_name from public.subjects where id = new.subject;
  v_week_lbl := coalesce(nullif(trim(new.week_label), ''), case when new.week is not null then new.week::text || '주차' else '1주차' end);
  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, created_at)
  values (
    'create',
    coalesce(nullif(trim(new.recorder), ''), '익명'),
    new.id,
    new.subject,
    v_week_lbl,
    coalesce(v_subj_name, new.subject) || ' ' || v_week_lbl || ' 녹음 등록 (녹음자 ' || coalesce(nullif(trim(new.recorder), ''), '익명') || ')',
    coalesce(new.source, 'web'),
    coalesce(new.created_at, now())
  );
  return new;
end;
$$;

drop trigger if exists trg_recordings_after_insert on public.recordings;
create trigger trg_recordings_after_insert
  after insert on public.recordings
  for each row
  execute function public.trg_log_recording_insert();

create or replace function public.admin_set_recording_hidden(
  p_pin text,
  p_recording_id uuid,
  p_hidden boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  if not public.verify_admin_pin(p_pin) then
    return false;
  end if;
  update public.recordings
  set hidden = p_hidden
  where id = p_recording_id
  returning * into v_row;

  if not found then
    return false;
  end if;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := coalesce(nullif(trim(v_row.week_label), ''), case when v_row.week is not null then v_row.week::text || '주차' else '1주차' end);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source)
  values (
    case when p_hidden then 'hide' else 'restore' end,
    '관리자',
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 녹음 ' || case when p_hidden then '숨김 처리' else '복원' end || ' (녹음자 ' || v_row.recorder || ')',
    'admin'
  );

  return true;
end;
$$;

create or replace function public.admin_update_recording(
  p_pin text,
  p_recording_id uuid,
  p_subject text,
  p_week int,
  p_week_label text,
  p_lecture_date text,
  p_professor text,
  p_recorder text,
  p_duration_min int,
  p_tags text[],
  p_note text
)
returns public.recordings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  if not public.verify_admin_pin(p_pin) then
    raise exception 'UNAUTHORIZED';
  end if;

  update public.recordings
  set
    subject = coalesce(nullif(trim(p_subject), ''), subject),
    week = p_week,
    week_label = coalesce(nullif(trim(p_week_label), ''), week_label),
    lecture_date = coalesce(nullif(trim(p_lecture_date), ''), lecture_date),
    professor = nullif(trim(p_professor), ''),
    recorder = coalesce(nullif(trim(p_recorder), ''), '익명'),
    duration_min = case when p_duration_min is not null and p_duration_min > 0 then p_duration_min else null end,
    tags = coalesce(p_tags, '{}'),
    note = nullif(trim(p_note), '')
  where id = p_recording_id
  returning * into v_row;

  if not found then
    raise exception 'RECORDING_NOT_FOUND';
  end if;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := coalesce(nullif(trim(v_row.week_label), ''), case when v_row.week is not null then v_row.week::text || '주차' else '1주차' end);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source)
  values (
    'admin_edit',
    '관리자',
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 정보 수정 (녹음자 ' || v_row.recorder || ')',
    'admin'
  );

  return v_row;
end;
$$;

create or replace function public.admin_add_subject(
  p_pin text,
  p_id text,
  p_name text,
  p_category text,
  p_aliases text[],
  p_slots jsonb,
  p_typical_duration int
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.verify_admin_pin(p_pin) then
    return false;
  end if;
  insert into public.subjects (id, name, category, aliases, slots, typical_duration_min)
  values (p_id, p_name, p_category, coalesce(p_aliases, '{}'), coalesce(p_slots, '[]'::jsonb), coalesce(p_typical_duration, 120));
  return true;
end;
$$;

create or replace function public.admin_update_settings(
  p_pin text,
  p_semester_start_date text,
  p_new_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.verify_admin_pin(p_pin) then
    return false;
  end if;
  update public.app_settings
  set
    semester_start_date = coalesce(nullif(trim(p_semester_start_date), ''), semester_start_date),
    admin_pin = coalesce(nullif(trim(p_new_pin), ''), admin_pin)
  where id = 1;
  return true;
end;
$$;

create or replace function public.refresh_recording_metadata(
  p_url text,
  p_subject text,
  p_week int,
  p_week_label text,
  p_lecture_date text,
  p_professor text,
  p_recorder text,
  p_duration_min int,
  p_tags text[],
  p_note text
)
returns public.recordings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  update public.recordings
  set
    subject = coalesce(nullif(trim(p_subject), ''), subject),
    week = coalesce(p_week, week),
    week_label = coalesce(nullif(trim(p_week_label), ''), week_label),
    lecture_date = coalesce(nullif(trim(p_lecture_date), ''), lecture_date),
    professor = coalesce(nullif(trim(p_professor), ''), professor),
    recorder = coalesce(nullif(trim(p_recorder), ''), recorder),
    duration_min = coalesce(p_duration_min, duration_min),
    tags = case
      when p_tags is not null and cardinality(p_tags) > 0 then p_tags
      else tags
    end,
    note = coalesce(nullif(trim(p_note), ''), note)
  where url = p_url
  returning * into v_row;

  if not found then
    raise exception 'RECORDING_NOT_FOUND';
  end if;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := coalesce(nullif(trim(v_row.week_label), ''), case when v_row.week is not null then v_row.week::text || '주차' else '1주차' end);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source)
  values (
    'refresh',
    coalesce(nullif(trim(v_row.recorder), ''), '익명'),
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 정보 갱신 (녹음자 ' || v_row.recorder || ')',
    'bookmarklet'
  );

  return v_row;
end;
$$;

create or replace function public.admin_list_activity_logs(
  p_pin text,
  p_limit int default 100
)
returns table (
  id uuid,
  action text,
  actor text,
  recording_id uuid,
  subject_id text,
  week_label text,
  summary text,
  source text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.verify_admin_pin(p_pin) then
    return;
  end if;

  return query
  select
    l.id,
    l.action,
    l.actor,
    l.recording_id,
    l.subject_id,
    l.week_label,
    l.summary,
    l.source,
    l.created_at
  from public.activity_logs l
  order by l.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 300);
end;
$$;

-- Explicit grants required for Supabase publishable keys
grant usage on schema public to anon, authenticated;
grant select on public.subjects to anon, authenticated;
grant select, insert on public.recordings to anon, authenticated;
grant select, insert, delete on public.likes to anon, authenticated;
grant execute on function public.get_public_settings() to anon, authenticated;
grant execute on function public.verify_admin_pin(text) to anon, authenticated;
grant execute on function public.admin_set_recording_hidden(text, uuid, boolean) to anon, authenticated;
grant execute on function public.admin_update_recording(text, uuid, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_add_subject(text, text, text, text, text[], jsonb, int) to anon, authenticated;
grant execute on function public.admin_update_settings(text, text, text) to anon, authenticated;
grant execute on function public.refresh_recording_metadata(text, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_list_activity_logs(text, int) to anon, authenticated;
