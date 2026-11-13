-- 5단계: 학생 입장(명단 대조)·학생 세션·참여 코드·명단 상한
-- 학생은 Supabase 로그인 계정이 아니다. 입장은 서버 함수(student-join)만 처리하고, 세션은 해시로만 저장한다.

-- 학생 이름은 앞뒤 공백 없이, 연속 공백 없이 저장(입장 시 같은 규칙으로 비교)
alter table public.students
  add constraint students_name_normalized check (name = btrim(name) and name !~ '\s\s');

-- 교사 한 명당 학생 1000명 상한(남용 방지)
create or replace function private.students_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.students where teacher_id = new.teacher_id) >= 1000 then
    raise exception 'student_limit' using errcode = 'P0001', hint = '교사 한 명당 학생은 1000명까지 등록할 수 있습니다.';
  end if;
  return new;
end $$;
revoke all on function private.students_limit() from public, anon, authenticated;
create trigger students_limit before insert on public.students
  for each row execute function private.students_limit();

-- 학생 세션: 토큰 원문은 저장하지 않고 HMAC 해시만 둔다. 20분 유휴 만료(슬라이딩), 최대 4시간
create table public.student_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  student_id uuid not null references public.students(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  max_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index student_sessions_max_exp on public.student_sessions (max_expires_at);

-- 입장 시도 기록(무차별 대입 제한용). IP는 원문이 아니라 HMAC 해시
create table public.student_join_attempts (
  id bigint generated always as identity primary key,
  link_id uuid references public.share_links(id) on delete cascade,
  ip_hash text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index student_join_attempts_ip on public.student_join_attempts (ip_hash, created_at);
create index student_join_attempts_link on public.student_join_attempts (link_id, created_at);

-- 두 테이블은 서버 함수만 쓴다: RLS 켜고 정책·권한 없음
alter table public.student_sessions enable row level security;
alter table public.student_join_attempts enable row level security;
revoke all on public.student_sessions, public.student_join_attempts from anon, authenticated;

-- 참여 코드 발급: 링크 주인(인증된 교사)만. 6자리, 헷갈리는 글자(I, O, 0, 1) 제외 32글자에서 편향 없이 고른다
create or replace function public.issue_join_code(p_link_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text; v_bytes bytea; v_i int; v_tries int := 0;
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  if not exists (select 1 from public.share_links where id = p_link_id and teacher_id = auth.uid()) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  loop
    v_bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for v_i in 0..5 loop
      v_code := v_code || substr(v_alpha, (get_byte(v_bytes, v_i) % 32) + 1, 1);
    end loop;
    begin
      update public.share_links set join_code = v_code where id = p_link_id;
      return v_code;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries > 5 then raise; end if;
    end;
  end loop;
end $$;
revoke all on function public.issue_join_code(uuid) from public, anon;
grant execute on function public.issue_join_code(uuid) to authenticated;

-- 샘플 앱 등록(포털 목록에는 보이지 않게 비활성). 학생 입장 후 이동할 주소를 찾는 데 쓴다
insert into public.apps (slug, name, url, category, sort_order, is_active)
values ('sample', '샘플 앱', '/sample/', 'learning', 999, false)
on conflict (slug) do nothing;
