-- 앱 사용량 한도: 관리자가 지정한 교사는 계속 쓴다(운영 교사 요청 2026-12-19, 설계 docs/앱-사용량-한도-설계.md 8장).
--   profiles.quota_exempt  관리자가 교사 목록에서 켬. 관리자(role admin)는 켜지 않아도 늘 제외.
--   제외 교사의 학생 호출은 앱 한도와 따로 센다(app_usage.exempt_calls) — 앱 한도에 들어가지 않고, 한도·멈추기로 막지 않는다.
--   (별도 한도는 두지 않음: 관리자 화면에 따로 보여 주고, 요금제 전체 줄에는 함께 더한다)

alter table public.profiles add column if not exists quota_exempt boolean not null default false;   -- 교사는 못 고침(update 권한 없음), 관리자 함수만
alter table public.app_usage add column if not exists exempt_calls bigint not null default 0;

/** 한도에서 빼 주는 교사: 인증된 교사이면서 관리자이거나 관리자가 지정함 */
create or replace function private.quota_exempt(p_teacher uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select p.teacher_status = 'verified' and (p.role = 'admin' or p.quota_exempt)
                     from public.profiles p where p.id = p_teacher), false)
$$;

-- 학생 서버 함수가 부를 때마다(공통 studentRequest). p_teacher = 그 학생의 선생님. 제외 교사면 따로 세고 늘 ok
drop function if exists public.app_usage_hit(text);
create or replace function public.app_usage_hit(p_slug text, p_teacher uuid default null) returns text
  language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if p_teacher is not null and private.quota_exempt(p_teacher) then
    insert into public.app_usage (app_slug, month, shard, exempt_calls)
    values (p_slug, private.kst_month(), floor(random() * 16)::smallint, 1)
    on conflict (app_slug, month, shard) do update set exempt_calls = public.app_usage.exempt_calls + 1;
    return 'ok';
  end if;
  v := private.app_state(p_slug);
  if v <> 'ok' then return v; end if;
  insert into public.app_usage (app_slug, month, shard, calls)
  values (p_slug, private.kst_month(), floor(random() * 16)::smallint, 1)
  on conflict (app_slug, month, shard) do update set calls = public.app_usage.calls + 1;
  return 'ok';
end $$;
revoke all on function public.app_usage_hit(text, uuid) from public, anon, authenticated;
grant execute on function public.app_usage_hit(text, uuid) to service_role;

-- 앱이 열릴 때 상태. 로그인한 교사가 제외 교사면 늘 ok(알림 띠 없음). 로그인 없이(체험판)도 부름
create or replace function public.app_gate(p_slug text) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'state', case when (select auth.uid()) is not null and private.quota_exempt((select auth.uid())) then 'ok' else private.app_state(p_slug) end,
    'reopen', private.kst_next_month())
$$;

-- 학생이 들어올 때(student-session, 서버 함수만): 그 학생의 선생님 기준 상태
create or replace function public.app_gate_for(p_slug text, p_teacher uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'state', case when private.quota_exempt(p_teacher) then 'ok' else private.app_state(p_slug) end,
    'reopen', private.kst_next_month())
$$;
revoke all on function public.app_gate_for(text, uuid) from public, anon, authenticated;
grant execute on function public.app_gate_for(text, uuid) to service_role;

-- 관리자 화면: 이번 달 앱별 사용량(제외 교사 몫 따로)
drop function if exists public.admin_app_usage();
create or replace function public.admin_app_usage() returns table (app_slug text, calls bigint, trial_dev_min bigint, exempt_calls bigint, month date)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select u.app_slug, sum(u.calls)::bigint, sum(u.trial_dev_min)::bigint, sum(u.exempt_calls)::bigint, private.kst_month()
    from public.app_usage u where u.month = private.kst_month() group by u.app_slug;
end $$;
revoke all on function public.admin_app_usage() from public, anon;
grant execute on function public.admin_app_usage() to authenticated;

-- 관리자: 교사 한도 제외 켜고 끄기 / 지정된 교사 목록
create or replace function public.admin_set_quota_exempt(p_teacher uuid, p_on boolean) returns boolean
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set quota_exempt = coalesce(p_on, false) where id = p_teacher;
  if not found then raise exception 'no_teacher' using errcode = 'P0002'; end if;
  return coalesce(p_on, false);
end $$;
revoke all on function public.admin_set_quota_exempt(uuid, boolean) from public, anon;
grant execute on function public.admin_set_quota_exempt(uuid, boolean) to authenticated;

create or replace function public.admin_quota_exempt_ids() returns setof uuid
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select p.id from public.profiles p where p.quota_exempt or p.role = 'admin';
end $$;
revoke all on function public.admin_quota_exempt_ids() from public, anon;
grant execute on function public.admin_quota_exempt_ids() to authenticated;
