-- 앱 등록 날짜. 교사 홈 앱 목록의 "새로 등록된 앱"(등록한 지 30일 안, NEW 표시)에 쓴다.
--   이미 있던 앱은 이 칸을 더한 날(2026-12-07)로 들어간다(사용자 결정). 관리자 화면에서는 고치지 않는다(읽기만).
alter table public.apps add column if not exists created_at timestamptz not null default now();
grant select (created_at) on public.apps to authenticated;
