-- 할 일 콩이 받기 링크 DB 시험(kongi_releases). 마이그레이션 20261214060000 적용 뒤 실행.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('a1111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ad@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now()),
       ('b2222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t@test.invalid','{"provider":"kakao"}','{"name":"교사"}',now(),now());
update profiles set role = 'admin', teacher_status = 'verified' where id = 'a1111111-1111-4111-8111-111111111111';
update profiles set teacher_status = 'verified' where id = 'b2222222-2222-4222-8222-222222222222';

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.fails(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;

-- 관리자
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}';
select admin_save_kongi_release('0.5.2', 'https://github.com/dasrim-max/edu-hub/raw/main/tools/kongi-desktop/dist/KongiTodo-Setup-0.5.2.exe', '폰 동기화');
select admin_save_kongi_release('v0.4.1', 'https://github.com/dasrim-max/edu-hub/raw/abc/KongiTodo-Setup-0.4.1.exe');
select admin_save_kongi_release('0.10.0', 'https://raw.githubusercontent.com/dasrim-max/x/main/KongiTodo-Setup-0.10.0.exe');
insert into r(name,pass) select '관리자: 버전 3개 저장(v 는 떼어 냄)', (select count(*) from kongi_releases()) = 3 and exists (select 1 from kongi_releases() where version = '0.4.1');
insert into r(name,pass) select '최신 먼저(0.10.0 > 0.5.2 > 0.4.1, 글자 순서 아님)', (select array_agg(version) from kongi_releases()) = array['0.10.0','0.5.2','0.4.1'];
select admin_save_kongi_release('0.5.2', 'https://github.com/dasrim-max/edu-hub/raw/main/new.exe', '고침');
insert into r(name,pass) select '같은 버전 다시 저장 → 링크·메모만 고침(개수 그대로)',
  (select count(*) from kongi_releases()) = 3 and (select url from kongi_releases() where version = '0.5.2') = 'https://github.com/dasrim-max/edu-hub/raw/main/new.exe'
  and (select note from kongi_releases() where version = '0.5.2') = '고침';
insert into r(name,pass) select '깃허브가 아닌 주소 거절', pg_temp.fails($$select admin_save_kongi_release('0.6.0', 'https://evil.example.com/a.exe')$$) like '%bad_url%';
insert into r(name,pass) select 'http(보안 아님) 거절', pg_temp.fails($$select admin_save_kongi_release('0.6.0', 'http://github.com/a.exe')$$) like '%bad_url%';
insert into r(name,pass) select 'javascript: 주소 거절', pg_temp.fails($$select admin_save_kongi_release('0.6.0', 'javascript:alert(1)')$$) like '%bad_url%';
insert into r(name,pass) select '버전 형식 거절', pg_temp.fails($$select admin_save_kongi_release('최신', 'https://github.com/a.exe')$$) like '%bad_version%';
insert into r(name,pass) select '표를 직접 읽지 못함(함수로만)', pg_temp.fails($$select * from kongi_releases$$) is not null;

-- 일반 교사
set local request.jwt.claims = '{"sub":"b2222222-2222-4222-8222-222222222222","role":"authenticated"}';
insert into r(name,pass) select '교사: 목록은 읽음', (select count(*) from kongi_releases()) = 3;
insert into r(name,pass) select '교사: 저장 못 함', pg_temp.fails($$select admin_save_kongi_release('0.6.0', 'https://github.com/a.exe')$$) is not null;
insert into r(name,pass) select '교사: 지우기 못 함', pg_temp.fails(format('select admin_delete_kongi_release(%L)', (select id from kongi_releases() where version = '0.4.1'))) is not null;

-- 관리자: 지우기
set local request.jwt.claims = '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}';
select admin_delete_kongi_release((select id from kongi_releases() where version = '0.4.1'));
insert into r(name,pass) select '관리자: 지우기', (select count(*) from kongi_releases()) = 2;

-- 로그인 안 함
reset role; set local role anon;
insert into r(name,pass) select '로그인 안 함: 목록 못 읽음', pg_temp.fails($$select * from kongi_releases()$$) is not null;
reset role;

select n, name, pass from r order by n;
select count(*) filter (where not pass) as fails, count(*) as total from r;
rollback;
