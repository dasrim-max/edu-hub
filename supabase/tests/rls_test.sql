-- 2단계 권한 테스트 (개발용 DB 전용). 가짜 사용자를 만들고 검사한 뒤 모두 삭제한다.
-- 결과: 마지막 select의 total과 passed가 같으면 통과 (현재 48/48).
drop table if exists pg_temp.test_res;
create temp table test_res (n serial, name text, expected text, actual text, ok boolean);

create or replace function pg_temp.run(uid uuid, r text, q text) returns text language plpgsql as $f$
declare n bigint;
begin
  perform set_config('request.jwt.claims',
    case when uid is null then '{}' else json_build_object('sub', uid, 'role', r)::text end, true);
  execute 'set local role ' || r;
  execute q;
  get diagnostics n = row_count;
  reset role;
  return 'rows=' || n;
exception when others then
  reset role;
  return 'ERR: ' || sqlerrm;
end $f$;

create or replace function pg_temp.chk(nm text, actual text, expected text) returns void language plpgsql as $c$
begin
  insert into pg_temp.test_res(name, expected, actual, ok) values (nm, expected, actual, actual like expected);
end $c$;

do $t$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); u uuid := gen_random_uuid();
  m uuid := gen_random_uuid(); s uuid := gen_random_uuid();
  cnt int;
