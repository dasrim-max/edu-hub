-- 수업 흐름에 "앱 전체"를 넣을 수 있는 앱 표시.
--   앱 전체 단계는 공통 번호(content_id) 00000000-0000-4000-8000-00000000a99a 로 저장하고, 학생은 그 앱의 첫 화면(활동 고르기)으로 들어간다.
--   앱이 이 번호로 들어온 학생에게 활동 고르기 화면을 보여 줄 수 있을 때만 관리자가 켠다(날씨 게임은 이미 지원).
alter table public.apps add column if not exists app_entry boolean not null default false;
grant select (app_entry), insert (app_entry), update (app_entry) on public.apps to authenticated;
update public.apps set app_entry = true where slug = 'weather';
