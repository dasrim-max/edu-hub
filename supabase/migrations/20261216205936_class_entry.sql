-- 학생 초대 "학급으로 입장"(2026-12-16): QR → 번호·비밀 그림 없이 "○학년 ○반"으로 바로 앱.
-- 학급 세션은 어느 학생인지 모른다(학생 id·번호·별명 없음, 학년·반·교사만). 설계: docs/학생-가명-설계.md 12장
--  1) apps.class_entry : 앱이 학급 입장을 허락하는지(관리자 앱 등록 체크 상자, 기본 꺼짐 → 지금 앱들은 그대로)
--  2) share_links.entry_mode : 'student'(학생별 입장, 기본) | 'class'(학급으로 입장)
--  3) student_sessions : kind 'student' | 'class'. 학급 세션은 student_id 없이 학년·반·링크를 둔다
--  4) 링크를 끄거나, 입장 방식·반 입력 방식을 바꾸거나, 참여 코드·QR 을 새로 만들면 그 링크의 학급 세션을 끝낸다
--  5) renew_share_link : 학급 링크의 QR(토큰)과 참여 코드를 새로 만든다(QR 사진이 밖으로 퍼졌을 때)

-- ── 1. 앱이 허락 ─────────────────────────────────────────────────
alter table public.apps add column if not exists class_entry boolean not null default false;
grant select (class_entry), insert (class_entry), update (class_entry) on public.apps to authenticated;

-- ── 2. 링크 입장 방식 ────────────────────────────────────────────
alter table public.share_links add column if not exists entry_mode text not null default 'student'
  check (entry_mode in ('student', 'class'));
grant insert (entry_mode), update (entry_mode) on public.share_links to authenticated;

-- ── 3. 학급 세션 ─────────────────────────────────────────────────
alter table public.student_sessions alter column student_id drop not null;
alter table public.student_sessions
  add column if not exists kind text not null default 'student' check (kind in ('student', 'class')),
  add column if not exists grade smallint check (grade between 1 and 6),
  add column if not exists class_no smallint check (class_no between 1 and 30),
  add column if not exists link_id uuid references public.share_links(id) on delete cascade;
alter table public.student_sessions add constraint student_sessions_kind_shape check (
  (kind = 'student' and student_id is not null and grade is null and class_no is null and link_id is null)
  or (kind = 'class' and student_id is null and grade is not null and class_no is not null and link_id is not null)
);
create index if not exists student_sessions_link on public.student_sessions (link_id) where link_id is not null;

-- ── 4. 링크가 바뀌면 그 링크의 학급 세션을 끝낸다 ──────────────────
create or replace function private.share_link_end_class_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.is_active and not new.is_active)
     or new.entry_mode is distinct from old.entry_mode
     or new.class_mode is distinct from old.class_mode
     or new.join_code is distinct from old.join_code
     or new.token is distinct from old.token
     or (new.expires_at is not null and new.expires_at <= now()) then
    delete from public.student_sessions where link_id = new.id;
  end if;
  return new;
end $$;
revoke all on function private.share_link_end_class_sessions() from public, anon, authenticated;
drop trigger if exists share_links_end_class_sessions on public.share_links;
create trigger share_links_end_class_sessions after update on public.share_links
  for each row execute function private.share_link_end_class_sessions();

-- ── 5. QR·참여 코드 새로 만들기(학급 링크 전용) ─────────────────────
-- 링크 주인(인증된 교사)만. 토큰을 새로 만들고, 참여 코드가 있으면 그것도 새로 만든다 → 위 트리거가 학급 세션을 끝낸다.
-- 학생별 입장 링크는 인쇄해 둔 QR 이 바뀌지 않게 이 함수를 쓰지 않는다.
create or replace function public.renew_share_link(p_link_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_has_code boolean;
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  select join_code is not null into v_has_code from public.share_links
    where id = p_link_id and teacher_id = auth.uid() and entry_mode = 'class';
  if not found then
    raise exception 'not_found' using errcode = '42501';
  end if;
  update public.share_links set token = encode(extensions.gen_random_bytes(24), 'hex') where id = p_link_id;
  if v_has_code then perform public.issue_join_code(p_link_id); end if;
end $$;
revoke all on function public.renew_share_link(uuid) from public, anon;
grant execute on function public.renew_share_link(uuid) to authenticated;
