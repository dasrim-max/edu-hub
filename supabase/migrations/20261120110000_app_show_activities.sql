-- 앱의 활동을 따로 보여 줄지. 끄면 그 앱은 홈 "내가 만든 활동"과 수업 흐름 만들기에서 앱 하나로만 보인다.
--   패들렛처럼 교사가 게시판(활동)을 만들고 지우는 앱은 켜고,
--   날씨 게임처럼 활동을 만드는 게 아니라 학생 기록이 쌓이는 앱은 끈다.
alter table public.apps add column if not exists show_activities boolean not null default true;
grant select (show_activities), insert (show_activities), update (show_activities) on public.apps to authenticated;
update public.apps set show_activities = false where slug = 'weather';
