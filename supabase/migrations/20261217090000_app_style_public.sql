-- 로그인 없는 단독 실행(guest)에도 관리자 앱 등록 표의 앱 스타일을 넣기(2026-12-17)
-- apps 표는 로그인한 교사만 읽는다(익명 읽기 없음). 표의 권한·정책은 그대로 두고,
-- "앱 slug 하나 → 스타일 번호 하나"만 돌려주는 작은 함수를 로그인 없이도 부를 수 있게 한다.
--  - 켜진 앱(is_active)만, 스타일 번호만 돌려준다(이름·설명·순서 등 다른 칸은 보이지 않음)
--  - 없는 앱·꺼진 앱·스타일이 비어 있으면 null
--  - 화면: /shared/app.js 의 initApp(guest) 가 POST /rest/v1/rpc/app_style_of 로 부른다
create or replace function public.app_style_of(p_slug text)
returns text
language sql stable security definer set search_path = ''
as $$
  select a.style_code from public.apps a where a.slug = p_slug and a.is_active limit 1
$$;

revoke all on function public.app_style_of(text) from public;
grant execute on function public.app_style_of(text) to anon, authenticated;
