-- 앱 사용량 한도 시험(20261219120000_app_quota.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into apps (slug, name, url, category, sort_order, is_active) values ('zz-quota-test', '한도 시험 앱', '/zz-quota-test/', 'learning', 999, true);
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

insert into r(name,pass) select '기본값: 한도 없음·체험판 20%·1학생·분 20·멈춤 아님',
  (select quota_min is null and trial_share = 20 and quota_rate = 20 and not paused from apps where slug='zz-quota-test');
create temp table hits on commit drop as select public.app_usage_hit('zz-quota-test') as v from generate_series(1, 2);   -- 세는 것과 읽는 것은 다른 문장에서(같은 문장 안에서는 방금 더한 줄이 안 보임)
insert into r(name,pass) select '한도 없으면 세기만 하고 ok', (select bool_and(v = 'ok') from hits)
  and (select sum(calls) from app_usage where app_slug='zz-quota-test') = 2;
insert into r(name,pass) select '섬피스 한도: 200명 × 80분, 30번', (select quota_min = 16000 and quota_rate = 30 from apps where slug='islands') or not exists (select 1 from apps where slug='islands');

-- 한도: 1명 × 1분, 1학생·분 5번, 체험판 0% → 정식판 5번
update apps set quota_students = 1, quota_minutes = 1, quota_rate = 5, trial_share = 0 where slug='zz-quota-test';
delete from app_usage where app_slug='zz-quota-test';
select public.app_usage_hit('zz-quota-test') from generate_series(1, 5);
insert into r(name,pass) select '다섯 번까지 세고 여섯 번째는 quota(세지 않음)', public.app_usage_hit('zz-quota-test') = 'quota'
  and (select sum(calls) from app_usage where app_slug='zz-quota-test') = 5;
insert into r(name,pass) select '여러 줄(shard)로 나뉘어 쌓임', (select count(*) from app_usage where app_slug='zz-quota-test') between 1 and 16;
insert into r(name,pass) select 'app_gate: quota 와 다음 달 1일', (select public.app_gate('zz-quota-test') ->> 'state') = 'quota'
  and (select (public.app_gate('zz-quota-test') ->> 'reopen')::date) = (date_trunc('month', now() at time zone 'Asia/Seoul') + interval '1 month')::date;
update app_usage set month = (month - interval '1 month')::date where app_slug='zz-quota-test';
insert into r(name,pass) select '지난달 사용량은 이번 달 한도에 안 셈', public.app_usage_hit('zz-quota-test') = 'ok';

update apps set paused = true where slug='zz-quota-test';
insert into r(name,pass) select '멈춘 앱은 paused', public.app_usage_hit('zz-quota-test') = 'paused' and (public.app_gate('zz-quota-test') ->> 'state') = 'paused';
insert into r(name,pass) select '멈춘 앱은 체험판도 paused', public.app_trial_reserve('zz-quota-test', 2, 10) = 'paused';

-- 체험판: 10명 × 10분 × 20% = 20 기기·분
update apps set paused = false, quota_students = 10, quota_minutes = 10, trial_share = 20 where slug='zz-quota-test';
insert into r(name,pass) select '체험판 몫 안에서는 ok(2대 × 10분)', public.app_trial_reserve('zz-quota-test', 2, 10) = 'ok';
insert into r(name,pass) select '체험판 몫을 넘으면 trial(1대 × 1분 더)', public.app_trial_reserve('zz-quota-test', 1, 1) = 'trial';
do $$ begin
  perform public.app_trial_reserve('zz-quota-test', 13, 10);
  insert into r(name,pass) values('기기 13대는 거절', false);
exception when invalid_parameter_value then insert into r(name,pass) values('기기 13대는 거절', true); end $$;
insert into r(name,pass) select '모르는 앱은 ok', public.app_usage_hit('zz-no-such-app') = 'ok' and (public.app_gate('zz-no-such-app') ->> 'state') = 'ok';

set local role anon;
insert into r(name,pass) select '로그인 없이 app_gate 는 부를 수 있다', has_function_privilege('public.app_gate(text)', 'execute');
insert into r(name,pass) select '로그인 없이 세기·체험판 떼기는 못 부른다(서버 함수만)',
  not has_function_privilege('public.app_usage_hit(text,uuid)', 'execute') and not has_function_privilege('public.app_trial_reserve(text,integer,integer)', 'execute');
insert into r(name,pass) select '로그인 없이 사용량 표를 못 읽는다', not has_table_privilege('app_usage', 'select');
reset role;
set local role authenticated;
insert into r(name,pass) select '교사도 세기 함수는 못 부른다', not has_function_privilege('public.app_usage_hit(text,uuid)', 'execute');
insert into r(name,pass) select '교사도 사용량 표를 직접 못 읽는다', not has_table_privilege('app_usage', 'select');
do $$ begin
  perform public.admin_app_usage();
  insert into r(name,pass) values('관리자가 아니면 admin_app_usage 거절', false);
exception when insufficient_privilege then insert into r(name,pass) values('관리자가 아니면 admin_app_usage 거절', true); end $$;
reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where pass is not true) as fails from r;
rollback;
