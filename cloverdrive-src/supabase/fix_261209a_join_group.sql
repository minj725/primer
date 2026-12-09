-- 261209a: join_group 고침. Supabase는 pgcrypto를 extensions 스키마에 두어 gen_random_bytes를 못 찾았음.
-- SQL Editor에서 이 파일 전체를 한 번 실행하세요. 다른 데이터는 건드리지 않아요.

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
