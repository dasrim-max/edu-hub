-- 학생 가명 방식 시험(20261204090000_student_pseudonym.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now());
update profiles set teacher_status='verified', homeroom_grade=3, homeroom_class=2 where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
-- 서버 함수가 정한 것처럼 별명·비밀 그림·잠금을 넣어 둔다(service role 자리)
insert into students (id, teacher_id, grade, class_no, number, nickname, secret_hash, secret_fails, locked_at) values
  ('a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,7,'파란고래', repeat('a',64), 3, now()),
  ('a0000000-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111',3,2,8,null,null,0,null),
  ('b0000000-0000-4000-8000-000000000001','22222222-2222-4222-8222-222222222222',5,1,1,'노란펭귄', repeat('b',64), 3, now());
insert into student_sessions (token_hash, student_id, teacher_id, expires_at, max_expires_at, verify_level) values
  (repeat('c',64),'a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111', now()+interval '20 min', now()+interval '4 hour','picture');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- DB 규칙(역할 없이)
do $$ begin
  begin insert into students(teacher_id,grade,class_no,number) values('11111111-1111-4111-8111-111111111111',3,2,7);
        insert into r(name,pass) values('같은 반 번호 겹침 거부', false);
  exception when unique_violation then insert into r(name,pass) values('같은 반 번호 겹침 거부', true); end;
  begin insert into students(teacher_id,grade,class_no,number) values('11111111-1111-4111-8111-111111111111',3,2,31);
        insert into r(name,pass) values('번호 31 거부', false);
  exception when check_violation then insert into r(name,pass) values('번호 31 거부', true); end;
  begin insert into students(teacher_id,grade,class_no) values('11111111-1111-4111-8111-111111111111',3,2);
        insert into r(name,pass) values('번호 없는 학생 거부', false);
  exception when not_null_violation then insert into r(name,pass) values('번호 없는 학생 거부', true); end;
  begin update students set nickname='파란고래' where id='a0000000-0000-4000-8000-000000000002';
        insert into r(name,pass) values('같은 반 별명 겹침 거부', false);
  exception when unique_violation then insert into r(name,pass) values('같은 반 별명 겹침 거부', true); end;
end $$;
insert into r(name,pass) select '다른 반은 같은 번호 가능', (select count(*) from students where number=1 and teacher_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'))=1;
insert into r(name,pass) select '별명 단어 1,600가지', (select count(*) filter (where part='adj') * count(*) filter (where part='noun') from nickname_words)=1600;
insert into r(name,pass) select '확인 방식 기본값 picture', student_verify_default()='picture';

-- 교사A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 자기 학생만 보임(2명)', (select count(*) from students)=2;
insert into r(name,pass) select '교사A: 번호·별명·잠금 읽기', (select number=7 and nickname='파란고래' and has_secret and locked_at is not null from students where id='a0000000-0000-4000-8000-000000000001');
do $$ declare c int; begin
  update apps set min_verify='picture'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 앱 최소 수준 바꾸기 0건(관리자만)', c=0);
  begin perform secret_hash from students; insert into r(name,pass) values('교사A: 비밀 그림 해시 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 비밀 그림 해시 읽기 거부', true); end;
  begin update students set nickname='아무거나' where id='a0000000-0000-4000-8000-000000000002'; insert into r(name,pass) values('교사A: 별명 직접 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 별명 직접 고치기 거부', true); end;
  begin update students set secret_hash=null; insert into r(name,pass) values('교사A: 비밀 그림 직접 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 비밀 그림 직접 고치기 거부', true); end;
end $$;
insert into students(teacher_id,grade,class_no,number) values('11111111-1111-4111-8111-111111111111',3,2,9);
insert into r(name,pass) select '교사A: 번호로 추가', exists(select 1 from students where number=9);
update students set number=10 where number=9;
insert into r(name,pass) select '교사A: 번호 고치기', exists(select 1 from students where number=10);
select unlock_student('a0000000-0000-4000-8000-000000000001');
insert into r(name,pass) select '교사A: 풀기(잠금·틀린 횟수만 지움)', (select locked_at is null and secret_fails=0 and has_secret and nickname='파란고래' from students where id='a0000000-0000-4000-8000-000000000001');
select reset_student('a0000000-0000-4000-8000-000000000001');
insert into r(name,pass) select '교사A: 다시 정하기(별명·비밀 그림 지움)', (select nickname is null and not has_secret from students where id='a0000000-0000-4000-8000-000000000001');
do $$ begin
  begin perform reset_student('b0000000-0000-4000-8000-000000000001'); insert into r(name,pass) values('교사A: 남의 학생 다시 정하기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 남의 학생 다시 정하기 거부', true); end;
  begin perform unlock_student('b0000000-0000-4000-8000-000000000001'); insert into r(name,pass) values('교사A: 남의 학생 풀기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 남의 학생 풀기 거부', true); end;
  begin perform 1 from nickname_words; insert into r(name,pass) values('교사A: 별명 단어 표 직접 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 별명 단어 표 직접 읽기 거부', true); end;
  begin perform admin_set_student_verify_default('none'); insert into r(name,pass) values('교사A: 관리자 기본값 바꾸기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 관리자 기본값 바꾸기 거부', true); end;
  begin update profiles set student_verify='bad' where id=auth.uid(); insert into r(name,pass) values('교사A: 이상한 확인 방식 거부', false);
  exception when check_violation then insert into r(name,pass) values('교사A: 이상한 확인 방식 거부', true); end;
end $$;
update profiles set student_verify='none' where id=auth.uid();
insert into r(name,pass) select '교사A: 자기 확인 방식 고르기', (select student_verify='none' from profiles where id=auth.uid());

-- 관리자 자리(역할 없이 확인)
reset role;
insert into r(name,pass) select '다시 정하기 → 그 학생 세션 끝남', not exists(select 1 from student_sessions where student_id='a0000000-0000-4000-8000-000000000001');
insert into r(name,pass) select '교사B 학생은 그대로', (select locked_at is not null and has_secret from students where id='b0000000-0000-4000-8000-000000000001');

-- 로그인하지 않은 사용자(학생 브라우저)
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: students·nickname_words 접근 불가', not has_table_privilege('students','select') and not has_table_privilege('nickname_words','select');
insert into r(name,pass) select 'anon: 다시 정하기·풀기·기본값 함수 실행 불가',
  not has_function_privilege('reset_student(uuid)','execute') and not has_function_privilege('unlock_student(uuid)','execute')
  and not has_function_privilege('student_verify_default()','execute') and not has_function_privilege('admin_set_student_verify_default(text)','execute');

reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
