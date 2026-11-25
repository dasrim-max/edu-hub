-- 새 디자인 적용 DB 시험: 교사 개인 설정, 앱 스타일 번호·색 번호, 앱 사용 기록, 동시에 하나만 진행.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333');
update profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into apps (slug, name, url, category, is_active) values ('zz-test', '시험 앱', '/zz/', 'learning', true);

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;
create temp table ids (a uuid, b uuid) on commit drop; grant all on ids to authenticated, anon;

-- 교사A: 개인 설정
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '개인 설정 기본값(c, quick)', (select palette='c' and home_layout='quick' from profiles where id=auth.uid());
do $$ declare c int; begin
  update profiles set palette='d', home_layout='shelf' where id=auth.uid(); get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 내 화면 색상·홈 방식 저장', c=1);
  update profiles set palette='a' where id='22222222-2222-4222-8222-222222222222'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 다른 교사 설정 수정 0건', c=0);
end $$;
do $$ begin
  begin update profiles set palette='z' where id=auth.uid(); insert into r(name,pass) values('없는 화면 색상 거부', false);
  exception when others then insert into r(name,pass) values('없는 화면 색상 거부', true); end;
end $$;
do $$ begin
  begin update profiles set role='admin' where id=auth.uid(); insert into r(name,pass) values('역할은 여전히 수정 불가', false);
  exception when others then insert into r(name,pass) values('역할은 여전히 수정 불가', true); end;
end $$;

-- 교사A: 앱 사용 기록
select record_app_launch('zz-test'); select record_app_launch('zz-test');
insert into r(name,pass) select '사용 기록 2번 → 이번 주 2회', (select uses from my_app_uses_this_week() where app_slug='zz-test')=2;
do $$ begin
  begin perform record_app_launch('no-such-app'); insert into r(name,pass) values('없는 앱 기록 거부', false);
  exception when others then insert into r(name,pass) values('없는 앱 기록 거부', true); end;
end $$;
insert into r(name,pass) select '사용 기록 표 직접 접근 불가', not has_table_privilege('app_launches','select') and not has_table_privilege('app_launches','insert');

-- 교사A: 동시에 하나만 진행
insert into lesson_flows (teacher_id, title) values ('11111111-1111-4111-8111-111111111111','가'), ('11111111-1111-4111-8111-111111111111','나');
insert into ids select (select id from lesson_flows where title='가'), (select id from lesson_flows where title='나');
insert into lesson_flow_steps (flow_id, teacher_id, position, app_slug, content_id, title) values
  ((select a from ids),'11111111-1111-4111-8111-111111111111',0,'weather','00000000-0000-4000-8000-00000000a99a','날씨 1'),
  ((select b from ids),'11111111-1111-4111-8111-111111111111',0,'weather','00000000-0000-4000-8000-00000000a99a','날씨 2');
select lesson_flow_switch((select a from ids), 0);
select lesson_flow_switch((select b from ids), 0);
insert into r(name,pass) select '다른 수업을 시작하면 앞 수업은 끝남(진행 중 1개)', (select count(*) from lesson_flows where is_live)=1 and (select is_live from lesson_flows where title='나');
select lesson_flow_set_live((select a from ids), true);
insert into r(name,pass) select '수업 시작(set_live)도 앞 수업을 끝냄', (select count(*) from lesson_flows where is_live)=1 and (select is_live from lesson_flows where title='가');
select lesson_flow_set_live((select a from ids), false);
insert into r(name,pass) select '수업 종료 → 진행 중 0개', (select count(*) from lesson_flows where is_live)=0;
select lesson_flow_set_live((select a from ids), true);
insert into r(name,pass) select '되돌리기(다시 시작) → 같은 활동으로', (select is_live and current_step=0 from lesson_flows where title='가');

-- 교사B: 남의 것
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: 교사A 사용 기록 안 보임', not exists (select 1 from my_app_uses_this_week());
do $$ begin
  begin perform lesson_flow_set_live((select a from ids), false); insert into r(name,pass) values('교사B: 교사A 수업 종료 거부', false);
  exception when others then insert into r(name,pass) values('교사B: 교사A 수업 종료 거부', true); end;
end $$;
do $$ declare c int; begin
  update apps set style_code='G4' where slug='zz-test'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사B: 앱 스타일 번호 수정 0건(관리자만)', c=0);
end $$;

-- 관리자: 앱 스타일 번호·색 번호
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ declare c int; begin
  update apps set style_code='G4', color='7' where slug='zz-test'; get diagnostics c = row_count;
  insert into r(name,pass) values('관리자: 스타일 번호·색 번호 저장', c=1);
end $$;
do $$ begin
  begin update apps set style_code='x1' where slug='zz-test'; insert into r(name,pass) values('형식이 아닌 스타일 번호(x1) 거부', false);
  exception when others then insert into r(name,pass) values('형식이 아닌 스타일 번호(x1) 거부', true); end;
end $$;
do $$ begin
  begin update apps set color='11' where slug='zz-test'; insert into r(name,pass) values('없는 색 번호(11) 거부', false);
  exception when others then insert into r(name,pass) values('없는 색 번호(11) 거부', true); end;
end $$;

-- 로그인하지 않은 사용자
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: 사용 기록·조회 함수 실행 불가', not has_function_privilege('record_app_launch(text)','execute') and not has_function_privilege('my_app_uses_this_week()','execute');

-- DB 제약: 함수 밖에서도 진행 중은 교사당 하나
reset role;
do $$ begin
  begin update lesson_flows set is_live=true where teacher_id='11111111-1111-4111-8111-111111111111';
        insert into r(name,pass) values('DB 제약: 진행 중 둘 이상 불가', false);
  exception when unique_violation then insert into r(name,pass) values('DB 제약: 진행 중 둘 이상 불가', true); end;
end $$;

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
