-- 쌤허브 디자인 v1.0
-- 1) 홈 앱 목록 네 번째 방식 catalog(분류 목록 + 앱 진열)를 저장할 수 있게
alter table public.profiles drop constraint if exists profiles_home_layout_check;
alter table public.profiles add constraint profiles_home_layout_check check (home_layout in ('quick', 'tiles', 'shelf', 'catalog'));

-- 2) 앱 카드의 첫 화면 사진 주소(세로 3:4). 같은 사이트 경로(/...) 또는 https:// 만. 비어 있으면 카드에 "화면 준비 중"
alter table public.apps add column if not exists shot text;
alter table public.apps drop constraint if exists apps_shot_check;
alter table public.apps add constraint apps_shot_check
  check (shot is null or (char_length(shot) <= 300 and (shot ~ '^/[^\s]*$' or shot ~ '^https://[^\s]+$')));
-- 앱 표는 칸별로 권한을 준다(읽기: 로그인한 교사, 쓰기: 관리자만 — 행 단위 정책이 막음)
grant select (shot), insert (shot), update (shot) on public.apps to authenticated;
