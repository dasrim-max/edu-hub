-- 시험용 앱(설문 poll·보드 padlet) 제거. 화면 폴더(apps/poll, apps/padlet)와 학생용 서버 함수(poll-student, padlet-student)도 함께 지웠다.
-- 정식 앱은 앱별 저장소에서 새로 만들어 쌤허브에 연결한다. 학생용 서버 함수 공통 입구(functions/_shared/student-app.ts)는 남겨 둔다.

-- 1) 수업 흐름에서 두 앱의 단계를 빼고, 남은 단계 번호를 0부터 다시 매긴다(작은 번호부터 옮겨 겹치지 않게)
do $$
declare f uuid; r record; n int;
begin
  for f in select distinct flow_id from public.lesson_flow_steps where app_slug in ('poll', 'padlet') loop
    delete from public.lesson_flow_steps where flow_id = f and app_slug in ('poll', 'padlet');
    n := 0;
    for r in select id from public.lesson_flow_steps where flow_id = f order by position loop
      update public.lesson_flow_steps set position = n where id = r.id;
      n := n + 1;
    end loop;
    -- 보던 단계가 바뀌었을 수 있으니 첫 단계로 돌리고, 학생 화면이 새로 그리도록 전환 번호를 올린다
    update public.lesson_flows set current_step = 0, switch_no = switch_no + 1, updated_at = now() where id = f;
  end loop;
end $$;

-- 2) 링크·활동 기록·사용 기록
delete from public.share_links where app_slug in ('poll', 'padlet');
delete from public.activity_index where app_slug in ('poll', 'padlet');
delete from public.app_launches where app_slug in ('poll', 'padlet');

-- 3) 앱 표와 앱 등록
drop table if exists public.poll_votes, public.poll_polls, public.padlet_posts, public.padlet_boards;
delete from public.apps where slug in ('poll', 'padlet');
