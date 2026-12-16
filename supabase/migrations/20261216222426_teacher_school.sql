-- 교사 소속 학교(2026-12-16). 같은 학교 판단 기준은 나이스 표준 학교 코드(7자리). 필수 아님(비면 "학교 미등록").
--  1) profiles.school_code·school_name·school_region·school_set_at
--     화면(authenticated)에는 열 수정 권한을 주지 않는다 → 아무 학교 코드나 적어 다른 학교 편이 되지 못하게,
--     서버 함수 teacher-school 이 나이스에서 확인한 값만 저장한다. 읽기는 지금처럼 본인·관리자만(profiles_read).
--  2) school_aliases : 별명 학교(선택). 학교마다 별명 하나, 전국에서 겹치지 않음. 다른 학교에는 진짜 이름 대신 별명이 보인다.
--     서버 함수만 읽고 쓴다(화면 권한 없음). 정한 교사가 탈퇴하면 set_by 만 비운다.
--  3) profiles.homeroom_nickname : 우리 반 별명(선택, 담임만, 예: 햇살반). 교사가 직접 고친다(열 수정 권한 줌).
--     한글·영문·숫자·띄어쓰기 1~10글자. 학교 순위 앱에서 다른 학교에 "4학년 2반 · 햇살반"처럼 보일 수 있다.
--     homeroom_nick_only 를 켜면 "햇살반"만 보인다.
-- 앱 서버 함수는 _shared/school.ts 의 schoolOf / schoolsOf / sameSchool 로 읽는다.

-- ── 1. 교사 학교 칸 ──────────────────────────────────────────────
alter table public.profiles
  add column if not exists school_code text check (school_code is null or school_code ~ '^[0-9]{7,10}$'),
  add column if not exists school_name text check (school_name is null or char_length(school_name) between 1 and 100),
  add column if not exists school_region text check (school_region is null or char_length(school_region) <= 40),
  add column if not exists school_set_at timestamptz;
alter table public.profiles drop constraint if exists profiles_school_shape;
alter table public.profiles add constraint profiles_school_shape
  check ((school_code is null) = (school_name is null));
create index if not exists profiles_school_code on public.profiles (school_code) where school_code is not null;
-- 화면에서 직접 고치지 못하게: 열 수정 권한을 주지 않는다(혹시 있으면 거둔다)
revoke update (school_code, school_name, school_region, school_set_at) on public.profiles from authenticated, anon;

-- ── 1-2. 우리 반 별명 ────────────────────────────────────────────
alter table public.profiles
  add column if not exists homeroom_nickname text
    check (homeroom_nickname is null or homeroom_nickname ~ '^[가-힣A-Za-z0-9]([가-힣A-Za-z0-9 ]{0,8}[가-힣A-Za-z0-9])?$');
-- 반 별명만 보이기: 켜면 기록·순위에 "4학년 2반" 없이 반 별명만(별명이 없으면 그냥 "○학년 ○반")
alter table public.profiles add column if not exists homeroom_nick_only boolean not null default false;
grant update (homeroom_nickname, homeroom_nick_only) on public.profiles to authenticated;

-- ── 2. 별명 학교 ─────────────────────────────────────────────────
create table if not exists public.school_aliases (
  school_code text primary key check (school_code ~ '^[0-9]{7,10}$'),
  alias text not null unique check (char_length(alias) between 4 and 20 and alias like '% 학교'),
  set_by uuid references public.profiles(id) on delete set null,
  set_at timestamptz not null default now()
);
alter table public.school_aliases enable row level security;
revoke all on public.school_aliases from anon, authenticated;
