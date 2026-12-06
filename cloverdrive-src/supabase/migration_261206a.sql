-- CloverDrive Build 261206a Migration
-- 목적: 관리자가 이미 있는 녹음을 실수로 또 추가했을 때, 로그에서 보고 되돌릴 수 있게 한다.
-- 1) recordings: 누가 올렸는지 구분하는 칸 (added_by = 'user' | 'admin', submitter_key = 기기 키)
-- 2) activity_logs: 바뀌기 전/후 내용(before_data, after_data)과 되돌림 표시(reverted_at)
-- 3) 등록 트리거: 관리자 등록이면 로그의 actor를 '관리자'로 남김
-- 4) 수정/갱신/숨김 함수: 바뀌기 전 내용을 로그에 같이 저장
-- 5) admin_revert_activity: 로그 한 줄을 골라 되돌리기
-- Supabase SQL Editor에서 한 번 실행하세요. 여러 번 실행해도 안전합니다.

-- 1) recordings 칸 추가
alter table public.recordings
  add column if not exists added_by text not null default 'user';
alter table public.recordings
  add column if not exists submitter_key text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'recordings_added_by_check'
  ) then
    alter table public.recordings
      add constraint recordings_added_by_check check (added_by in ('user', 'admin'));
  end if;
end $$;

-- 2) activity_logs 칸 추가 + action 종류에 'revert' 추가
alter table public.activity_logs add column if not exists before_data jsonb;
alter table public.activity_logs add column if not exists after_data jsonb;
alter table public.activity_logs add column if not exists reverted_at timestamptz;

alter table public.activity_logs drop constraint if exists activity_logs_action_check;
alter table public.activity_logs
  add constraint activity_logs_action_check
  check (action in ('create', 'refresh', 'admin_edit', 'hide', 'restore', 'revert'));

-- 공통: 로그에 쓸 주차 글자
create or replace function public.cd_week_label(p_week int, p_week_label text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(trim(p_week_label), ''), case when p_week is not null then p_week::text || '주차' else '1주차' end);
$$;

-- 3) 등록 트리거
create or replace function public.trg_log_recording_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subj_name text;
  v_week_lbl text;
  v_is_admin boolean;
begin
  select name into v_subj_name from public.subjects where id = new.subject;
  v_week_lbl := public.cd_week_label(new.week, new.week_label);
  v_is_admin := coalesce(new.added_by, 'user') = 'admin';
  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, after_data, created_at)
  values (
    'create',
    case when v_is_admin then '관리자' else coalesce(nullif(trim(new.recorder), ''), '익명') end,
    new.id,
    new.subject,
    v_week_lbl,
    coalesce(v_subj_name, new.subject) || ' ' || v_week_lbl || ' 녹음 등록 (녹음자 ' || coalesce(nullif(trim(new.recorder), ''), '익명') || ')'
      || case when v_is_admin then ' 관리자가 등록' else '' end,
    case when v_is_admin then 'admin' else coalesce(new.source, 'web') end,
    to_jsonb(new),
    coalesce(new.created_at, now())
  );
  return new;
end;
$$;

-- 4-1) 관리자 수정: 바뀌기 전 내용 저장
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
  v_before public.recordings;
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  if not public.verify_admin_pin(p_pin) then
    raise exception 'UNAUTHORIZED';
  end if;

  select * into v_before from public.recordings where id = p_recording_id;
  if not found then
    raise exception 'RECORDING_NOT_FOUND';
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

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := public.cd_week_label(v_row.week, v_row.week_label);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, before_data, after_data)
  values (
    'admin_edit',
    '관리자',
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 정보 수정 (녹음자 ' || v_row.recorder || ')',
    'admin',
    to_jsonb(v_before),
    to_jsonb(v_row)
  );

  return v_row;
end;
$$;

-- 4-2) 숨김/복원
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
  v_before public.recordings;
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  if not public.verify_admin_pin(p_pin) then
    return false;
  end if;

  select * into v_before from public.recordings where id = p_recording_id;
  if not found then
    return false;
  end if;

  update public.recordings
  set hidden = p_hidden
  where id = p_recording_id
  returning * into v_row;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := public.cd_week_label(v_row.week, v_row.week_label);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, before_data, after_data)
  values (
    case when p_hidden then 'hide' else 'restore' end,
    '관리자',
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 녹음 ' || case when p_hidden then '숨김 처리' else '복원' end || ' (녹음자 ' || v_row.recorder || ')',
    'admin',
    to_jsonb(v_before),
    to_jsonb(v_row)
  );

  return true;
end;
$$;

-- 4-3) 북마클릿 갱신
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
  v_before public.recordings;
  v_row public.recordings;
  v_subj_name text;
  v_week_lbl text;
