-- 앱 스타일 번호 형식 시험(마이그레이션 20261125090000 적용 뒤). 한 트랜잭션, 마지막에 롤백 → 가짜 데이터는 남지 않음.
-- 형식: 영문 대문자 1글자 + 숫자 1~2자리. 목록(/shared/app-styles.js)에 없는 번호도 형식만 맞으면 저장된다(화면은 기본 스타일).
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now()),
       ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사"}',now(),now());
update public.profiles set teacher_status='verified' where id in ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111');
update public.profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into public.apps (slug, name, url, category, is_active) values ('zz-test','시험 앱','/zz/','learning',true);
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated; grant usage, select on sequence r_n_seq to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ declare c int; begin
  update public.apps set style_code='M1' where slug='zz-test'; get diagnostics c = row_count; insert into r(name,pass) values('관리자: 새 분류 번호 M1 저장', c=1);
  update public.apps set style_code='G12' where slug='zz-test'; get diagnostics c = row_count; insert into r(name,pass) values('관리자: 두 자리 번호 G12 저장', c=1);
  update public.apps set style_code=null where slug='zz-test'; get diagnostics c = row_count; insert into r(name,pass) values('관리자: 비우기(기본 스타일)', c=1);
end $$;
do $$ declare bad text; begin
  foreach bad in array array['q1','G100','X','1A','G-1','GG1'] loop
    begin update public.apps set style_code=bad where slug='zz-test'; insert into r(name,pass) values('형식 아님 거부: '||bad, false);
    exception when check_violation then insert into r(name,pass) values('형식 아님 거부: '||bad, true); end;
  end loop;
end $$;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
do $$ declare c int; begin
  update public.apps set style_code='Q2' where slug='zz-test'; get diagnostics c = row_count; insert into r(name,pass) values('교사: 스타일 번호 수정 0건(관리자만)', c=0);
end $$;

reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) result, count(*) filter (where not pass) fails from r;
rollback;
