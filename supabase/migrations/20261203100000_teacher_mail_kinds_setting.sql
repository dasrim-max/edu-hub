-- 교사 인증에 쓸 수 있는 메일 종류를 관리자 화면에서 고르는 설정.
-- 값은 'official,google,general' 의 부분 목록이다(official = 공무원·학교 메일은 항상 포함, google = 구글 메일, general = 일반 메일).
-- 서버 함수 send-teacher-code 가 이 값을 읽는다. 값이 없으면 서버 비밀 ENABLED_MAIL_KINDS, 그것도 없으면 기본(공무원·학교 메일만).
-- 이미 인증된 교사에게는 영향이 없다(새 인증에만 적용).

-- 쌤허브 설정 표(키 → 글). 화면에서 직접 읽고 쓰지 않는다: 아래 함수와 서버 함수(service role)만 접근한다.
create table public.portal_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  value text not null check (char_length(value) <= 200),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.portal_settings enable row level security;
revoke all on table public.portal_settings from public, anon, authenticated;

-- 지금 저장된 메일 종류(없으면 null). 인증 화면이 안내 문구를 맞추려고 읽는다(로그인한 사용자 누구나, 비밀 값 아님)
create or replace function public.teacher_mail_kinds()
returns text language sql stable security definer set search_path = '' as $$
  select value from public.portal_settings where key = 'teacher_mail_kinds'
$$;
revoke all on function public.teacher_mail_kinds() from public, anon;
grant execute on function public.teacher_mail_kinds() to authenticated;

-- 메일 종류 저장(관리자 전용). 'google'·'general' 만 고를 수 있고 official 은 항상 포함한다(모두 막혀 아무도 인증하지 못하는 일을 막음).
-- 돌려주는 값은 정리된 목록(예: 'official,google'). 모르는 종류는 'bad_kind' 오류.
create or replace function public.admin_set_teacher_mail_kinds(p_kinds text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_k text; v_picked text[] := array['official']; v_value text;
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  foreach v_k in array string_to_array(lower(coalesce(p_kinds, '')), ',') loop
    v_k := btrim(v_k);
    if v_k = '' or v_k = 'official' then continue; end if;
    if v_k not in ('google', 'general') then raise exception 'bad_kind'; end if;
    if not (v_k = any (v_picked)) then v_picked := v_picked || v_k; end if;
  end loop;
  v_value := array_to_string(array(select k from unnest(array['official', 'google', 'general']) as k where k = any (v_picked)), ',');
  insert into public.portal_settings (key, value, updated_at, updated_by)
  values ('teacher_mail_kinds', v_value, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  return v_value;
end $$;
revoke all on function public.admin_set_teacher_mail_kinds(text) from public, anon;
grant execute on function public.admin_set_teacher_mail_kinds(text) to authenticated;
