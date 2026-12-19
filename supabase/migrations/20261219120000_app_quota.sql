-- 앱 사용량 한도(설계: docs/앱-사용량-한도-설계.md, 운영 교사 결정 2026-12-19).
-- 모든 앱이 Supabase 한 프로젝트의 한 달 한도(서버 함수 호출·실시간 메시지)를 함께 쓴다. 관리자가 앱마다 한 달 한도를 "학생·분"으로 정하고,
-- 넘으면 그 앱의 학생 참여만 막는다(교사는 앱을 열고 알림 띠만). 한도를 비워 두면 "한도 없음"(지금처럼).
--   apps.quota_students × apps.quota_minutes = apps.quota_min  한 달 학생·분(둘 중 하나라도 비면 한도 없음)
--   apps.quota_rate  1학생·분에 부르는 서버 함수 횟수(섬피스 30)
--   apps.trial_share 체험판 몫 %(기기·분)               apps.paused      관리자가 이 앱을 멈춤
--   app_usage        이번 달(한국 시간) 앱별 사용량. 같은 줄에 몰리지 않게 16줄(shard)로 나눠 더하고, 읽을 때 합친다.
-- 학생·교사 id·IP 는 저장하지 않는다(앱별 숫자만). 체험판 남용 막기는 서버 함수 app-quota 의 메모리 안에서만(저장 없음).

-- ------------------------------------------------------------------
-- 1. 앱 등록 표의 칸
-- ------------------------------------------------------------------
alter table public.apps add column if not exists quota_students integer check (quota_students is null or quota_students between 1 and 100000);
alter table public.apps add column if not exists quota_minutes integer check (quota_minutes is null or quota_minutes between 1 and 10000);
alter table public.apps add column if not exists quota_min integer generated always as (quota_students * quota_minutes) stored;
alter table public.apps add column if not exists quota_rate smallint not null default 20 check (quota_rate between 1 and 120);
alter table public.apps add column if not exists trial_share smallint not null default 20 check (trial_share between 0 and 100);
alter table public.apps add column if not exists paused boolean not null default false;
grant select (quota_students, quota_minutes, quota_min, quota_rate, trial_share, paused),
  insert (quota_students, quota_minutes, quota_rate, trial_share, paused),
  update (quota_students, quota_minutes, quota_rate, trial_share, paused) on public.apps to authenticated;   -- 쓰기는 지금처럼 관리자 정책(apps_admin_*)만 통과

-- 섬피스 바다모험: 무료 요금제 동안 200명 × 80분, 1학생·분 30번(2초마다), 체험판 20%(운영 교사 결정)
update public.apps set quota_students = 200, quota_minutes = 80, quota_rate = 30, trial_share = 20 where slug = 'islands';

-- ------------------------------------------------------------------
-- 2. 이번 달 사용량
-- ------------------------------------------------------------------
create table public.app_usage (
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  month date not null,                                   -- 한국 시간 그달 1일
  shard smallint not null check (shard between 0 and 15),
  calls bigint not null default 0,                       -- 학생 서버 함수 호출(studentRequest)
  trial_dev_min bigint not null default 0,               -- 체험판으로 떼어 둔 기기·분
  primary key (app_slug, month, shard)
);
alter table public.app_usage enable row level security;   -- 정책 없음: 아래 함수로만
revoke all on public.app_usage from anon, authenticated;

/** 한국 시간 이번 달 1일 */
create or replace function private.kst_month() returns date
  language sql stable set search_path = '' as $$ select date_trunc('month', now() at time zone 'Asia/Seoul')::date $$;

/** 다음 달 1일(한국 시간, "다시 쓸 수 있는 날") */
create or replace function private.kst_next_month() returns date
  language sql stable set search_path = '' as $$ select (private.kst_month() + interval '1 month')::date $$;

/** 앱의 지금 상태: 'ok' · 'quota'(정식판 한도 다 씀) · 'paused'. 한도가 없으면 늘 ok */
create or replace function private.app_state(p_slug text) returns text
  language sql stable security definer set search_path = '' as $$
  select case
    when a.slug is null then 'ok'
    when a.paused then 'paused'
    when a.quota_min is null then 'ok'
    when coalesce((select sum(u.calls) from public.app_usage u where u.app_slug = a.slug and u.month = private.kst_month()), 0)
         >= floor(a.quota_min::numeric * (100 - a.trial_share) / 100 * a.quota_rate) then 'quota'
    else 'ok' end
  from (select 1) one left join public.apps a on a.slug = p_slug
$$;

