-- 공통 파일 모듈 DB 시험(hub_files, 사용량·한도 함수, hub-files 버킷). 마이그레이션 20261124090000 적용 뒤 실행.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333');
update profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into students (id, teacher_id, grade, class_no, name) values ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111',3,2,'학생');
-- 서버 함수가 쓰는 것처럼(서버 키 = RLS 우회) 파일 기록을 넣는다
insert into hub_files (teacher_id, app_slug, content_id, owner_kind, student_id, path, kind, mime, size) values
  ('11111111-1111-4111-8111-111111111111','quiz','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','teacher',null,'quiz/11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/t/e1eeeeee-eeee-4eee-8eee-eeeeeeeeeeee.jpg','image','image/jpeg',300),
  ('11111111-1111-4111-8111-111111111111','quiz','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','student','55555555-5555-4555-8555-555555555555','quiz/11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/55555555-5555-4555-8555-555555555555/e2eeeeee-eeee-4eee-8eee-eeeeeeeeeeee.png','image','image/png',200),
  ('11111111-1111-4111-8111-111111111111','moaboard','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','teacher',null,'moaboard/11111111-1111-4111-8111-111111111111/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/t/e3eeeeee-eeee-4eee-8eee-eeeeeeeeeeee.pdf','file','application/pdf',1000),
  ('22222222-2222-4222-8222-222222222222','quiz','cccccccc-cccc-4ccc-8ccc-cccccccccccc','teacher',null,'quiz/22222222-2222-4222-8222-222222222222/cccccccc-cccc-4ccc-8ccc-cccccccccccc/t/e4eeeeee-eeee-4eee-8eee-eeeeeeeeeeee.jpg','image','image/jpeg',5000);

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

insert into r(name,pass) select '버킷 hub-files: 비공개 · 50MB', (select not public and file_size_limit = 52428800 from storage.buckets where id = 'hub-files');
insert into r(name,pass) select '버킷 hub-files: Storage 규칙 없음(서버 함수만 접근)',
  not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and (qual ilike '%hub-files%' or with_check ilike '%hub-files%'));
insert into r(name,pass) select '한도 기본값 2GB', (select file_quota_bytes = 2147483648 from profiles where id = '11111111-1111-4111-8111-111111111111');
do $$ begin
  begin insert into hub_files (teacher_id, app_slug, content_id, owner_kind, path, kind, size) values
          ('11111111-1111-4111-8111-111111111111','quiz','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','teacher','x/y.jpg','audio',1);
        insert into r(name,pass) values('없는 종류(audio) 거부', false);
  exception when check_violation then insert into r(name,pass) values('없는 종류(audio) 거부', true); end;
end $$;
do $$ begin
  begin insert into hub_files (teacher_id, app_slug, content_id, owner_kind, student_id, path, kind, size) values
          ('11111111-1111-4111-8111-111111111111','quiz','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','teacher','55555555-5555-4555-8555-555555555555','x/z.jpg','image',1);
        insert into r(name,pass) values('교사 파일에 학생 id 거부', false);
  exception when check_violation then insert into r(name,pass) values('교사 파일에 학생 id 거부', true); end;
end $$;

-- 교사A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 내 파일 3개만 보임', (select count(*) from hub_files) = 3;
insert into r(name,pass) select '교사A: 사용량 전체 1500, 한도 2GB',
  (select (u->>'total')::bigint = 1500 and (u->>'quota')::bigint = 2147483648 from (select hub_file_usage() u) x);
insert into r(name,pass) select '교사A: 앱별 사용량(moaboard 1000·1개, quiz 500·2개)',
  (select u->'apps' = '[{"app_slug":"moaboard","bytes":1000,"files":1},{"app_slug":"quiz","bytes":500,"files":2}]'::jsonb from (select hub_file_usage() u) x);
