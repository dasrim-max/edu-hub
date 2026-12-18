-- 별명으로 입장 시험(20261218150318_nick_entry.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
-- 세션 발급·1시간·다른 링크 활동 막기(서버 함수 쪽)는 supabase/functions/_shared/student-session.test.ts 에서 본다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now());
update profiles set teacher_status='verified', homeroom_grade=3, homeroom_class=2 where id='11111111-1111-4111-8111-111111111111';
insert into apps (slug, name, url, category, sort_order, is_active) values ('zz-nick-test', '별명 시험 앱', '/zz-nick-test/', 'learning', 999, true);
insert into share_links (id, teacher_id, app_slug, content_id, entry_mode, join_code) values
  ('c0000000-0000-4000-8000-000000000011','11111111-1111-4111-8111-111111111111','zz-nick-test','00000000-0000-4000-8000-00000000a99a','nick','ZZNCK2'),
  ('c0000000-0000-4000-8000-000000000012','11111111-1111-4111-8111-111111111111','zz-nick-test','d0000000-0000-4000-8000-000000000011','nick', null);
-- 명단 학생 1명(번호 있음)
insert into students (id, teacher_id, grade, class_no, number, nickname) values
  ('a0000000-0000-4000-8000-000000000011','11111111-1111-4111-8111-111111111111',3,2,7,'파란고래');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 별명 학생 넣기(서버 함수 자리): L1 에 2명(+세션), L2 에 1명
