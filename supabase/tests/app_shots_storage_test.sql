-- 앱 첫 화면 사진 보관함(app-shots) 시험. 마이그레이션 20261123100000 적용 뒤 실행.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
-- (지우기 규칙은 SQL 로 시험할 수 없다: storage 는 SQL 로 직접 지우는 것을 막는다. 관리자 화면에서 사진을 바꿔 확인)
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update public.profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333');
update public.profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 관리자
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
do $$ begin
  begin insert into storage.objects (bucket_id, name, owner_id) values ('app-shots','weather/1.webp','33333333-3333-4333-8333-333333333333'); insert into r(name,pass) values('관리자: 사진 올리기', true);
  exception when others then insert into r(name,pass) values('관리자: 사진 올리기 ('||sqlerrm||')', false); end;
end $$;
insert into r(name,pass) select '관리자: 올린 사진 보임', (select count(*) from storage.objects where bucket_id='app-shots' and name='weather/1.webp')=1;
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('moaboard-files','x/zz.webp'); insert into r(name,pass) values('관리자 규칙이 다른 보관함까지 열지 않음', (select count(*) from storage.objects where bucket_id='moaboard-files' and name='x/zz.webp')=0);
  exception when others then insert into r(name,pass) values('관리자 규칙이 다른 보관함까지 열지 않음', true); end;
end $$;

-- 교사
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('app-shots','weather/2.webp'); insert into r(name,pass) values('교사: 사진 올리기 거부', false);
  exception when others then insert into r(name,pass) values('교사: 사진 올리기 거부', true); end;
end $$;
do $$ declare c int; begin
  update storage.objects set name='weather/hack.webp' where bucket_id='app-shots'; get diagnostics c = row_count;
  insert into r(name,pass) values('교사: 사진 바꾸기 0건', c=0);
end $$;
insert into r(name,pass) select '교사: 보관함 목록 안 보임(사진은 공개 주소로만)', (select count(*) from storage.objects where bucket_id='app-shots')=0;

-- 로그인하지 않은 사용자
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('app-shots','weather/3.webp'); insert into r(name,pass) values('anon: 사진 올리기 거부', false);
  exception when others then insert into r(name,pass) values('anon: 사진 올리기 거부', true); end;
end $$;

reset role;
insert into r(name,pass) select '보관함: 공개 읽기 · 1MB · 그림만', (select public and file_size_limit=1048576 and allowed_mime_types @> array['image/webp'] from storage.buckets where id='app-shots');
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
