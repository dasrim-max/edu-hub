-- 5단계 RLS 시험 (21건). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"미인증"}',now(),now());
update profiles set teacher_status='verified', homeroom_grade=3, homeroom_class=2 where id='11111111-1111-4111-8111-111111111111';
update profiles set teacher_status='verified' where id='22222222-2222-4222-8222-222222222222';
insert into students (teacher_id, grade, class_no, number) values
  ('11111111-1111-4111-8111-111111111111',3,2,1),('11111111-1111-4111-8111-111111111111',3,2,2),
  ('22222222-2222-4222-8222-222222222222',5,1,3);
insert into share_links (teacher_id, app_slug, content_id, class_mode) values
  ('11111111-1111-4111-8111-111111111111','sample','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','auto'),
  ('22222222-2222-4222-8222-222222222222','sample','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','manual');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 교사A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 자기 학생만 보임(2명)', (select count(*) from students)=2;
insert into r(name,pass) select '교사A: 다른 교사 학생 검색 안 됨', not exists(select 1 from students where grade=5 and class_no=1 and number=3);
do $$ declare c int; begin
  update students set number=30 where grade=5 and class_no=1 and number=3; get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 다른 교사 학생 수정 0건', c=0);
  delete from students where grade=5 and class_no=1 and number=3; get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 다른 교사 학생 삭제 0건', c=0);
end $$;
insert into r(name,pass) select '교사A: 다른 교사 링크 안 보임', (select count(*) from share_links)=1;
insert into r(name,pass) select '교사A: 학생 세션 표 접근 불가', (select not has_table_privilege('student_sessions','select'));
insert into r(name,pass) select '교사A: 입장 시도 기록 접근 불가', (select not has_table_privilege('student_join_attempts','select'));
insert into r(name,pass) select '교사A: 자기 링크 참여 코드 발급', (select issue_join_code((select id from share_links limit 1)) ~ '^[A-HJ-NP-Z2-9]{6}$');
do $$ begin
  begin perform issue_join_code('00000000-0000-4000-8000-000000000000'); insert into r(name,pass) values('교사A: 남의 링크 참여 코드 발급 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 남의 링크 참여 코드 발급 거부', true); end;
end $$;
do $$ begin
  begin insert into students(teacher_id,grade,class_no,number) values('22222222-2222-4222-8222-222222222222',1,1,1);
        insert into r(name,pass) values('교사A: 다른 교사 명단에 추가 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 다른 교사 명단에 추가 거부', true); end;
end $$;
do $$ begin
  begin insert into students(teacher_id,grade,class_no,number) values('11111111-1111-4111-8111-111111111111',1,1,31);
        insert into r(name,pass) values('교사A: 번호 31 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 번호 31 거부', true); end;
end $$;

-- 로그인하지 않은 사용자(학생 브라우저가 쓰는 역할)
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: students 접근 불가', not has_table_privilege('students','select') and not has_table_privilege('students','insert') and not has_table_privilege('students','delete');
insert into r(name,pass) select 'anon: share_links 접근 불가', not has_table_privilege('share_links','select') and not has_table_privilege('share_links','insert');
insert into r(name,pass) select 'anon: activity_index 접근 불가', not has_table_privilege('activity_index','insert');
insert into r(name,pass) select 'anon: issue_join_code 실행 불가', not has_function_privilege('issue_join_code(uuid)','execute');
insert into r(name,pass) select 'anon: student_sessions 접근 불가', not has_table_privilege('student_sessions','select');

-- 미인증 교사
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ begin
  begin insert into students(teacher_id,grade,class_no,number) values('33333333-3333-4333-8333-333333333333',1,1,1);
        insert into r(name,pass) values('미인증 교사: 학생 등록 거부', false);
  exception when others then insert into r(name,pass) values('미인증 교사: 학생 등록 거부', true); end;
end $$;
do $$ begin
  begin insert into share_links(teacher_id,app_slug,content_id) values('33333333-3333-4333-8333-333333333333','sample','cccccccc-cccc-4ccc-8ccc-cccccccccccc');
        insert into r(name,pass) values('미인증 교사: 링크 만들기 거부', false);
  exception when others then insert into r(name,pass) values('미인증 교사: 링크 만들기 거부', true); end;
end $$;
insert into r(name,pass) select '미인증 교사: 명단 0명', (select count(*) from students)=0;

-- 상한·연쇄 삭제
reset role;
insert into students(teacher_id,grade,class_no,number) select '22222222-2222-4222-8222-222222222222',1+g/900,1+(g/30)%30,1+g%30 from generate_series(0,998) g;
do $$ begin
  begin insert into students(teacher_id,grade,class_no,number) values('22222222-2222-4222-8222-222222222222',6,30,30);
        insert into r(name,pass) values('학생 1000명 상한 작동', false);
  exception when others then insert into r(name,pass) values('학생 1000명 상한 작동', sqlerrm like '%student_limit%'); end;
end $$;
delete from auth.users where id='11111111-1111-4111-8111-111111111111';
insert into r(name,pass) select '교사 삭제 시 학생·링크 연쇄 삭제', not exists(select 1 from students where teacher_id='11111111-1111-4111-8111-111111111111') and not exists(select 1 from share_links where teacher_id='11111111-1111-4111-8111-111111111111');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
