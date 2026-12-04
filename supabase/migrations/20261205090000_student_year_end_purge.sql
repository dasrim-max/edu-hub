-- 학년 말 자동 삭제(학생 가명 방식, docs/학생-가명-설계.md 4-1)
-- 3월 1일(한국 시간)이 되면 그해 2월 1일 전에 만든 학생 명단(학년·반·번호·별명·비밀 그림)을 지운다.
-- 2월에 미리 만든 새 학년 명단은 남긴다. 학생 세션·날씨 게임 기록은 함께 지워지고(on delete cascade),
-- 모아보드 글·댓글·파일은 남되 학생 연결만 끊긴다(on delete set null). 교사 컴퓨터의 실명 표도 같은 규칙(/shared/roster.js).
-- 매일 한국 시간 0시 10분에 돌고, 지울 것이 없으면 아무 일도 하지 않는다.

create or replace function private.purge_last_year_students(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  today date := (p_now at time zone 'Asia/Seoul')::date;
  y int := extract(year from today)::int - case when extract(month from today) < 3 then 1 else 0 end;
  cutoff timestamptz := make_timestamptz(y, 2, 1, 0, 0, 0, 'Asia/Seoul');
  n int;
begin
  delete from public.students where created_at < cutoff;
  get diagnostics n = row_count;
  return n;
end
$$;

revoke all on function private.purge_last_year_students(timestamptz) from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('purge-last-year-students', '10 15 * * *', 'select private.purge_last_year_students()');
