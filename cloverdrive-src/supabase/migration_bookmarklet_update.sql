-- CloverDrive: Bookmarklet metadata refresh RPC
-- Run this once in Supabase SQL Editor.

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

  return v_row;
end;
$$;

grant execute on function public.refresh_recording_metadata(
  text, text, int, text, text, text, text, int, text[], text
) to anon, authenticated;
