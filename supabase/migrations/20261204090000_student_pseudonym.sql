-- 학생 가명 방식(시험 단계, "더하기만"): 서버에는 학생 실명을 저장하지 않는다.
--   학년·반·번호(1~30)·학생이 고른 별명·비밀 그림 해시·틀린 횟수/잠금만. 실명은 교사 컴퓨터(IndexedDB)에만.
--   지금 사이트(이름으로 입장)가 깨지지 않게 name 은 null 허용으로만 바꾼다. name 칸 삭제는 main 에 합칠 때(…_student_drop_name.sql).
--   설계: docs/학생-가명-설계.md

-- ── 1. students 새 칸 ─────────────────────────────────────────────
alter table public.students
  add column number smallint check (number between 1 and 30),
  add column nickname text check (nickname is null or char_length(nickname) between 2 and 20),
  add column secret_hash text check (secret_hash is null or secret_hash ~ '^[0-9a-f]{64}$'),
  add column has_secret boolean generated always as (secret_hash is not null) stored,
  add column secret_fails smallint not null default 0 check (secret_fails between 0 and 10),
  add column locked_at timestamptz;
alter table public.students alter column name drop not null;
alter table public.students add constraint students_name_or_number check (name is not null or number is not null);
-- 반 안에서 번호·별명은 겹치지 않는다
create unique index students_class_number on public.students (teacher_id, grade, class_no, number) where number is not null;
create unique index students_class_nickname on public.students (teacher_id, grade, class_no, nickname) where nickname is not null;

-- 교사 화면 권한: 비밀 그림 해시는 교사도 읽지 못한다(열 단위 읽기). 별명·비밀 그림·잠금은 아래 함수로만 지운다
revoke select on public.students from authenticated;
grant select (id, teacher_id, grade, class_no, name, number, nickname, has_secret, secret_fails, locked_at, created_at)
  on public.students to authenticated;
grant insert (number) on public.students to authenticated;
grant update (number) on public.students to authenticated;

-- [다시 정하기]: 별명·비밀 그림·틀린 횟수·잠금을 지우고 그 학생의 입장 세션도 끝낸다(학생이 다음 입장 때 다시 정함)
create or replace function public.reset_student(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_verified_teacher() then raise exception 'not_verified' using errcode = '42501'; end if;
  update public.students set nickname = null, secret_hash = null, secret_fails = 0, locked_at = null
   where id = p_id and teacher_id = auth.uid();
  if not found then raise exception 'not_found' using errcode = '42501'; end if;
  delete from public.student_sessions where student_id = p_id;
end $$;
-- [풀기]: 3번 틀려 잠긴 번호를 다시 쓸 수 있게(별명·비밀 그림은 그대로)
create or replace function public.unlock_student(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_verified_teacher() then raise exception 'not_verified' using errcode = '42501'; end if;
  update public.students set secret_fails = 0, locked_at = null where id = p_id and teacher_id = auth.uid();
  if not found then raise exception 'not_found' using errcode = '42501'; end if;
end $$;
revoke all on function public.reset_student(uuid), public.unlock_student(uuid) from public, anon;
grant execute on function public.reset_student(uuid), public.unlock_student(uuid) to authenticated;

-- ── 2. 별명 단어 표(서버 함수만) ─────────────────────────────────
-- 별명 = 꾸밈말 + 이름(예: 파란 + 고래 → 파란고래). 학생은 서버가 제안한 것 중에서만 고른다(직접 입력 없음)
create table public.nickname_words (
  id smallint generated always as identity primary key,
  part text not null check (part in ('adj', 'noun')),
  word text not null check (word ~ '^[가-힣]{1,6}$'),
  is_active boolean not null default true,
  unique (part, word)
);
alter table public.nickname_words enable row level security;
revoke all on public.nickname_words from anon, authenticated;

insert into public.nickname_words (part, word) select 'adj', w from unnest(array[
  '파란','빨간','노란','초록','하얀','보라','분홍','주황','푸른','반짝',
  '용감한','씩씩한','행복한','졸린','신나는','똑똑한','날쌘','귀여운','멋진','조용한',
  '즐거운','포근한','부지런한','상냥한','힘센','재빠른','느긋한','엉뚱한','다정한','튼튼한',
  '명랑한','수줍은','반가운','동글동글','말랑말랑','따뜻한','시원한','새콤한','달콤한','향긋한'
]) as w;
insert into public.nickname_words (part, word) select 'noun', w from unnest(array[
  '고래','펭귄','다람쥐','토끼','거북이','고양이','강아지','여우','수달','판다',
  '코알라','기린','하마','사자','호랑이','곰돌이','부엉이','참새','돌고래','해달',
  '햄스터','오리','병아리','사슴','너구리','미어캣','알파카','문어','해파리','불가사리',
  '달팽이','무당벌레','꿀벌','나비','개구리','공룡','별님','구름','무지개','도토리'
]) as w;

-- ── 3. 학생 확인 방식 ────────────────────────────────────────────
-- 'picture' = (나) 비밀 그림 2개, 'none' = (다) 확인 없음. 입장할 때 max(교사 방식 또는 기본값, 링크의 앱들의 최소 수준)
alter table public.apps add column min_verify text not null default 'none' check (min_verify in ('none', 'picture'));
alter table public.profiles add column student_verify text check (student_verify in ('none', 'picture'));   -- null = 쌤허브 기본값
grant update (student_verify) on public.profiles to authenticated;

-- 쌤허브 기본값(없으면 'picture'). 교사 화면이 안내 문구에 쓴다
create or replace function public.student_verify_default() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.portal_settings where key = 'student_verify_default'), 'picture')
$$;
revoke all on function public.student_verify_default() from public, anon;
grant execute on function public.student_verify_default() to authenticated;

create or replace function public.admin_set_student_verify_default(p_level text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_level is null or p_level not in ('none', 'picture') then raise exception 'bad_level'; end if;
  insert into public.portal_settings (key, value, updated_at, updated_by)
  values ('student_verify_default', p_level, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  return p_level;
end $$;
revoke all on function public.admin_set_student_verify_default(text) from public, anon;
grant execute on function public.admin_set_student_verify_default(text) to authenticated;

-- ── 4. 학생 세션: 어느 수준으로 확인하고 들어왔는지 ─────────────────
-- 같은 기기에서 이어 들어올 때 새 링크가 더 엄격하면 그때만 다시 확인한다. 예전(이름 입장) 세션은 null
alter table public.student_sessions add column verify_level text check (verify_level in ('none', 'picture'));
