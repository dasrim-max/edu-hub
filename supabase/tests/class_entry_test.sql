-- 학급으로 입장 시험(20261216130000_class_entry.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
-- 세션 발급·만료·허락 안 한 앱 거절(서버 함수 쪽)은 supabase/functions/_shared/student-session.test.ts 에서 본다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update profiles set teacher_status='verified', homeroom_grade=3, homeroom_class=2 where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333');
update profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into apps (slug, name, url, category, sort_order, is_active) values ('zz-class-test', '학급 시험 앱', '/zz-class-test/', 'learning', 999, true);
insert into students (id, teacher_id, grade, class_no, number, nickname) values
  ('a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,7,'파란고래');
-- 교사A 링크 2개: L1 학급으로, L2 학생별
insert into share_links (id, teacher_id, app_slug, content_id, entry_mode, join_code) values
  ('c0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','zz-class-test','00000000-0000-4000-8000-00000000a99a','class','ZZTST2'),
  ('c0000000-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111','zz-class-test','d0000000-0000-4000-8000-000000000001','student', null);

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 세션 넣기(서버 함수 자리): 학급 세션 3개(L1) + 학생 세션 1개
create or replace function pg_temp.seed() returns void language sql as $$
  delete from student_sessions where teacher_id='11111111-1111-4111-8111-111111111111';
  insert into student_sessions (token_hash, kind, student_id, teacher_id, grade, class_no, link_id, expires_at, max_expires_at) values
    (md5(random()::text)||md5(random()::text),'class',null,'11111111-1111-4111-8111-111111111111',3,2,'c0000000-0000-4000-8000-000000000001',now()+interval '20 min',now()+interval '4 hour'),
    (md5(random()::text)||md5(random()::text),'class',null,'11111111-1111-4111-8111-111111111111',3,2,'c0000000-0000-4000-8000-000000000001',now()+interval '20 min',now()+interval '4 hour'),
    (md5(random()::text)||md5(random()::text),'class',null,'11111111-1111-4111-8111-111111111111',3,1,'c0000000-0000-4000-8000-000000000001',now()+interval '20 min',now()+interval '4 hour');
  insert into student_sessions (token_hash, student_id, teacher_id, expires_at, max_expires_at, verify_level) values
    (md5(random()::text)||md5(random()::text),'a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',now()+interval '20 min',now()+interval '4 hour','none');
$$;
create or replace function pg_temp.class_n() returns int language sql as $$ select count(*)::int from student_sessions where kind='class' and teacher_id='11111111-1111-4111-8111-111111111111' $$;
create or replace function pg_temp.student_n() returns int language sql as $$ select count(*)::int from student_sessions where kind='student' and teacher_id='11111111-1111-4111-8111-111111111111' $$;

-- ── DB 규칙(역할 없이) ──
select pg_temp.seed();
insert into r(name,pass) select '기본값: 앱 class_entry 꺼짐 · 링크 학생별 · 세션 student', (select not class_entry from apps where slug='zz-class-test')
  and (select entry_mode='student' from share_links where id='c0000000-0000-4000-8000-000000000002')
  and pg_temp.student_n()=1;
insert into r(name,pass) select '지금 등록된 앱은 모두 학급 입장 꺼짐', not exists(select 1 from apps where class_entry);
insert into r(name,pass) select '학급 세션 3개 넣기(학생 id 없이)', pg_temp.class_n()=3;
do $$ begin
  begin insert into student_sessions (token_hash, kind, teacher_id, link_id, expires_at, max_expires_at) values ('x1','class','11111111-1111-4111-8111-111111111111','c0000000-0000-4000-8000-000000000001',now(),now());
        insert into r(name,pass) values('학년·반 없는 학급 세션 거부', false);
  exception when check_violation then insert into r(name,pass) values('학년·반 없는 학급 세션 거부', true); end;
  begin insert into student_sessions (token_hash, kind, student_id, teacher_id, grade, class_no, link_id, expires_at, max_expires_at) values ('x2','class','a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,'c0000000-0000-4000-8000-000000000001',now(),now());
        insert into r(name,pass) values('학생 id 가 든 학급 세션 거부', false);
  exception when check_violation then insert into r(name,pass) values('학생 id 가 든 학급 세션 거부', true); end;
  begin insert into student_sessions (token_hash, kind, teacher_id, grade, class_no, expires_at, max_expires_at) values ('x3','class','11111111-1111-4111-8111-111111111111',3,2,now(),now());
        insert into r(name,pass) values('링크 없는 학급 세션 거부', false);
  exception when check_violation then insert into r(name,pass) values('링크 없는 학급 세션 거부', true); end;
  begin insert into student_sessions (token_hash, teacher_id, expires_at, max_expires_at) values ('x4','11111111-1111-4111-8111-111111111111',now(),now());
        insert into r(name,pass) values('학생 id 없는 학생 세션 거부', false);
  exception when check_violation then insert into r(name,pass) values('학생 id 없는 학생 세션 거부', true); end;
  begin insert into student_sessions (token_hash, kind, student_id, teacher_id, grade, class_no, expires_at, max_expires_at) values ('x5','student','a0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,now(),now());
        insert into r(name,pass) values('학생 세션에 학년·반 칸 거부(학생 표에서만)', false);
  exception when check_violation then insert into r(name,pass) values('학생 세션에 학년·반 칸 거부(학생 표에서만)', true); end;
  begin update share_links set entry_mode='group' where id='c0000000-0000-4000-8000-000000000002';
        insert into r(name,pass) values('이상한 입장 방식 거부', false);
  exception when check_violation then insert into r(name,pass) values('이상한 입장 방식 거부', true); end;
end $$;
update share_links set expires_at = now() + interval '7 day' where id='c0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '유효 기간만 늘리면 학급 세션 그대로', pg_temp.class_n()=3;
update share_links set is_active=false where id='c0000000-0000-4000-8000-000000000002';
insert into r(name,pass) select '다른 링크(학생별)를 꺼도 학급 세션 그대로', pg_temp.class_n()=3;
update share_links set is_active=false where id='c0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '학급 링크를 끄면 학급 세션 끝 · 학생 세션 그대로', pg_temp.class_n()=0 and pg_temp.student_n()=1;
update share_links set is_active=true where id='c0000000-0000-4000-8000-000000000001';
select pg_temp.seed();
update share_links set class_mode='manual' where id='c0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '반 입력 방식을 바꾸면 학급 세션 끝', pg_temp.class_n()=0;
select pg_temp.seed();
update share_links set entry_mode='student' where id='c0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '학생별로 바꾸면 학급 세션 끝', pg_temp.class_n()=0;
update share_links set entry_mode='class', class_mode='auto' where id='c0000000-0000-4000-8000-000000000001';
select pg_temp.seed();
delete from share_links where id='c0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '링크를 지우면 학급 세션도 지워짐', pg_temp.class_n()=0 and pg_temp.student_n()=1;
insert into share_links (id, teacher_id, app_slug, content_id, entry_mode, join_code) values
  ('c0000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','zz-class-test','00000000-0000-4000-8000-00000000a99a','class','ZZTST2');
select pg_temp.seed();

-- ── 교사A ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 앱의 학급 입장 허용 읽기', (select class_entry = false from apps where slug='zz-class-test');
do $$ declare c int; begin
  update apps set class_entry=true where slug='zz-class-test'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사A: 앱 학급 입장 허용 바꾸기 0건(관리자만)', c=0);
  begin update share_links set token=repeat('0',48) where id='c0000000-0000-4000-8000-000000000001';
        insert into r(name,pass) values('교사A: 토큰 직접 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 토큰 직접 고치기 거부', true); end;
  begin perform 1 from student_sessions; insert into r(name,pass) values('교사A: 세션 표 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 세션 표 읽기 거부', true); end;
  begin perform renew_share_link('c0000000-0000-4000-8000-000000000002'); insert into r(name,pass) values('교사A: 학생별 링크 QR 새로 만들기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 학생별 링크 QR 새로 만들기 거부', true); end;
end $$;
update share_links set entry_mode='class' where id='c0000000-0000-4000-8000-000000000002';
insert into r(name,pass) select '교사A: 자기 링크 입장 방식 바꾸기', (select entry_mode='class' from share_links where id='c0000000-0000-4000-8000-000000000002');
update share_links set entry_mode='student' where id='c0000000-0000-4000-8000-000000000002';
create temp table before_link on commit drop as select token, join_code from share_links where id='c0000000-0000-4000-8000-000000000001';
select renew_share_link('c0000000-0000-4000-8000-000000000001');
insert into r(name,pass) select '교사A: QR 새로 만들기 → 토큰·참여 코드가 바뀜',
  (select l.token <> b.token and l.token ~ '^[0-9a-f]{48}$' and l.join_code <> b.join_code and l.join_code ~ '^[A-HJ-NP-Z2-9]{6}$'
   from share_links l, before_link b where l.id='c0000000-0000-4000-8000-000000000001');
reset role;
insert into r(name,pass) select 'QR 새로 만들기 → 학급 세션 끝 · 학생 세션 그대로', pg_temp.class_n()=0 and pg_temp.student_n()=1;
select pg_temp.seed();
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select issue_join_code('c0000000-0000-4000-8000-000000000001');
reset role;
insert into r(name,pass) select '참여 코드만 새로 만들어도 학급 세션 끝', pg_temp.class_n()=0;

-- ── 교사B: 남의 링크 ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
do $$ declare c int; begin
  begin perform renew_share_link('c0000000-0000-4000-8000-000000000001'); insert into r(name,pass) values('교사B: 남의 링크 QR 새로 만들기 거부', false);
  exception when others then insert into r(name,pass) values('교사B: 남의 링크 QR 새로 만들기 거부', true); end;
  update share_links set entry_mode='student' where id='c0000000-0000-4000-8000-000000000001'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사B: 남의 링크 입장 방식 바꾸기 0건', c=0);
end $$;

-- ── 관리자 ──
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
update apps set class_entry=true where slug='zz-class-test';
reset role;
insert into r(name,pass) select '관리자: 앱 학급 입장 허용 켜기', (select class_entry from apps where slug='zz-class-test');

-- ── 로그인하지 않은 사용자(학생 브라우저) ──
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: 세션 표·QR 새로 만들기 불가', not has_table_privilege('student_sessions','select')
  and not has_function_privilege('renew_share_link(uuid)','execute');

reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
