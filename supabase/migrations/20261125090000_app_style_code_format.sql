-- 앱 스타일 번호: 목록(Q1~Q5, B1~B6, G1~G9)을 DB 에 적지 않고 "형식"만 확인한다.
--   스타일 목록은 /shared/app-styles.js 와 app-styles.css 두 곳에서만 관리한다(더하거나 지울 때 DB 를 바꾸지 않아도 됨).
--   형식: 영문 대문자 1글자(분류) + 숫자 1~2자리. 목록에 없는 번호는 화면이 기본(애플) 스타일로 보여 준다.
alter table public.apps drop constraint if exists apps_style_code_check;
alter table public.apps add constraint apps_style_code_check
  check (style_code is null or style_code ~ '^[A-Z][0-9]{1,2}$');