create or replace function pg_temp.seed() returns void language sql as $$
  delete from students where link_id is not null;
  insert into students (id, teacher_id, grade, class_no, number, nickname, link_id) values
    ('b0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,null,'초록거북','c0000000-0000-4000-8000-000000000011'),
    ('b0000000-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111',3,2,null,'노란펭귄','c0000000-0000-4000-8000-000000000011'),
    ('b0000000-0000-4000-8000-000000000003','11111111-1111-4111-8111-111111111111',3,2,null,'빨간여우','c0000000-0000-4000-8000-000000000012');
  insert into student_sessions (token_hash, student_id, teacher_id, expires_at, max_expires_at, verify_level) values
    (md5(random()::text)||md5(random()::text),'b0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',now()+interval '20 min',now()+interval '1 hour','none');
$$;
create or replace function pg_temp.n(l text) returns int language sql as $$ select count(*)::int from students where link_id = l::uuid $$;
create or replace function pg_temp.sess() returns int language sql as $$
  select count(*)::int from student_sessions where student_id = 'b0000000-0000-4000-8000-000000000001' $$;

select pg_temp.seed();
insert into r(name,pass) select '기본값: 앱 nick_entry 꺼짐', (select not nick_entry from apps where slug='zz-nick-test');
insert into r(name,pass) select '지금 등록된 앱은 모두 별명 입장 꺼짐', not exists(select 1 from apps where nick_entry);
insert into r(name,pass) select '별명 학생(번호 없음) 3명 넣기 + 세션', pg_temp.n('c0000000-0000-4000-8000-000000000011')=2 and pg_temp.n('c0000000-0000-4000-8000-000000000012')=1 and pg_temp.sess()=1;

do $$ begin
  begin insert into students (teacher_id, grade, class_no, number, nickname, link_id) values ('11111111-1111-4111-8111-111111111111',3,2,null,null,'c0000000-0000-4000-8000-000000000011');
        insert into r(name,pass) values('별명 없는 별명 학생 거부', false);
  exception when check_violation then insert into r(name,pass) values('별명 없는 별명 학생 거부', true); end;
  begin insert into students (teacher_id, grade, class_no, number, nickname, link_id) values ('11111111-1111-4111-8111-111111111111',3,2,9,'보라고래','c0000000-0000-4000-8000-000000000011');
        insert into r(name,pass) values('번호가 든 별명 학생 거부', false);
  exception when check_violation then insert into r(name,pass) values('번호가 든 별명 학생 거부', true); end;
  begin insert into students (teacher_id, grade, class_no, number) values ('11111111-1111-4111-8111-111111111111',3,2,null);
        insert into r(name,pass) values('번호 없는 명단 학생 거부', false);
  exception when check_violation then insert into r(name,pass) values('번호 없는 명단 학생 거부', true); end;
  begin insert into students (teacher_id, grade, class_no, number, nickname, link_id) values ('11111111-1111-4111-8111-111111111111',3,2,null,'파란고래','c0000000-0000-4000-8000-000000000011');
        insert into r(name,pass) values('같은 반 명단 학생과 같은 별명 거부', false);
  exception when unique_violation then insert into r(name,pass) values('같은 반 명단 학생과 같은 별명 거부', true); end;
  begin update share_links set entry_mode='weird' where id='c0000000-0000-4000-8000-000000000012';
        insert into r(name,pass) values('이상한 입장 방식 거부', false);
  exception when check_violation then insert into r(name,pass) values('이상한 입장 방식 거부', true); end;
end $$;

-- 링크가 바뀌면 그 링크의 별명 학생(과 세션)만 지워진다
update share_links set expires_at = now() + interval '7 days' where id='c0000000-0000-4000-8000-000000000011';
insert into r(name,pass) select '유효 기간만 늘리면 별명 학생 그대로', pg_temp.n('c0000000-0000-4000-8000-000000000011')=2;
update share_links set is_active=false where id='c0000000-0000-4000-8000-000000000012';
insert into r(name,pass) select '다른 링크를 꺼도 별명 학생 그대로', pg_temp.n('c0000000-0000-4000-8000-000000000011')=2;
insert into r(name,pass) select '끈 링크의 별명 학생은 지워짐', pg_temp.n('c0000000-0000-4000-8000-000000000012')=0;
update share_links set is_active=false where id='c0000000-0000-4000-8000-000000000011';
insert into r(name,pass) select '링크를 끄면 별명 학생·세션 끝 · 명단 학생 그대로',
  pg_temp.n('c0000000-0000-4000-8000-000000000011')=0 and pg_temp.sess()=0 and exists(select 1 from students where id='a0000000-0000-4000-8000-000000000011');
update share_links set is_active=true where id in ('c0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000012');
select pg_temp.seed();
update share_links set class_mode='manual' where id='c0000000-0000-4000-8000-000000000011';
insert into r(name,pass) select '반 입력 방식을 바꾸면 별명 학생 끝', pg_temp.n('c0000000-0000-4000-8000-000000000011')=0;
select pg_temp.seed();
update share_links set join_code='ZZNCK3' where id='c0000000-0000-4000-8000-000000000011';
insert into r(name,pass) select '참여 코드를 새로 만들면 별명 학생 끝', pg_temp.n('c0000000-0000-4000-8000-000000000011')=0;
select pg_temp.seed();
update share_links set entry_mode='student' where id='c0000000-0000-4000-8000-000000000011';
insert into r(name,pass) select '학생별로 바꾸면 별명 학생 끝', pg_temp.n('c0000000-0000-4000-8000-000000000011')=0;
update share_links set entry_mode='nick' where id='c0000000-0000-4000-8000-000000000011';

-- 정리(10분마다): 1시간 지난 별명 학생·기간이 저절로 끝난 링크의 별명 학생
select pg_temp.seed();
update students set created_at = now() - interval '61 minutes' where id='b0000000-0000-4000-8000-000000000002';
alter table share_links disable trigger share_links_end_class_sessions;
update share_links set expires_at = now() - interval '1 minute' where id='c0000000-0000-4000-8000-000000000012';
alter table share_links enable trigger share_links_end_class_sessions;
select private.nick_students_cleanup();
insert into r(name,pass) select '정리: 1시간 지난 별명 학생 지움 · 59분 전 것은 그대로',
  not exists(select 1 from students where id='b0000000-0000-4000-8000-000000000002') and exists(select 1 from students where id='b0000000-0000-4000-8000-000000000001');
insert into r(name,pass) select '정리: 기간이 저절로 끝난 링크의 별명 학생 지움', pg_temp.n('c0000000-0000-4000-8000-000000000012')=0;
insert into r(name,pass) select '정리: 명단 학생은 그대로', exists(select 1 from students where id='a0000000-0000-4000-8000-000000000011');
insert into r(name,pass) select '정리 작업 10분마다 예약됨', exists(select 1 from cron.job where jobname='nick-students-cleanup' and schedule='*/10 * * * *');
update share_links set expires_at = null where id='c0000000-0000-4000-8000-000000000012';

-- 교사(로그인) 권한
select pg_temp.seed();
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사는 별명 학생과 link_id 를 읽을 수 있다(명단 화면에서 빼려고)',
  (select count(*) from students where link_id is not null)=3;
do $$ begin
  begin insert into students (teacher_id, grade, class_no, number, nickname, link_id) values ('11111111-1111-4111-8111-111111111111',3,2,null,'하얀곰','c0000000-0000-4000-8000-000000000011');
        insert into r(name,pass) values('교사는 별명 학생을 직접 만들 수 없다(link_id 권한 없음)', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사는 별명 학생을 직접 만들 수 없다(link_id 권한 없음)', true); end;
  begin update students set link_id = null where id='b0000000-0000-4000-8000-000000000001';
        insert into r(name,pass) values('교사는 link_id 를 바꿀 수 없다', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사는 link_id 를 바꿀 수 없다', true); end;
  begin update students set number = 9 where id='b0000000-0000-4000-8000-000000000001';
        insert into r(name,pass) values('별명 학생에 번호를 붙일 수 없다', false);
  exception when check_violation then insert into r(name,pass) values('별명 학생에 번호를 붙일 수 없다', true); end;
end $$;
select public.renew_share_link('c0000000-0000-4000-8000-000000000011');
insert into r(name,pass) select '별명 링크 QR 새로 만들기 → 별명 학생 끝', pg_temp.n('c0000000-0000-4000-8000-000000000011')=0;
insert into r(name,pass) select '교사는 nick_entry 칸을 읽을 수 있다', (select count(*) from apps where slug='zz-nick-test' and nick_entry = false)=1;

reset role;
set local role anon;
insert into r(name,pass) select '로그인 안 한 사람은 학생 표를 못 읽는다', not has_table_privilege('students','select');
reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
