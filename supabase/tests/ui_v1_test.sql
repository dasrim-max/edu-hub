-- 디자인 v1.0 DB 시험: 홈 방식 catalog 저장, 앱 첫 화면 사진(shot). 한 트랜잭션에서 실행하고 롤백한다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333');
update profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into apps (slug, name, url, category, is_active) values ('zz-test', '시험 앱', '/zz/', 'learning', true);
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated; grant usage, select on sequence r_n_seq to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
do $$ declare c int; begin
  update profiles set home_layout='catalog' where id=auth.uid(); get diagnostics c = row_count;
  insert into r(name,pass) values('교사: 홈 방식 catalog 저장', c=1);
  update apps set shot='/zz/shot.png' where slug='zz-test'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사: 첫 화면 사진 수정 0건', c=0);
end $$;
do $$ begin
  begin update profiles set home_layout='grid' where id=auth.uid(); insert into r(name,pass) values('없는 홈 방식 거부', false);
  exception when others then insert into r(name,pass) values('없는 홈 방식 거부', true); end;
end $$;
insert into r(name,pass) select '교사: 첫 화면 사진 읽기', (select shot is null from apps where slug='zz-test');
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ declare c int; begin
  update apps set shot='/zz/shot.png' where slug='zz-test'; get diagnostics c = row_count;
  insert into r(name,pass) values('관리자: 첫 화면 사진 저장', c=1);
end $$;
do $$ begin
  begin update apps set shot='javascript:alert(1)' where slug='zz-test'; insert into r(name,pass) values('잘못된 사진 주소 거부', false);
  exception when others then insert into r(name,pass) values('잘못된 사진 주소 거부', true); end;
end $$;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
