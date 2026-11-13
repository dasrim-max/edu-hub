-- 2단계: 핵심 테이블, 권한 함수, 컬럼 단위 권한, RLS 정책
-- 원칙: 기본은 모두 거부. 필요한 권한만 명시적으로 준다.
-- 학생은 Supabase 로그인 계정이 아니므로 이 DB에는 교사(auth.users)만 존재한다.

-- ------------------------------------------------------------------
-- 0. 기본 거부: 앞으로 만드는 테이블에도 anon/authenticated 권한을 자동으로 주지 않는다
-- ------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- ------------------------------------------------------------------
-- 1. 테이블
-- ------------------------------------------------------------------

-- 교사 계정 정보. id는 Supabase 로그인 계정(auth.users)과 같은 값
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'teacher' check (role in ('admin','teacher')),
  teacher_status text not null default 'unverified'
    check (teacher_status in ('unverified','verified','suspended')),
  display_name text check (display_name is null or char_length(display_name) <= 50),
  homeroom_grade smallint check (homeroom_grade between 1 and 6),   -- 담임 학년 (담임이 아니면 비움)
  homeroom_class smallint check (homeroom_class between 1 and 30),  -- 담임 반
  plan text not null default 'free' check (plan in ('free','paid')),
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 인증된 학교 메일 주소 (한 주소 = 한 교사 계정). 소문자로만 저장한다
create table public.teacher_emails (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null unique check (email = lower(email)),
  verified_by text not null default 'goedu_code',
  verified_at timestamptz not null,
  reverify_due_at timestamptz
);

-- 인증코드: 서버 비밀키로 HMAC 해시해서 저장. 서버 함수(service role)만 접근한다
create table public.email_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (email = lower(email)),
  code_hmac text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_codes_user_created_idx on public.email_codes (user_id, created_at desc);

-- 교사가 등록한 학생 (교사별 분리, 교사 탈퇴 시 삭제). Supabase 로그인 계정이 아니다
create table public.students (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  grade smallint not null check (grade between 1 and 6),
  class_no smallint not null check (class_no between 1 and 30),
  name text not null check (char_length(btrim(name)) between 1 and 50),  -- 동명이인은 교사가 이름 뒤에 구분 표시
  created_at timestamptz not null default now(),
  unique (teacher_id, grade, class_no, name)
);

-- 참여 링크: 앱의 어느 콘텐츠에 대한 학생 입장권. 토큰은 서버가 만든 추측 불가 값
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  app_slug text not null,
  content_id uuid not null,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  join_code text unique,
  class_mode text not null default 'auto' check (class_mode in ('auto','manual')),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index share_links_teacher_idx on public.share_links (teacher_id);
create index share_links_content_idx on public.share_links (app_slug, content_id);

-- 링크로 입장한 참여자(비가입). 서버 함수(service role)만 접근한다
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.share_links(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  nickname text not null,
  session_hash text not null,
  created_at timestamptz not null default now()
);
create index participants_link_idx on public.participants (link_id);
create index participants_student_idx on public.participants (student_id);

-- 최근 활동 요약: 각 앱이 활동을 만들거나 열 때 한 줄 기록, 포털 "내가 만든 활동"이 이 테이블만 읽는다
create table public.activity_index (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  app_slug text not null,
  content_id uuid not null,
  title text not null,
  url text not null,
  last_used_at timestamptz not null default now(),
  unique (app_slug, content_id)
);
create index activity_index_teacher_idx on public.activity_index (teacher_id, last_used_at desc);

-- 앱 레지스트리: 포털 목록이 이 테이블을 읽는다
create table public.apps (
  slug text primary key,
  name text not null,
  url text not null,
  icon text,
  category text not null default 'learning' check (category in ('learning','game')),  -- learning: 학습용 앱, game: 학습용 게임
  sort_order int not null default 0,
  is_active boolean not null default true
);

-- ------------------------------------------------------------------
-- 2. 권한 판별 함수 (호출한 로그인 계정 기준)
-- ------------------------------------------------------------------
create function public.is_verified_teacher() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = (select auth.uid()) and teacher_status = 'verified')
$$;

create function public.is_admin() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = (select auth.uid()) and role = 'admin' and teacher_status = 'verified')
$$;

revoke execute on function public.is_verified_teacher(), public.is_admin() from public, anon;
grant execute on function public.is_verified_teacher(), public.is_admin() to authenticated;

-- ------------------------------------------------------------------
-- 3. RLS 켜기 (정책이 없으면 접근 불가)
-- ------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.teacher_emails enable row level security;
alter table public.email_codes    enable row level security;  -- 정책 없음: 서버 함수만 접근
alter table public.students       enable row level security;
alter table public.share_links    enable row level security;
alter table public.participants   enable row level security;  -- 정책 없음: 서버 함수만 접근
alter table public.activity_index enable row level security;
alter table public.apps           enable row level security;

-- ------------------------------------------------------------------
-- 4. 테이블·컬럼 권한 (anon에는 아무것도 주지 않는다)
-- ------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

-- profiles: 읽기, 그리고 표시 이름·담임 학년/반만 수정 가능. role, teacher_status, plan은 수정 불가
grant select on public.profiles to authenticated;
grant update (display_name, homeroom_grade, homeroom_class) on public.profiles to authenticated;

grant select on public.teacher_emails to authenticated;

grant select, delete on public.students to authenticated;
grant insert (teacher_id, grade, class_no, name) on public.students to authenticated;
grant update (grade, class_no, name) on public.students to authenticated;

-- share_links: 토큰은 DB가 만든다(클라이언트가 지정 불가). join_code는 서버 함수가 만든다
grant select, delete on public.share_links to authenticated;
grant insert (teacher_id, app_slug, content_id, class_mode, expires_at, is_active) on public.share_links to authenticated;
grant update (class_mode, expires_at, is_active) on public.share_links to authenticated;

grant select, delete on public.activity_index to authenticated;
grant insert (teacher_id, app_slug, content_id, title, url, last_used_at) on public.activity_index to authenticated;
grant update (title, url, last_used_at) on public.activity_index to authenticated;

grant select, insert, update, delete on public.apps to authenticated;

-- ------------------------------------------------------------------
-- 5. RLS 정책
-- ------------------------------------------------------------------
-- 내 프로필은 읽기만. 표시 이름·담임 반만 수정(컬럼 권한). 인증 상태 변경은 서버 함수만
create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_read_admin on public.profiles for select to authenticated
  using ((select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy teacher_emails_read_own on public.teacher_emails for select to authenticated
  using (user_id = (select auth.uid()));

-- 인증된 교사는 자기 학생·링크·활동만 다룬다
create policy students_owner on public.students for all to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()));

create policy share_links_owner on public.share_links for all to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()));

create policy activity_index_owner on public.activity_index for all to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select public.is_verified_teacher()));

-- 앱 목록: 로그인한 교사는 활성 앱만 읽고, 관리자만 수정
create policy apps_read on public.apps for select to authenticated
  using (is_active or (select public.is_admin()));
create policy apps_admin_write on public.apps for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