-- ------------------------------------------------------------------
-- 3. 함수
-- ------------------------------------------------------------------
-- 학생 서버 함수가 부를 때마다(공통 studentRequest). 막혀 있으면 세지 않고 그 상태를, 아니면 한 번 더하고 'ok'. 서버 함수(service role)만
create or replace function public.app_usage_hit(p_slug text) returns text
  language plpgsql security definer set search_path = '' as $$
declare v text := private.app_state(p_slug);
begin
  if v <> 'ok' then return v; end if;
  insert into public.app_usage (app_slug, month, shard, calls)
  values (p_slug, private.kst_month(), floor(random() * 16)::smallint, 1)
  on conflict (app_slug, month, shard) do update set calls = public.app_usage.calls + 1;
  return 'ok';
end $$;
revoke all on function public.app_usage_hit(text) from public, anon, authenticated;
grant execute on function public.app_usage_hit(text) to service_role;

-- 앱이 열릴 때 지금 상태와 다시 쓸 수 있는 날(교사 알림 띠·학생 막힘 화면). 숫자는 돌려주지 않는다. 누구나(체험판 포함)
create or replace function public.app_gate(p_slug text) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', private.app_state(p_slug), 'reopen', private.kst_next_month())
$$;
revoke all on function public.app_gate(text) from public;
grant execute on function public.app_gate(text) to anon, authenticated;

-- 체험판 몫에서 기기·분을 떼어 둔다(공통 서버 함수 app-quota 만 부름).
-- 돌려주는 값: 'ok' · 'trial'(체험판 몫 다 씀) · 'paused'. 한도가 없으면 세기만 하고 ok
create or replace function public.app_trial_reserve(p_slug text, p_devices integer, p_minutes integer) returns text
  language plpgsql security definer set search_path = '' as $$
declare a public.apps; need bigint; used bigint;
begin
  if p_devices not between 1 and 12 or p_minutes not between 1 and 90 then raise exception 'bad_request' using errcode = '22023'; end if;
  select * into a from public.apps where slug = p_slug;
  if not found then return 'ok'; end if;
  if a.paused then return 'paused'; end if;
  need := p_devices * p_minutes;
  if a.quota_min is not null then
    select coalesce(sum(trial_dev_min), 0) into used from public.app_usage where app_slug = a.slug and month = private.kst_month();
    if used + need > floor(a.quota_min::numeric * a.trial_share / 100) then return 'trial'; end if;
  end if;
  insert into public.app_usage (app_slug, month, shard, trial_dev_min)
  values (a.slug, private.kst_month(), floor(random() * 16)::smallint, need)
  on conflict (app_slug, month, shard) do update set trial_dev_min = public.app_usage.trial_dev_min + need;
  return 'ok';
end $$;
revoke all on function public.app_trial_reserve(text, integer, integer) from public, anon, authenticated;
grant execute on function public.app_trial_reserve(text, integer, integer) to service_role;

-- 관리자 화면: 이번 달 앱별 사용량
create or replace function public.admin_app_usage() returns table (app_slug text, calls bigint, trial_dev_min bigint, month date)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select u.app_slug, sum(u.calls)::bigint, sum(u.trial_dev_min)::bigint, private.kst_month()
    from public.app_usage u where u.month = private.kst_month() group by u.app_slug;
end $$;
revoke all on function public.admin_app_usage() from public, anon;
grant execute on function public.admin_app_usage() to authenticated;

-- 요금제(관리자 화면의 전체 한도 줄): portal_settings 'supabase_plan' = 'free' | 'pro'
create or replace function public.admin_set_plan(p_plan text) returns text
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_plan not in ('free', 'pro') then raise exception 'bad_plan' using errcode = '22023'; end if;
  insert into public.portal_settings (key, value, updated_at, updated_by) values ('supabase_plan', p_plan, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  return p_plan;
end $$;
revoke all on function public.admin_set_plan(text) from public, anon;
grant execute on function public.admin_set_plan(text) to authenticated;

create or replace function public.supabase_plan() returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select value from public.portal_settings where key = 'supabase_plan'), 'free')
$$;
revoke all on function public.supabase_plan() from public, anon;
grant execute on function public.supabase_plan() to authenticated;

-- ------------------------------------------------------------------
-- 4. 정리: 13개월 지난 사용량
-- ------------------------------------------------------------------
create or replace function private.app_usage_cleanup() returns void
  language sql security definer set search_path = '' as $$
  delete from public.app_usage where month < (private.kst_month() - interval '13 months');
$$;
select cron.schedule('app-usage-cleanup', '40 15 * * *', 'select private.app_usage_cleanup()');
