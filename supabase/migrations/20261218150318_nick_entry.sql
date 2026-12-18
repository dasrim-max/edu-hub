-- 학생 초대 "별명으로 입장"(2026-12-18): 학생 명단 등록 없이 QR → 별명만 고르면 학생마다 따로 참여(개인 게임 가능).
-- 별명 학생은 그 링크(QR)에 묶인 "임시 학생"이다: 학생 표(students)에 번호 없이 별명·링크만 있는 줄을 만든다.
--   → 앱은 지금처럼 학생 id 로 기록하면 되고(앱 표의 students 외래 키 그대로), 수업이 끝나면 그 줄을 지우는 것만으로
--     세션·앱 기록이 함께 지워진다(앱 외래 키 cascade / set null — 학년 말 삭제와 같은 규칙).
-- 지우는 때: 링크를 끄거나 · 입장 방식·반 입력 방식을 바꾸거나 · 참여 코드·QR 을 새로 만들거나 · 유효 기간이 끝나거나 · 들어온 지 1시간(수업 한 시간 단위).
--   세션도 들어온 때부터 1시간이면 끝난다(서버 함수 NICK_MAX_MS). 명단 학생·학급 세션은 지금처럼 최대 4시간
-- 서버에는 별명·학년·반·링크·기기 열쇠 해시(secret_hash 칸, 같은 기기 이어 들어오기)만(실명·번호·비밀 그림 없음). 설계: docs/학생-가명-설계.md 13장
--  1) apps.nick_entry : 앱이 별명 입장을 허락하는지(관리자 앱 등록 체크 상자, 기본 꺼짐)
--  2) share_links.entry_mode 에 'nick'
--  3) students.link_id : 임시 학생이 들어온 링크. 임시 학생은 번호가 없고 별명이 꼭 있다. 교사 화면에서는 이 칸을 정할 수 없다
--  4) 링크가 바뀌면 학급 세션과 함께 임시 학생도 지운다(트리거) + 10분마다 기간 끝·1시간 지난 임시 학생 정리(pg_cron)

-- ── 1. 앱이 허락 ─────────────────────────────────────────────────
alter table public.apps add column if not exists nick_entry boolean not null default false;
grant select (nick_entry), insert (nick_entry), update (nick_entry) on public.apps to authenticated;

-- ── 2. 링크 입장 방식 ────────────────────────────────────────────
alter table public.share_links drop constraint if exists share_links_entry_mode_check;
alter table public.share_links add constraint share_links_entry_mode_check check (entry_mode in ('student', 'class', 'nick'));

-- ── 3. 임시 학생 ─────────────────────────────────────────────────
alter table public.students add column if not exists link_id uuid references public.share_links(id) on delete cascade;
alter table public.students alter column number drop not null;
alter table public.students add constraint students_temp_shape check (
  (link_id is null and number is not null)
  or (link_id is not null and number is null and nickname is not null)
);
create index if not exists students_link on public.students (link_id) where link_id is not null;
-- 교사는 link_id 를 정할 수 없다(insert·update 권한에 넣지 않음). 읽기는 된다(명단 화면에서 임시 학생을 빼려고)
grant select (link_id) on public.students to authenticated;

-- ── 4. 링크가 바뀌면 학급 세션과 임시 학생을 끝낸다 ─────────────────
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
    delete from public.students where link_id = new.id;   -- 임시 학생(별명 입장): 세션·앱 기록도 함께 지워진다
  end if;
  return new;
end $$;
revoke all on function private.share_link_end_class_sessions() from public, anon, authenticated;

-- QR 새로 만들기: 별명 링크도 쓸 수 있게(퍼진 QR 막기)
create or replace function public.renew_share_link(p_link_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_has_code boolean;
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  select join_code is not null into v_has_code from public.share_links
    where id = p_link_id and teacher_id = auth.uid() and entry_mode in ('class', 'nick');
  if not found then
    raise exception 'not_found' using errcode = '42501';
  end if;
  update public.share_links set token = encode(extensions.gen_random_bytes(24), 'hex') where id = p_link_id;
  if v_has_code then perform public.issue_join_code(p_link_id); end if;
end $$;
revoke all on function public.renew_share_link(uuid) from public, anon;
grant execute on function public.renew_share_link(uuid) to authenticated;

-- 유효 기간이 저절로 끝난 링크(갱신이 없어 트리거가 안 도는 경우)·들어온 지 1시간 지난 임시 학생 정리
create or replace function private.nick_students_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.students s
  where s.link_id is not null and (
    s.created_at < now() - interval '1 hour'
    or exists (select 1 from public.share_links l where l.id = s.link_id
               and (not l.is_active or l.entry_mode <> 'nick' or (l.expires_at is not null and l.expires_at <= now())))
  );
$$;
revoke all on function private.nick_students_cleanup() from public, anon, authenticated;
select cron.unschedule('nick-students-cleanup') where exists (select 1 from cron.job where jobname = 'nick-students-cleanup');
select cron.schedule('nick-students-cleanup', '*/10 * * * *', 'select private.nick_students_cleanup()');
