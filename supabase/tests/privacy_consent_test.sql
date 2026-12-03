-- 개인정보 동의 기록 시험: 본인만 기록, 화면에서 직접 고치기 불가, 형식 검사, 증빙 줄 남김.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"google"}','{"name":"교사B"}',now(),now());

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '처음에는 동의 기록 없음', (select privacy_version is null and privacy_agreed_at is null from profiles where id = auth.uid());
select public.agree_privacy('2026-12-03');
insert into r(name,pass) select '교사A: 동의 기록(판·시각)', (select privacy_version = '2026-12-03' and privacy_agreed_at is not null from profiles where id = auth.uid());
do $$ begin
  begin update profiles set privacy_version = '2099-01-01' where id = auth.uid(); insert into r(name,pass) values('화면에서 동의 칸 직접 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('화면에서 동의 칸 직접 고치기 거부', true); end;
end $$;
do $$ begin
  begin perform public.agree_privacy('12/03/2026'); insert into r(name,pass) values('판 형식 오류 거부', false);
  exception when others then insert into r(name,pass) values('판 형식 오류 거부', sqlerrm = 'bad_version'); end;
end $$;
do $$ begin
  begin perform 1 from public.privacy_consents; insert into r(name,pass) values('증빙 표 직접 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('증빙 표 직접 읽기 거부', true); end;
end $$;
select public.agree_privacy('2027-01-01');   -- 처리방침이 바뀐 뒤 다시 동의
insert into r(name,pass) select '다시 동의하면 판이 바뀜', (select privacy_version = '2027-01-01' from profiles where id = auth.uid());

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: 교사A 동의에 영향 없음', (select privacy_version is null from profiles where id = auth.uid());

reset role;
insert into r(name,pass) select '증빙 줄: 교사A 2줄, 교사B 0줄', (select count(*) = 2 from privacy_consents where user_id = '11111111-1111-4111-8111-111111111111') and (select count(*) = 0 from privacy_consents where user_id = '22222222-2222-4222-8222-222222222222');
insert into r(name,pass) select 'anon: 동의 함수 실행 불가', not has_function_privilege('anon', 'public.agree_privacy(text)', 'execute');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