begin
  select * into v_before from public.recordings where url = p_url;
  if not found then
    raise exception 'RECORDING_NOT_FOUND';
  end if;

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
  where id = v_before.id
  returning * into v_row;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := public.cd_week_label(v_row.week, v_row.week_label);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, before_data, after_data)
  values (
    'refresh',
    coalesce(nullif(trim(v_row.recorder), ''), '익명'),
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' 정보 갱신 (녹음자 ' || v_row.recorder || ')',
    'bookmarklet',
    to_jsonb(v_before),
    to_jsonb(v_row)
  );

  return v_row;
end;
$$;

-- 로그 목록: 새 칸까지 돌려준다 (돌려주는 모양이 바뀌어 먼저 지움)
drop function if exists public.admin_list_activity_logs(text, int);
create function public.admin_list_activity_logs(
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
  created_at timestamptz,
  before_data jsonb,
  after_data jsonb,
  reverted_at timestamptz,
  recording_hidden boolean,
  recording_added_by text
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
    l.created_at,
    l.before_data,
    l.after_data,
    l.reverted_at,
    r.hidden,
    r.added_by
  from public.activity_logs l
  left join public.recordings r on r.id = l.recording_id
  order by l.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 300);
end;
$$;

-- 5) 로그 한 줄 되돌리기
--   등록(create)  → 그 녹음을 숨김 (지우지 않음. 카드 메뉴나 로그에서 다시 복원 가능)
--   수정/갱신     → before_data 내용으로 되돌림
--   숨김/복원     → 반대로
-- 돌려주는 값: 'OK' | 'UNAUTHORIZED' | 'LOG_NOT_FOUND' | 'ALREADY_REVERTED'
--             | 'RECORDING_GONE' | 'NO_SNAPSHOT' | 'NOT_REVERTIBLE'
create or replace function public.admin_revert_activity(
  p_pin text,
  p_log_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_log public.activity_logs;
  v_before public.recordings;
  v_row public.recordings;
  v_snap jsonb;
  v_subj_name text;
  v_week_lbl text;
  v_what text;
begin
  if not public.verify_admin_pin(p_pin) then
    return 'UNAUTHORIZED';
  end if;

  select * into v_log from public.activity_logs where id = p_log_id for update;
  if not found then
    return 'LOG_NOT_FOUND';
  end if;
  if v_log.reverted_at is not null then
    return 'ALREADY_REVERTED';
  end if;
  if v_log.action = 'revert' then
    return 'NOT_REVERTIBLE';
  end if;
  if v_log.recording_id is null then
    return 'RECORDING_GONE';
  end if;

  select * into v_before from public.recordings where id = v_log.recording_id for update;
  if not found then
    return 'RECORDING_GONE';
  end if;

  if v_log.action = 'create' then
    update public.recordings set hidden = true where id = v_before.id returning * into v_row;
    v_what := '등록 되돌림 (숨김)';
  elsif v_log.action in ('admin_edit', 'refresh') then
    v_snap := v_log.before_data;
    if v_snap is null then
      return 'NO_SNAPSHOT';
    end if;
    update public.recordings
    set
      subject = coalesce(v_snap->>'subject', subject),
      week = (v_snap->>'week')::int,
      week_label = v_snap->>'week_label',
      lecture_date = coalesce(v_snap->>'lecture_date', lecture_date),
      professor = v_snap->>'professor',
      recorder = coalesce(v_snap->>'recorder', recorder),
      duration_min = (v_snap->>'duration_min')::int,
      tags = coalesce(array(select jsonb_array_elements_text(v_snap->'tags')), '{}'),
      note = v_snap->>'note'
    where id = v_before.id
    returning * into v_row;
    v_what := case when v_log.action = 'admin_edit' then '수정 되돌림' else '갱신 되돌림' end;
  elsif v_log.action in ('hide', 'restore') then
    update public.recordings
    set hidden = (v_log.action = 'restore')
    where id = v_before.id
    returning * into v_row;
    v_what := case when v_log.action = 'hide' then '숨김 되돌림 (다시 보이기)' else '복원 되돌림 (다시 숨김)' end;
  else
    return 'NOT_REVERTIBLE';
  end if;

  update public.activity_logs set reverted_at = now() where id = v_log.id;

  select name into v_subj_name from public.subjects where id = v_row.subject;
  v_week_lbl := public.cd_week_label(v_row.week, v_row.week_label);

  insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, before_data, after_data)
  values (
    'revert',
    '관리자',
    v_row.id,
    v_row.subject,
    v_week_lbl,
    coalesce(v_subj_name, v_row.subject) || ' ' || v_week_lbl || ' ' || v_what || ' (녹음자 ' || v_row.recorder || ')',
    'admin',
    to_jsonb(v_before),
    to_jsonb(v_row)
  );

  return 'OK';
end;
$$;

grant execute on function public.cd_week_label(int, text) to anon, authenticated;
grant execute on function public.admin_update_recording(text, uuid, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_set_recording_hidden(text, uuid, boolean) to anon, authenticated;
grant execute on function public.refresh_recording_metadata(text, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_list_activity_logs(text, int) to anon, authenticated;
grant execute on function public.admin_revert_activity(text, uuid) to anon, authenticated;
