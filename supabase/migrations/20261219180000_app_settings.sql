-- 앱 설정값(2026-12-19, 섬피스 요청·운영 교사 결정): 관리자가 앱마다 바꾸는 숫자 값. 칸 정의(이름·범위·기본값)는 코드(/shared/app-settings.js),
-- 값만 여기에. 빈 객체면 앱 기본값. 쓰기는 지금처럼 관리자 정책(apps_admin_*)만 통과, 읽기는 로그인한 사용자(서버 함수는 service_role).
alter table public.apps add column settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 4000);
grant select (settings), update (settings) on public.apps to authenticated;
