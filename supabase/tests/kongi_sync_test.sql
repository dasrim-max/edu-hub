-- 할 일 콩이 동기화 DB 시험(kongi_devices·kongi_items·kongi_inbox·kongi_link, kongi_push, kongi_cleanup). 마이그레이션 20261212112502 적용 뒤 실행.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','k1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','k2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','k3@test.invalid','{"provider":"kakao"}','{"name":"인증 전"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');

-- 서버 함수가 하는 것처럼(서버 키) 넣는다
insert into kongi_devices (id, owner, name, kind, token_hash) values
  ('d1111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','학교 PC','pc', repeat('a', 64)),
  ('d2222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','내 폰','phone', repeat('b', 64)),
  ('d3333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222222','교무실 PC','pc', repeat('c', 64));
insert into kongi_inbox (owner, cipher) values ('11111111-1111-4111-8111-111111111111','v1.AAAA'), ('22222222-2222-4222-8222-222222222222','v1.BBBB');
insert into kongi_link (code_hash, secret_hash, name) values (repeat('1', 64), repeat('2', 64), '집 PC');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 올리기(나중에 고친 것만)
insert into r(name,pass) select '올리기: 새 할 일 2개 반영',
  (select (x->>'applied')::int = 2 and x->'stale' = '[]'::jsonb from (select kongi_push('11111111-1111-4111-8111-111111111111',
     '[{"id":"t1","cipher":"v1.Zm9v","edited_at":1000},{"id":"t2","cipher":"v1.YmFy","edited_at":1000}]') x) y);
insert into r(name,pass) select '올리기: 예전 판(고친 시각이 더 이름)은 반영 안 됨 → stale',
  (select (x->>'applied')::int = 1 and x->'stale' = '["t1"]'::jsonb from (select kongi_push('11111111-1111-4111-8111-111111111111',
     '[{"id":"t1","cipher":"v1.b2xk","edited_at":900},{"id":"t2","cipher":"v1.bmV3","edited_at":2000}]') x) y);
insert into r(name,pass) select '올리기: 서버 글은 그대로 / 새 글로 바뀜',
  (select cipher from kongi_items where id = 't1') = 'v1.Zm9v' and (select cipher from kongi_items where id = 't2') = 'v1.bmV3';
insert into r(name,pass) select '지움 표시: 글을 비우고 deleted',
  (select (x->>'applied')::int = 1 from (select kongi_push('11111111-1111-4111-8111-111111111111', '[{"id":"t2","cipher":"v1.eHg","deleted":true,"edited_at":3000}]') x) y);
update r set pass = pass and (select deleted and cipher is null from kongi_items where id = 't2') where name = '지움 표시: 글을 비우고 deleted';
do $$ begin
  begin perform kongi_push('11111111-1111-4111-8111-111111111111', '[{"id":"bad id!","cipher":"v1.AA","edited_at":1}]');
        insert into r(name,pass) values('잘못된 id 거부', false);
  exception when check_violation then insert into r(name,pass) values('잘못된 id 거부', true); end;
end $$;
do $$ begin
  begin perform kongi_push('11111111-1111-4111-8111-111111111111', '[{"id":"t9","cipher":"평문 글","edited_at":1}]');
        insert into r(name,pass) values('잠그지 않은 글(v1. 형식 아님) 거부', false);
  exception when check_violation then insert into r(name,pass) values('잠그지 않은 글(v1. 형식 아님) 거부', true); end;
end $$;
insert into kongi_items (owner, id, cipher, edited_at) values ('22222222-2222-4222-8222-222222222222','b1','v1.QkI',1);

-- 교사A(인증)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 내 기기 2개만 보임', (select count(*) from kongi_devices) = 2;
do $$ begin
  begin perform token_hash from kongi_devices; insert into r(name,pass) values('교사A: 출입증 해시는 못 읽음', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 출입증 해시는 못 읽음', true); end;
end $$;
insert into r(name,pass) select '교사A: 내 할 일 2줄만(교사B 것 안 보임)', (select count(*) from kongi_items) = 2 and not exists (select 1 from kongi_items where id = 'b1');
insert into r(name,pass) select '교사A: 내 폰 메모함 1개만', (select count(*) from kongi_inbox) = 1;
insert into r(name,pass) select '교사A: 연결 번호 표는 못 봄', not has_table_privilege('kongi_link', 'select');
do $$ begin
  begin insert into kongi_items (owner, id, cipher, edited_at) values ('11111111-1111-4111-8111-111111111111','x','v1.AA',1);
        insert into r(name,pass) values('교사A: 할 일 직접 넣기 거부(서버 함수만)', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 할 일 직접 넣기 거부(서버 함수만)', true); end;
end $$;
do $$ begin
  begin update kongi_devices set revoked_at = null; insert into r(name,pass) values('교사A: 기기 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 기기 고치기 거부', true); end;
end $$;
do $$ begin
  begin perform kongi_push('11111111-1111-4111-8111-111111111111', '[]'); insert into r(name,pass) values('교사A: 올리기 함수 직접 부르기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사A: 올리기 함수 직접 부르기 거부', true); end;
end $$;
delete from kongi_devices where id = 'd3333333-3333-4333-8333-333333333333';   -- 교사B 기기: 안 지워져야 함
delete from kongi_devices where id = 'd2222222-2222-4222-8222-222222222222';   -- 내 폰 [끊기]
insert into r(name,pass) select '교사A: 내 폰 끊기(지우기)', (select count(*) from kongi_devices) = 1;
delete from kongi_inbox;
insert into r(name,pass) select '교사A: 폰 메모함 비우기', (select count(*) from kongi_inbox) = 0;

-- 인증 전 교사
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
insert into r(name,pass) select '인증 전: 아무것도 안 보임',
  (select count(*) from kongi_items) = 0 and (select count(*) from kongi_inbox) = 0 and (select count(*) from kongi_devices) = 0;

-- 로그인하지 않은 사용자
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into r(name,pass) select 'anon: 표·함수 접근 불가',
  not has_table_privilege('kongi_items', 'select') and not has_table_privilege('kongi_inbox', 'select')
  and not has_table_privilege('kongi_devices', 'select') and not has_function_privilege('kongi_push(uuid,jsonb)', 'execute');

-- 서버 키로 확인
reset role;
insert into r(name,pass) select '교사B 기기는 그대로', exists (select 1 from kongi_devices where id = 'd3333333-3333-4333-8333-333333333333');
insert into r(name,pass) select '교사B 폰 메모함은 그대로', (select count(*) from kongi_inbox where owner = '22222222-2222-4222-8222-222222222222') = 1;
insert into r(name,pass) select '서버에 저장된 글은 잠근 글(v1.)만', not exists (select 1 from kongi_items where cipher is not null and cipher !~ '^v1\.');

-- 정리: 31일 뒤 → 지움 표시·폰 메모함 정리, 기기는 남음 / 1년 1일 뒤 → 기기 정리
insert into r(name,pass) select '31일 뒤 정리: 폰 메모함 1·지움 표시 1·끝난 연결 번호 1',
  (select (x->>'inbox')::int = 1 and (x->>'items')::int = 1 and (x->>'devices')::int = 0 and (x->>'links')::int = 1
     from (select private.kongi_cleanup(now() + interval '31 days') x) y);
insert into r(name,pass) select '지움 표시가 아닌 할 일은 남음', exists (select 1 from kongi_items where id = 't1');
insert into r(name,pass) select '1년 넘게 안 쓴 기기 정리', (select (x->>'devices')::int = 2 from (select private.kongi_cleanup(now() + interval '366 days') x) y);

-- 앱 등록
insert into r(name,pass) select '앱 등록: 콩이 메모(업무, 앱 바구니·내가 만든 활동 아님)',
  exists (select 1 from apps where slug = 'kongi-memo' and name = '콩이 메모' and category = 'work' and not app_entry and not show_activities);

-- 탈퇴
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
insert into r(name,pass) select '교사A 탈퇴 → 할 일·기기 모두 삭제',
  not exists (select 1 from kongi_items where owner = '11111111-1111-4111-8111-111111111111')
  and not exists (select 1 from kongi_devices where owner = '11111111-1111-4111-8111-111111111111');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
