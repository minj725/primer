-- 2026-12-14 CloverDrive 프로젝트(osiwhkjimccznobsejsr)에 이미 적용함. 공용 프로젝트로 옮길 때 다시 실행.
-- 먼작기 기말 비공개 PDF: 버킷은 비공개, 정책 없음(anon은 못 읽음). Edge Function mjk-pdf가 기기 키 확인 뒤 서명 주소를 줌.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mjk-final', 'mjk-final', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false;

create table if not exists public.mjk_pdf_log (
  id bigserial primary key,
  device_key text,
  group_id text,
  file text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
alter table public.mjk_pdf_log enable row level security;
revoke all on public.mjk_pdf_log from anon, authenticated;
