-- students.name 칸 삭제 시험(supabase/migrations/20261205020949_student_drop_name.sql, 2026-12-05 실제 적용 전에 돌림). 한 트랜잭션 안에서 삭제를 적용해 보고
-- 마지막 raise exception 으로 모두 되돌린다 → 칸 삭제도 가짜 데이터도 남지 않는다.
-- 결과는 오류 문구 'TEST_RESULT …' 로 나온다(FAIL 이 0 이어야 한다).
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
do $test$
declare
  t1 constant uuid := '11111111-1111-4111-8111-111111111111';
  t2 constant uuid := '22222222-2222-4222-8222-222222222222';
  res text := '';
  fails int := 0;
  n int;
  ok bool;
begin
  -- 적용 전 확인: 번호 없는 학생이 있으면 set not null 이 실패한다
  select count(*) into n from public.students where number is null;
  if n > 0 then raise exception 'TEST_RESULT 중단: 번호 없는 학생 %명', n; end if;

  -- ── pending 파일 그대로 ──
  alter table public.students drop constraint if exists students_name_or_number;
  alter table public.students drop constraint if exists students_name_normalized;
  alter table public.students drop constraint if exists students_teacher_id_grade_class_no_name_key;
  alter table public.students drop column name;
  alter table public.students alter column number set not null;
  revoke insert, update on public.students from authenticated;
  grant insert (teacher_id, grade, class_no, number) on public.students to authenticated;
  grant update (grade, class_no, number) on public.students to authenticated;

  -- ── 가짜 교사·학생 ──
  insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
    (t1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
    (t2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now());
  update public.profiles set teacher_status = 'verified' where id in (t1, t2);
  insert into public.students (id, teacher_id, grade, class_no, number, nickname) values
    ('a0000000-0000-4000-8000-000000000001', t1, 3, 2, 7, '파란고래'),
    ('b0000000-0000-4000-8000-000000000001', t2, 5, 1, 1, '노란펭귄');
  insert into public.student_sessions (token_hash, student_id, teacher_id, expires_at, max_expires_at, verify_level) values
    (repeat('c',64), 'a0000000-0000-4000-8000-000000000001', t1, now() + interval '20 min', now() + interval '4 hour', 'picture');

  -- 1. 칸이 없다
  ok := not exists (select 1 from information_schema.columns where table_schema='public' and table_name='students' and column_name='name');
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' name 칸 없음'; fails := fails + (not ok)::int;

  -- 2. 번호 없이 넣으면 거부
  begin
    insert into public.students (teacher_id, grade, class_no) values (t1, 3, 2); ok := false;
  exception when not_null_violation then ok := true; end;
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' 번호 없는 학생 거부'; fails := fails + (not ok)::int;

  -- 3. 같은 반 번호 겹침 거부(students_class_number 가 그대로 남음)
  begin
    insert into public.students (teacher_id, grade, class_no, number) values (t1, 3, 2, 7); ok := false;
  exception when unique_violation then ok := true; end;
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' 같은 반 번호 겹침 거부'; fails := fails + (not ok)::int;

  -- 4. 공통 서버 코드(findSession)와 같은 조회가 된다
  ok := exists (select 1 from public.student_sessions ss join public.students s on s.id = ss.student_id
                where ss.token_hash = repeat('c',64) and s.grade = 3 and s.class_no = 2 and s.number = 7 and s.nickname = '파란고래');
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' 세션→학생(학년·반·번호·별명) 조회'; fails := fails + (not ok)::int;

  -- 5. 권한: 교사는 학년·반·번호만 넣고 고침, 별명·비밀 그림은 못 고침
  ok := has_column_privilege('authenticated', 'public.students', 'number', 'INSERT')
    and has_column_privilege('authenticated', 'public.students', 'number', 'UPDATE')
    and not has_column_privilege('authenticated', 'public.students', 'nickname', 'UPDATE')
    and not has_column_privilege('authenticated', 'public.students', 'secret_hash', 'UPDATE')
    and not has_column_privilege('authenticated', 'public.students', 'secret_hash', 'SELECT')
    and has_column_privilege('authenticated', 'public.students', 'nickname', 'SELECT');
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' 열 권한(넣기·고치기 = 학년·반·번호, 비밀 그림 해시 안 보임)'; fails := fails + (not ok)::int;

  -- 6. 교사 화면처럼(로그인 교사 역할): 자기 학생 넣기·고치기·읽기, 다른 교사 학생은 안 보임
  perform set_config('request.jwt.claims', json_build_object('sub', t1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.students (teacher_id, grade, class_no, number) values (t1, 3, 2, 8);
  update public.students set number = 9 where teacher_id = t1 and number = 8;
  select count(*) into n from public.students;   -- 자기 학생 2명만
  reset role;
  ok := n = 2;
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' 교사: 자기 학생 넣기·고치기·읽기(보이는 학생 ' || n || '명)'; fails := fails + (not ok)::int;

  -- 7. 교사가 name 을 읽으려 하면 오류(앱 교사 화면이 아직 name 을 읽는지 가늠하는 기준)
  set local role authenticated;
  begin
    execute 'select name from public.students limit 1'; ok := false;
  exception when undefined_column then ok := true; end;
  reset role;
  res := res || E'\n' || case when ok then 'PASS' else 'FAIL' end || ' name 읽기는 오류(undefined_column)'; fails := fails + (not ok)::int;

  raise exception 'TEST_RESULT fails=% %', fails, res;
end
$test$;
