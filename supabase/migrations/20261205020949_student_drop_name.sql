-- 학생 가명 방식 2단계: 학생 실명 칸을 없앤다. 설계: docs/학생-가명-설계.md 5-2
-- 실제 DB 적용: 2026-12-05(선생님 승인). 그 전에 ① 포털 서버 함수에서 name 읽기·이름 입장을 뺀 판 배포(2026-12-04)
--   ② 날씨 게임(weather-record)·모아보드(moaboard-student) 서버 함수를 새 공통 코드로 다시 배포(2026-12-04, 배포된 코드 확인)
-- 적용 전 시험: supabase/tests/student_drop_name_test.sql (한 트랜잭션 안에서 적용해 보고 되돌림, 7/7 통과)
do $$ begin
  if exists (select 1 from public.students where number is null) then
    raise exception '번호 없는 학생이 있어 name 칸을 지울 수 없습니다';
  end if;
end $$;
alter table public.students drop constraint if exists students_name_or_number;
alter table public.students drop constraint if exists students_name_normalized;
alter table public.students drop constraint if exists students_teacher_id_grade_class_no_name_key;
alter table public.students drop column name;
alter table public.students alter column number set not null;
-- 열 권한: name 이 빠진 채로 다시 준다(칸을 지우면 그 칸 권한도 사라짐)
revoke insert, update on public.students from authenticated;
grant insert (teacher_id, grade, class_no, number) on public.students to authenticated;
grant update (grade, class_no, number) on public.students to authenticated;
