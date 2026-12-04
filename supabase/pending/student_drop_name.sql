-- 학생 가명 방식 2단계(main 에 합칠 때만 적용): 학생 실명 칸을 없앤다. 설계: docs/학생-가명-설계.md 5-2
-- 적용 순서: ① 포털 서버 함수에서 name 읽기·이름 입장을 뺀 판 배포(2026-12-04 완료) ② 학생 서버 함수가 있는 앱(날씨·모아보드)을 새 공통 코드로 다시 배포
--          ③ 선생님께 묻고 이 파일을 supabase/migrations/<적용하는 날>_student_drop_name.sql 로 옮겨 적용
-- 적용 전 확인: select count(*) from public.students where number is null;  → 0 이어야 한다(이름만 있는 예전 학생이 있으면 먼저 지우거나 번호를 넣는다)
alter table public.students drop constraint if exists students_name_or_number;
alter table public.students drop constraint if exists students_name_normalized;
alter table public.students drop constraint if exists students_teacher_id_grade_class_no_name_key;
alter table public.students drop column name;
alter table public.students alter column number set not null;
-- 열 권한: name 이 빠진 채로 다시 준다(칸을 지우면 그 칸 권한도 사라짐)
revoke insert, update on public.students from authenticated;
grant insert (teacher_id, grade, class_no, number) on public.students to authenticated;
grant update (grade, class_no, number) on public.students to authenticated;