begin
  -- 가짜 사용자: a,b=인증 교사 / u=미인증 / m=관리자 / s=정지
  insert into auth.users(id, aud, role, email) values
    (a,'authenticated','authenticated','t-a@test.invalid'),(b,'authenticated','authenticated','t-b@test.invalid'),
    (u,'authenticated','authenticated','t-u@test.invalid'),(m,'authenticated','authenticated','t-m@test.invalid'),
    (s,'authenticated','authenticated','t-s@test.invalid');
  insert into public.profiles(id, role, teacher_status) values
    (a,'teacher','verified'),(b,'teacher','verified'),(u,'teacher','unverified'),
    (m,'admin','verified'),(s,'teacher','suspended');
  insert into public.email_codes(user_id,email,code_hmac,expires_at) values (a,'t-a@test.invalid','x',now()+interval '10 min');
  insert into public.teacher_emails(user_id,email,verified_at) values (a,'t-a@test.invalid',now());

  -- 학생
  perform pg_temp.chk('A 자기 학생 추가', pg_temp.run(a,'authenticated', format('insert into public.students(teacher_id,grade,class_no,name) values (%L,3,2,%L)',a,'가짜학생')), 'rows=1');
  perform pg_temp.chk('A 자기 학생 조회', pg_temp.run(a,'authenticated','select 1 from public.students'), 'rows=1');
  perform pg_temp.chk('B는 A의 학생이 안 보임', pg_temp.run(b,'authenticated','select 1 from public.students'), 'rows=0');
  perform pg_temp.chk('B가 A의 학생 수정', pg_temp.run(b,'authenticated',$q$update public.students set name='해킹'$q$), 'rows=0');
  perform pg_temp.chk('B가 A의 학생 삭제', pg_temp.run(b,'authenticated','delete from public.students'), 'rows=0');
  perform pg_temp.chk('B가 A 명의로 학생 추가', pg_temp.run(b,'authenticated', format('insert into public.students(teacher_id,grade,class_no,name) values (%L,1,1,%L)',a,'침입')), 'ERR%');
  perform pg_temp.chk('A가 학생을 B에게 넘기기(teacher_id 수정)', pg_temp.run(a,'authenticated', format('update public.students set teacher_id=%L',b)), 'ERR%');
  perform pg_temp.chk('미인증 교사 학생 추가', pg_temp.run(u,'authenticated', format('insert into public.students(teacher_id,grade,class_no,name) values (%L,1,1,%L)',u,'x')), 'ERR%');
  perform pg_temp.chk('정지 교사 학생 추가', pg_temp.run(s,'authenticated', format('insert into public.students(teacher_id,grade,class_no,name) values (%L,1,1,%L)',s,'x')), 'ERR%');
  perform pg_temp.chk('비로그인 학생 조회', pg_temp.run(null,'anon','select 1 from public.students'), 'ERR%');
  perform pg_temp.chk('비로그인 학생 추가', pg_temp.run(null,'anon', format('insert into public.students(teacher_id,grade,class_no,name) values (%L,1,1,%L)',a,'x')), 'ERR%');

  -- 프로필
  perform pg_temp.chk('미인증 교사가 teacher_status 변경', pg_temp.run(u,'authenticated', format('update public.profiles set teacher_status=%L where id=%L','verified',u)), 'ERR%');
  perform pg_temp.chk('교사가 role=admin 변경', pg_temp.run(u,'authenticated', format('update public.profiles set role=%L where id=%L','admin',u)), 'ERR%');
  perform pg_temp.chk('교사가 plan 변경', pg_temp.run(u,'authenticated', format('update public.profiles set plan=%L where id=%L','paid',u)), 'ERR%');
  perform pg_temp.chk('교사가 표시 이름 수정', pg_temp.run(u,'authenticated', format('update public.profiles set display_name=%L where id=%L','홍길동',u)), 'rows=1');
  perform pg_temp.chk('A가 B의 프로필 수정', pg_temp.run(a,'authenticated', format('update public.profiles set display_name=%L where id=%L','x',b)), 'rows=0');
  perform pg_temp.chk('A는 자기 프로필만 조회', pg_temp.run(a,'authenticated','select 1 from public.profiles'), 'rows=1');
  perform pg_temp.chk('관리자는 전체 프로필 조회', pg_temp.run(m,'authenticated','select 1 from public.profiles'), 'rows=5');
  perform pg_temp.chk('교사가 프로필 추가', pg_temp.run(a,'authenticated', format('insert into public.profiles(id) values (%L)',gen_random_uuid())), 'ERR%');
  perform pg_temp.chk('교사가 프로필 삭제', pg_temp.run(a,'authenticated','delete from public.profiles'), 'ERR%');

  -- 인증코드·메일·참여자 (서버 전용)
  perform pg_temp.chk('교사가 email_codes 조회', pg_temp.run(a,'authenticated','select 1 from public.email_codes'), 'ERR%');
  perform pg_temp.chk('교사가 email_codes 추가', pg_temp.run(a,'authenticated', format('insert into public.email_codes(user_id,email,code_hmac,expires_at) values (%L,%L,%L,now())',a,'a@test.invalid','x')), 'ERR%');
  perform pg_temp.chk('비로그인 email_codes 조회', pg_temp.run(null,'anon','select 1 from public.email_codes'), 'ERR%');
  perform pg_temp.chk('교사가 participants 조회', pg_temp.run(a,'authenticated','select 1 from public.participants'), 'ERR%');
  perform pg_temp.chk('교사가 participants 추가', pg_temp.run(a,'authenticated', format('insert into public.participants(link_id,nickname,session_hash) values (%L,%L,%L)',gen_random_uuid(),'x','x')), 'ERR%');
  perform pg_temp.chk('A 자기 인증 메일 조회', pg_temp.run(a,'authenticated','select 1 from public.teacher_emails'), 'rows=1');
  perform pg_temp.chk('B는 A의 인증 메일 안 보임', pg_temp.run(b,'authenticated','select 1 from public.teacher_emails'), 'rows=0');
  perform pg_temp.chk('교사가 인증 메일 수정', pg_temp.run(a,'authenticated',$q$update public.teacher_emails set email='z@test.invalid'$q$), 'ERR%');

  -- 참여 링크
  perform pg_temp.chk('토큰을 직접 지정한 링크 추가', pg_temp.run(a,'authenticated', format('insert into public.share_links(teacher_id,app_slug,content_id,token) values (%L,%L,%L,%L)',a,'weather',gen_random_uuid(),'weak')), 'ERR%');
  perform pg_temp.chk('토큰 없이 링크 추가', pg_temp.run(a,'authenticated', format('insert into public.share_links(teacher_id,app_slug,content_id) values (%L,%L,%L)',a,'weather',gen_random_uuid())), 'rows=1');
  select length(token) into cnt from public.share_links where teacher_id=a limit 1;
  perform pg_temp.chk('자동 생성 토큰 길이 48', cnt::text, '48');
  perform pg_temp.chk('B는 A의 링크 안 보임', pg_temp.run(b,'authenticated','select 1 from public.share_links'), 'rows=0');
  perform pg_temp.chk('B가 A의 링크 수정', pg_temp.run(b,'authenticated','update public.share_links set is_active=false'), 'rows=0');
  perform pg_temp.chk('미인증 교사 링크 추가', pg_temp.run(u,'authenticated', format('insert into public.share_links(teacher_id,app_slug,content_id) values (%L,%L,%L)',u,'weather',gen_random_uuid())), 'ERR%');
  perform pg_temp.chk('A가 링크 토큰 수정', pg_temp.run(a,'authenticated',$q$update public.share_links set token='abc'$q$), 'ERR%');

  -- 최근 활동
  perform pg_temp.chk('A 활동 기록 추가', pg_temp.run(a,'authenticated', format('insert into public.activity_index(teacher_id,app_slug,content_id,title,url) values (%L,%L,%L,%L,%L)',a,'weather',gen_random_uuid(),'테스트 활동','/games/weather/x')), 'rows=1');
  perform pg_temp.chk('B는 A의 활동 안 보임', pg_temp.run(b,'authenticated','select 1 from public.activity_index'), 'rows=0');
  perform pg_temp.chk('미인증 교사 활동 기록 추가', pg_temp.run(u,'authenticated', format('insert into public.activity_index(teacher_id,app_slug,content_id,title,url) values (%L,%L,%L,%L,%L)',u,'weather',gen_random_uuid(),'x','/x')), 'ERR%');

  -- 앱 목록
  perform pg_temp.chk('교사가 앱 추가', pg_temp.run(a,'authenticated',$q$insert into public.apps(slug,name,url) values ('test-app','테스트','/t')$q$), 'ERR%');
  perform pg_temp.chk('관리자가 앱 추가', pg_temp.run(m,'authenticated',$q$insert into public.apps(slug,name,url) values ('test-app','테스트','/t')$q$), 'rows=1');
  perform pg_temp.chk('교사가 앱 목록 조회', pg_temp.run(a,'authenticated','select 1 from public.apps'), 'rows=1');
  perform pg_temp.chk('교사가 앱 수정', pg_temp.run(a,'authenticated',$q$update public.apps set name='해킹'$q$), 'rows=0');
  perform pg_temp.chk('비로그인 앱 목록 조회', pg_temp.run(null,'anon','select 1 from public.apps'), 'ERR%');
  perform pg_temp.chk('교사가 앱 삭제', pg_temp.run(a,'authenticated','delete from public.apps'), 'rows=0');
  perform pg_temp.chk('관리자가 앱 수정', pg_temp.run(m,'authenticated',$q$update public.apps set name='수정'$q$), 'rows=1');
  perform pg_temp.chk('비로그인이 private.is_admin 호출', pg_temp.run(null,'anon','select private.is_admin()'), 'ERR%');
  perform pg_temp.chk('교사가 public.is_admin RPC 호출(없어야 함)', pg_temp.run(a,'authenticated','select public.is_admin()'), 'ERR%');

  -- 교사 탈퇴: 연쇄 삭제
  delete from auth.users where id = a;
  select (select count(*) from public.profiles where id=a) + (select count(*) from public.students where teacher_id=a)
       + (select count(*) from public.share_links where teacher_id=a) + (select count(*) from public.activity_index where teacher_id=a)
       + (select count(*) from public.teacher_emails where user_id=a) + (select count(*) from public.email_codes where user_id=a) into cnt;
  perform pg_temp.chk('교사 탈퇴 후 관련 행 0', cnt::text, '0');

  -- 정리
  delete from public.apps where slug='test-app';
  delete from auth.users where id in (a,b,u,m,s);
end $t$;

select count(*) as total, count(*) filter (where ok) as passed,
       string_agg(name || ' => ' || actual, E'\n') filter (where not ok) as failed
from pg_temp.test_res;  -- total = passed 이면 통과
