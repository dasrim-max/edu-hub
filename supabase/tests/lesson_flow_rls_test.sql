-- 7단계 RLS 시험: 수업 흐름·시험용 설문·보드. 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"미인증"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;
create temp table ids (flow uuid, poll uuid) on commit drop;   -- 화면처럼 id는 DB가 만들게 두고, 만든 뒤 받아 적는다
grant all on ids to authenticated, anon;

-- 교사A: 수업 흐름을 만들고 단계를 넣는다
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into lesson_flows (teacher_id, title) values ('11111111-1111-4111-8111-111111111111','A의 수업');
insert into poll_polls (teacher_id, question, options) values ('11111111-1111-4111-8111-111111111111','질문','["가","나"]');
insert into padlet_boards (teacher_id, title) values ('11111111-1111-4111-8111-111111111111','보드');
insert into ids select (select id from lesson_flows), (select id from poll_polls);
insert into lesson_flow_steps (flow_id, teacher_id, position, app_slug, content_id, title) values
  ((select flow from ids),'11111111-1111-4111-8111-111111111111',0,'poll','a0000000-0000-4000-8000-000000000001','설문'),
  ((select flow from ids),'11111111-1111-4111-8111-111111111111',1,'padlet','a0000000-0000-4000-8000-000000000002','보드');
insert into r(name,pass) select '교사A: 수업 흐름·단계 만들기', (select count(*) from lesson_flows)=1 and (select count(*) from lesson_flow_steps)=2;
insert into r(name,pass) select '교사A: 전환하면 전환 횟수 1', lesson_flow_switch((select flow from ids),1)=1;
insert into r(name,pass) select '교사A: 같은 단계 다시 전환하면 2, 현재 단계 1', lesson_flow_switch((select flow from ids),1)=2 and (select current_step from lesson_flows)=1;
insert into r(name,pass) select '교사A: 전환하면 진행 중으로 켜짐', (select is_live from lesson_flows);
-- 함수 호출과 상태 조회를 한 문장에 두면 평가 순서가 보장되지 않으므로 나눈다
insert into r(name,pass) select '교사A: 수업 종료(전환 횟수 3)', lesson_flow_set_live((select flow from ids), false)=3;
insert into r(name,pass) select '교사A: 수업 종료 뒤 진행 중 아님', not (select is_live from lesson_flows);
do $$ begin
  begin update lesson_flows set is_live=true; insert into r(name,pass) values('교사A: 진행 상태 직접 수정 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 진행 상태 직접 수정 거부', true); end;
end $$;
do $$ begin
  begin perform lesson_flow_switch((select flow from ids),5); insert into r(name,pass) values('교사A: 없는 단계로 전환 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 없는 단계로 전환 거부', true); end;
end $$;
do $$ begin
  begin update lesson_flows set current_step=0, switch_no=99; insert into r(name,pass) values('교사A: 현재 단계·전환 횟수 직접 수정 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 현재 단계·전환 횟수 직접 수정 거부', true); end;
end $$;
do $$ begin
  begin update lesson_flows set channel_key='x'; insert into r(name,pass) values('교사A: 채널 값 직접 수정 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 채널 값 직접 수정 거부', true); end;
end $$;
do $$ begin
  begin insert into lesson_flow_steps (flow_id, teacher_id, position, app_slug, content_id, title) values ((select flow from ids),'11111111-1111-4111-8111-111111111111',2,'flow','a0000000-0000-4000-8000-000000000003','흐름 안의 흐름');
        insert into r(name,pass) values('교사A: 수업 흐름 안에 수업 흐름 넣기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 수업 흐름 안에 수업 흐름 넣기 거부', true); end;
end $$;
do $$ begin
  begin insert into poll_votes (poll_id, student_id, choice) values ((select poll from ids), gen_random_uuid(), 0);
        insert into r(name,pass) values('교사A: 설문 응답 직접 쓰기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 설문 응답 직접 쓰기 거부', true); end;
end $$;

-- 교사B: A의 것을 보거나 바꿀 수 없다
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: A의 수업 흐름·단계 안 보임', (select count(*) from lesson_flows)=0 and (select count(*) from lesson_flow_steps)=0;
insert into r(name,pass) select '교사B: A의 설문·보드 안 보임', (select count(*) from poll_polls)=0 and (select count(*) from padlet_boards)=0;
do $$ declare c int; begin
  update lesson_flows set title='x'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사B: A의 수업 흐름 수정 0건', c=0);
  delete from lesson_flow_steps; get diagnostics c = row_count;
  insert into r(name,pass) values('교사B: A의 단계 삭제 0건', c=0);
end $$;
do $$ begin
  begin perform lesson_flow_set_live((select flow from ids), true); insert into r(name,pass) values('교사B: A의 수업 시작 거부', false);
  exception when others then insert into r(name,pass) values('교사B: A의 수업 시작 거부', true); end;
end $$;
do $$ begin
  begin perform lesson_flow_switch((select flow from ids),0); insert into r(name,pass) values('교사B: A의 수업 흐름 전환 거부', false);
  exception when others then insert into r(name,pass) values('교사B: A의 수업 흐름 전환 거부', true); end;
end $$;
do $$ begin
  begin insert into lesson_flow_steps (flow_id, teacher_id, position, app_slug, content_id, title) values ((select flow from ids),'22222222-2222-4222-8222-222222222222',3,'poll','a0000000-0000-4000-8000-000000000001','끼워넣기');
        insert into r(name,pass) values('교사B: A의 수업 흐름에 단계 넣기 거부', false);
  exception when others then insert into r(name,pass) values('교사B: A의 수업 흐름에 단계 넣기 거부', true); end;
end $$;

-- 미인증 교사
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ begin
  begin insert into lesson_flows (teacher_id, title) values ('33333333-3333-4333-8333-333333333333','미인증');
        insert into r(name,pass) values('미인증 교사: 수업 흐름 만들기 거부', false);
  exception when others then insert into r(name,pass) values('미인증 교사: 수업 흐름 만들기 거부', true); end;
end $$;

-- 로그인하지 않은 사용자(학생 브라우저가 쓰는 역할)
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: 수업 흐름 표 접근 불가', not has_table_privilege('lesson_flows','select') and not has_table_privilege('lesson_flow_steps','select');
insert into r(name,pass) select 'anon: 전환 함수 실행 불가', not has_function_privilege('lesson_flow_switch(uuid,int)','execute') and not has_function_privilege('lesson_flow_set_live(uuid,boolean)','execute');
insert into r(name,pass) select 'anon: 설문·보드 표 접근 불가', not has_table_privilege('poll_polls','select') and not has_table_privilege('poll_votes','insert')
  and not has_table_privilege('padlet_boards','select') and not has_table_privilege('padlet_posts','insert');

-- 연쇄 삭제: 수업 흐름을 지우면 단계도 지워진다
reset role;
delete from lesson_flows where id=(select flow from ids);
insert into r(name,pass) select '수업 흐름 삭제 시 단계도 삭제', (select count(*) from lesson_flow_steps where flow_id=(select flow from ids))=0;

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