insert into r(name,pass) select '교사A: 내 한도 읽기', (select file_quota_bytes from profiles where id = auth.uid()) = 2147483648;
do $$ begin
  begin insert into hub_files (teacher_id, app_slug, content_id, owner_kind, path, kind, size) values
          ('11111111-1111-4111-8111-111111111111','quiz','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','teacher','quiz/fake.jpg','image',1);
        insert into r(name,pass) values('교사A: 파일 기록 직접 넣기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 파일 기록 직접 넣기 거부', true); end;
end $$;
do $$ begin
  begin delete from hub_files; insert into r(name,pass) values('교사A: 파일 기록 직접 지우기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 파일 기록 직접 지우기 거부', true); end;
end $$;
do $$ begin
  begin update hub_files set size = 0; insert into r(name,pass) values('교사A: 크기 고치기(사용량 줄이기) 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 크기 고치기(사용량 줄이기) 거부', true); end;
end $$;
do $$ begin
  begin update profiles set file_quota_bytes = 999999999999 where id = auth.uid(); insert into r(name,pass) values('교사A: 내 한도 늘리기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 내 한도 늘리기 거부', true); end;
end $$;
do $$ begin
  begin perform admin_set_file_quota('11111111-1111-4111-8111-111111111111', 999999999); insert into r(name,pass) values('교사A: 관리자 한도 함수 거부', false);
  exception when others then insert into r(name,pass) values('교사A: 관리자 한도 함수 거부', true); end;
end $$;
insert into r(name,pass) select '교사A: 서버 전용 한도 함수 실행 불가', not has_function_privilege('hub_file_quota_state(uuid)', 'execute');
do $$ begin
  begin insert into storage.objects (bucket_id, name) values ('hub-files', 'quiz/x.jpg'); insert into r(name,pass) values('교사A: hub-files 에 직접 올리기 거부', false);
  exception when others then insert into r(name,pass) values('교사A: hub-files 에 직접 올리기 거부', true); end;
end $$;

-- 교사B: 남의 것 안 보임
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: 자기 파일 1개만 보임', (select count(*) from hub_files) = 1;
insert into r(name,pass) select '교사B: 사용량은 자기 것만(5000)', (select (hub_file_usage()->>'total')::bigint) = 5000;

-- 관리자: 한도 바꾸기
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select admin_set_file_quota('11111111-1111-4111-8111-111111111111', 1048576);
do $$ begin
  begin perform admin_set_file_quota('11111111-1111-4111-8111-111111111111', -1); insert into r(name,pass) values('관리자: 음수 한도 거부', false);
  exception when others then insert into r(name,pass) values('관리자: 음수 한도 거부', true); end;
end $$;
insert into r(name,pass) select '관리자: 남의 파일 기록은 안 보임', (select count(*) from hub_files) = 0;

-- 로그인하지 않은 사용자
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: 파일 기록 표·함수 접근 불가', not has_table_privilege('hub_files', 'select')
  and not has_function_privilege('hub_file_usage()', 'execute') and not has_function_privilege('admin_set_file_quota(uuid,bigint)', 'execute');

-- 서버(서버 키): 한도 상태
reset role;
insert into r(name,pass) select '관리자가 바꾼 한도 1MB 반영 + 서버 한도 상태(used 1500)',
  (select (q->>'used')::bigint = 1500 and (q->>'quota')::bigint = 1048576 from (select hub_file_quota_state('11111111-1111-4111-8111-111111111111') q) x);
delete from students where id = '55555555-5555-4555-8555-555555555555';
insert into r(name,pass) select '학생 삭제 → 파일 기록은 남고 학생 연결만 끊김(파일 정리는 다음 단계)',
  (select student_id is null from hub_files where path like '%/e2eeeeee-%');
delete from auth.users where id = '22222222-2222-4222-8222-222222222222';
insert into r(name,pass) select '교사 삭제 → 그 교사 파일 기록도 삭제', not exists (select 1 from hub_files where teacher_id = '22222222-2222-4222-8222-222222222222');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
