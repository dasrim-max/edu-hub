-- 앱 사용량 한도 제외 교사 시험(20261219150000_app_quota_exempt.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('11111111-1111-4111-8111-1111111111a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
  ('11111111-1111-4111-8111-1111111111a2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-1111111111a1','11111111-1111-4111-8111-1111111111a2');
insert into apps (slug, name, url, category, sort_order, is_active, quota_students, quota_minutes, quota_rate, trial_share)
  values ('zz-quota-ex', '제외 시험 앱', '/zz-quota-ex/', 'learning', 999, true, 1, 1, 2, 0);   -- 한도 2번
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

select public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a1') from generate_series(1, 2);
insert into r(name,pass) select '일반 교사 학생: 두 번까지 세고 세 번째는 quota', public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a1') = 'quota';
insert into r(name,pass) select '지정 전에는 교사 B 학생도 quota', public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a2') = 'quota';
update profiles set quota_exempt = true where id = '11111111-1111-4111-8111-1111111111a2';
create temp table h2 on commit drop as select public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a2') as v from generate_series(1, 3);
insert into r(name,pass) select '한도 제외 교사 B 의 학생은 한도를 넘어도 ok', (select bool_and(v = 'ok') from h2);
insert into r(name,pass) select '제외 교사 몫은 따로 셈(앱 한도 그대로)', (select sum(exempt_calls) = 3 and sum(calls) = 2 from app_usage where app_slug='zz-quota-ex');
insert into r(name,pass) select 'app_gate_for: A 는 quota, B 는 ok',
  (public.app_gate_for('zz-quota-ex', '11111111-1111-4111-8111-1111111111a1') ->> 'state') = 'quota' and (public.app_gate_for('zz-quota-ex', '11111111-1111-4111-8111-1111111111a2') ->> 'state') = 'ok';
update apps set paused = true where slug='zz-quota-ex';
insert into r(name,pass) select '멈춘 앱도 제외 교사는 ok, 다른 교사는 paused',
  public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a2') = 'ok' and public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a1') = 'paused';
update profiles set role = 'admin' where id = '11111111-1111-4111-8111-1111111111a1';
insert into r(name,pass) select '관리자는 지정하지 않아도 늘 제외', public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a1') = 'ok';
update profiles set role = 'teacher', teacher_status = 'suspended' where id = '11111111-1111-4111-8111-1111111111a2';
insert into r(name,pass) select '정지된 교사는 지정돼 있어도 제외 아님', public.app_usage_hit('zz-quota-ex', '11111111-1111-4111-8111-1111111111a2') = 'paused';

set local role authenticated;
insert into r(name,pass) select '교사는 quota_exempt 를 고칠 수 없다', not has_column_privilege('profiles', 'quota_exempt', 'update');
insert into r(name,pass) select '교사는 app_gate_for 를 못 부른다(서버 함수만)', not has_function_privilege('public.app_gate_for(text,uuid)', 'execute');
do $$ begin
  perform public.admin_set_quota_exempt('11111111-1111-4111-8111-1111111111a2', true);
  insert into r(name,pass) values('관리자가 아니면 한도 제외를 못 켠다', false);
exception when insufficient_privilege then insert into r(name,pass) values('관리자가 아니면 한도 제외를 못 켠다', true); end $$;
reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where pass is not true) as fails from r;
rollback;
