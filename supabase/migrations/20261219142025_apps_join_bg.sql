-- 학생 입장 화면 배경 그림(2026-12-19, 운영 교사 시안 확인): 앱 하나를 연 학생 초대로 들어오면
-- 입장 화면(/join.html) 뒤에 이 그림을 깔고 글자·단추는 흰 카드 위에. 비어 있으면 쌤허브 공통 배경.
-- 같은 사이트 경로(/...) 또는 https:// 만(첫 화면 사진 shot 과 같은 규칙). 앱 그림은 앱 저장소의 img/ 에 둔다.
alter table public.apps add column if not exists join_bg text;
alter table public.apps drop constraint if exists apps_join_bg_check;
alter table public.apps add constraint apps_join_bg_check
  check (join_bg is null or (char_length(join_bg) <= 300 and (join_bg ~ '^/[^\s]*$' or join_bg ~ '^https://[^\s]+$')));
grant select (join_bg), insert (join_bg), update (join_bg) on public.apps to authenticated;

-- 섬피스 바다모험: 앱 설정 화면 오른쪽 바다 지도
update public.apps set join_bg = '/islands/img/hero-map.webp' where slug = 'islands' and join_bg is null;
