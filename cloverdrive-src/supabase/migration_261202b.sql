-- CloverDrive Build 261202b Migration:
-- 1) activity_logs table + insert trigger + backfill
-- 2) admin_update_recording RPC (inline card edit)
-- 3) activity logging inside admin_set_recording_hidden & refresh_recording_metadata
-- 4) admin_list_activity_logs RPC
-- Run this once in Supabase SQL Editor.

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

alter table public.activity_logs enable row level security;

-- Backfill initial create logs for existing recordings (idempotent)
insert into public.activity_logs (action, actor, recording_id, subject_id, week_label, summary, source, created_at)
select
  'create',
  coalesce(nullif(trim(r.recorder), ''), '익명'),
  r.id,
  r.subject,
  coalesce(nullif(trim(r.week_label), ''), case when r.week is not null then r.week::text || '주차' else '1주차' end),
  coalesce(s.name, r.subject) || ' ' ||
    coalesce(nullif(trim(r.week_label), ''), case when r.week is not null then r.week::text || '주차' else '1주차' end) ||
    ' 녹음 등록 (녹음자 ' || coalesce(nullif(trim(r.recorder), ''), '익명') || ')',
  r.source,
  r.created_at
from public.recordings r
left join public.subjects s on s.id = r.subject
where not exists (
  select 1 from public.activity_logs l
  where l.recording_id = r.id and l.action = 'create'
);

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

grant execute on function public.admin_update_recording(text, uuid, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_set_recording_hidden(text, uuid, boolean) to anon, authenticated;
grant execute on function public.refresh_recording_metadata(text, text, int, text, text, text, text, int, text[], text) to anon, authenticated;
grant execute on function public.admin_list_activity_logs(text, int) to anon, authenticated;
