-- 학년 말 자동 삭제 시험(실제 DB 에서 한 트랜잭션, 끝에 되돌림). 마이그레이션 20261205090000 적용 뒤 실행
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"교사C"}',now(),now());
insert into students (teacher_id, grade, class_no, number, created_at) values
 ('33333333-3333-4333-8333-333333333333',4,1,1,'2027-01-31 23:59:00+09'),
 ('33333333-3333-4333-8333-333333333333',5,1,1,'2027-02-01 00:00:00+09'),
 ('33333333-3333-4333-8333-333333333333',5,1,2,'2027-02-27 10:00:00+09');
create temp table r(name text, pass bool) on commit drop;
create temp table d(n int) on commit drop;
insert into d select private.purge_last_year_students('2027-02-28 23:59:00+09');
insert into r select '2월 28일 23:59(한국): 아무것도 안 지움', (select n from d)=0;
select private.purge_last_year_students('2027-03-01 00:10:00+09');
insert into r select '3월 1일: 1월에 만든 학생 지움', not exists(select 1 from students where teacher_id='33333333-3333-4333-8333-333333333333' and grade=4);
insert into r select '3월 1일: 2월에 미리 만든 새 학년 명단은 남음', (select count(*) from students where teacher_id='33333333-3333-4333-8333-333333333333' and grade=5)=2;
insert into r select '교사·학생·익명은 부를 수 없음', not has_function_privilege('authenticated','private.purge_last_year_students(timestamptz)','execute') and not has_function_privilege('anon','private.purge_last_year_students(timestamptz)','execute');
insert into r select '매일 한국 0시 10분 예약', exists(select 1 from cron.job where jobname='purge-last-year-students' and schedule='10 15 * * *');
select string_agg(case when pass then 'PASS ' else 'FAIL ' end || name, E'\n') result, count(*) filter (where not pass) fails from r;
rollback;
