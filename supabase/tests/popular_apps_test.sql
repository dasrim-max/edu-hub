-- 인기 앱(popular_apps) 시험. 마이그레이션 *_popular_apps.sql 적용 뒤 실행(적용 전 시험은 그 SQL 을 begin 다음에 붙여 넣는다. 2026-12-07 적용 전 6가지·적용 뒤 5가지 통과).
-- 한 트랜잭션 안에서 실행하고 마지막에 오류를 내어 되돌린다 → 가짜 데이터는 남지 않음. 결과는 오류 문구 TEST_RESULT 에.
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사1"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사2"}',now(),now()),
       ('44444444-4444-4444-8444-444444444444','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t4@test.invalid','{"provider":"kakao"}','{"name":"교사3"}',now(),now()),
       ('55555555-5555-4555-8555-555555555555','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t5@test.invalid','{"provider":"kakao"}','{"name":"미인증"}',now(),now());
update public.profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','44444444-4444-4444-8444-444444444444');
-- zz-a: 교사1 이 지금 두 번(1명), 교사2 가 3일 전 → 지금 1, 7일 2
-- zz-b: 교사2 가 10일 전(7일 밖) + 교사3 이 진행 중 수업의 지금 단계 → 지금 1, 7일 0
-- zz-c: 교사1 이 진행 중이지만 3시간 넘게 그대로인 수업 → 세지 않음
insert into public.app_launches (teacher_id, app_slug, launched_at) values
  ('11111111-1111-4111-8111-111111111111','zz-a', now() - interval '5 minutes'),
  ('11111111-1111-4111-8111-111111111111','zz-a', now() - interval '10 minutes'),
  ('22222222-2222-4222-8222-222222222222','zz-a', now() - interval '3 days'),
  ('22222222-2222-4222-8222-222222222222','zz-b', now() - interval '10 days');
insert into public.lesson_flows (id, teacher_id, title, current_step, is_live, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444','시험 수업', 1, true, now() - interval '20 minutes'),
  ('aaaaaaaa-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111','오래된 수업', 0, true, now() - interval '3 hours');
insert into public.lesson_flow_steps (flow_id, teacher_id, position, app_slug, content_id, title) values
  ('aaaaaaaa-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444',0,'zz-a','00000000-0000-4000-8000-00000000a99a','1'),
  ('aaaaaaaa-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444',1,'zz-b','00000000-0000-4000-8000-00000000a99a','2'),
  ('aaaaaaaa-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111',0,'zz-c','00000000-0000-4000-8000-00000000a99a','1');
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select 'zz-a: 지금 1명(같은 교사 두 번은 1명) · 7일 2명', exists (select 1 from public.popular_apps() where app_slug='zz-a' and now_teachers=1 and week_teachers=2);
insert into r(name,pass) select 'zz-b: 진행 중 수업 지금 단계 → 지금 1명 · 10일 전은 7일에 안 셈', exists (select 1 from public.popular_apps() where app_slug='zz-b' and now_teachers=1 and week_teachers=0);
insert into r(name,pass) select 'zz-c: 3시간 넘게 그대로인 진행 중 수업은 세지 않음', not exists (select 1 from public.popular_apps() where app_slug='zz-c');
insert into r(name,pass) select '교사 id 는 돌려주지 않음(칸 3개)', (select count(*) from information_schema.routines r2 join information_schema.parameters p on p.specific_name=r2.specific_name where r2.routine_name='popular_apps' and p.parameter_mode='OUT')=3;

select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
insert into r(name,pass) select '미인증 교사: 빈 결과', not exists (select 1 from public.popular_apps());
reset role;
set local role anon;
do $$ begin
  begin perform public.popular_apps(); insert into r(name,pass) values('anon: 부를 수 없음', false);
  exception when others then insert into r(name,pass) values('anon: 부를 수 없음', true); end;
end $$;
reset role;
do $$ declare res text; begin
  select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), ' | ' order by n) into res from r;
  raise exception 'TEST_RESULT %', res;
end $$;
