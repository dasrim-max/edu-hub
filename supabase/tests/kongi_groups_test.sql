-- 할 일 콩이 2단계 그룹 DB 시험(kongi_groups·kongi_group_members·kongi_group_items, public.kongi_group, 넘겨주기, 정리).
-- 마이그레이션 …_kongi_groups.sql 적용 뒤 실행. 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select u::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', n || '@test.invalid', '{"provider":"kakao"}', '{}', now(), now()
from (values ('aaaaaaaa-0000-4000-8000-00000000000a','ga'), ('bbbbbbbb-0000-4000-8000-00000000000b','gb'),
             ('cccccccc-0000-4000-8000-00000000000c','gc'), ('dddddddd-0000-4000-8000-00000000000d','gd')) v(u, n);
update profiles set teacher_status = 'verified'
 where id in ('aaaaaaaa-0000-4000-8000-00000000000a','bbbbbbbb-0000-4000-8000-00000000000b','cccccccc-0000-4000-8000-00000000000c','dddddddd-0000-4000-8000-00000000000d');

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;
create temp table v (k text primary key, j jsonb) on commit drop;
grant all on v to authenticated;

-- 서버 함수가 하는 것처럼(서버 키) 부른다. A = 만든 사람, B·C = 들어옴, D = 바깥 사람
insert into v select 'create', kongi_group('aaaaaaaa-0000-4000-8000-00000000000a', 'create',
  jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001', 'join_hash', repeat('a', 64), 'name_cipher', 'v1.Nmhr', 'my_name_cipher', 'v1.QQ'));
insert into r(name,pass) select '만들기: group_id 를 돌려줌, 만든 사람 = owner',
  (select j->>'group_id' from v where k = 'create') = '99999999-0000-4000-8000-000000000001'
  and exists (select 1 from kongi_group_members where user_id = 'aaaaaaaa-0000-4000-8000-00000000000a' and role = 'owner')
  and (select owner from kongi_groups) = 'aaaaaaaa-0000-4000-8000-00000000000a';
insert into r(name,pass) select '미리 보기: 맞는 코드면 이름(잠근 글)을 보여 줌, 아직 안 들어감',
  (select x->>'name_cipher' = 'v1.Nmhr' and x->>'role' is null from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'peek', jsonb_build_object('join_hash', repeat('a', 64))) x) y)
  and not exists (select 1 from kongi_group_members where user_id = 'bbbbbbbb-0000-4000-8000-00000000000b');
insert into r(name,pass) select '틀린 코드: 찾지 못함(시도 기록 남음)',
  (select x->>'error' = 'group_not_found' from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'peek', jsonb_build_object('join_hash', repeat('f', 64))) x) y);
update r set pass = pass and (select count(*) from kongi_group_tries where user_id = 'bbbbbbbb-0000-4000-8000-00000000000b') = 1 where name like '틀린 코드:%';
insert into r(name,pass) select '들어가기: B·C 는 member',
  (select x->>'role' = 'member' from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'join', jsonb_build_object('join_hash', repeat('a', 64), 'my_name_cipher', 'v1.Qg')) x) y)
  and (select x->>'role' = 'member' from (select kongi_group('cccccccc-0000-4000-8000-00000000000c', 'join', jsonb_build_object('join_hash', repeat('a', 64), 'my_name_cipher', 'v1.Qw')) x) y);
insert into r(name,pass) select '다시 들어가기: 그대로(두 줄이 되지 않음)',
  (select x->>'role' = 'member' from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'join', jsonb_build_object('join_hash', repeat('a', 64), 'my_name_cipher', 'v1.Qg')) x) y)
  and (select count(*) from kongi_group_members) = 3;
insert into r(name,pass) select '관리자 지정: owner 만(C → admin)',
  (select x->>'ok' = 'true' from (select kongi_group('aaaaaaaa-0000-4000-8000-00000000000a', 'member_set', jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001', 'user_id', 'cccccccc-0000-4000-8000-00000000000c', 'role', 'admin')) x) y);
do $$ begin
  begin perform kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'member_set', '{"group_id":"99999999-0000-4000-8000-000000000001","user_id":"bbbbbbbb-0000-4000-8000-00000000000b","role":"admin"}');
        insert into r(name,pass) values('관리자 지정: member 는 못 함', false);
  exception when others then insert into r(name,pass) values('관리자 지정: member 는 못 함', sqlerrm = 'kg:owner_only'); end;
end $$;

-- 그룹 일정 올리기
insert into r(name,pass) select 'owner 올리기: 2개 반영',
  (select (x->>'applied')::int = 2 from (select kongi_group('aaaaaaaa-0000-4000-8000-00000000000a', 'push', jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001',
     'items', '[{"id":"g1","cipher":"v1.ZzE","edited_at":1000},{"id":"g2","cipher":"v1.ZzI","edited_at":1000}]'::jsonb)) x) y);
insert into r(name,pass) select 'admin 올리기: 예전 판은 stale, 새 판은 반영',
  (select (x->>'applied')::int = 1 and x->'stale' = '["g1"]'::jsonb from (select kongi_group('cccccccc-0000-4000-8000-00000000000c', 'push', jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001',
     'items', '[{"id":"g1","cipher":"v1.b2xk","edited_at":900},{"id":"g2","cipher":"v1.bmV3","edited_at":2000}]'::jsonb)) x) y);
update r set pass = pass and (select author from kongi_group_items where id = 'g2') = 'cccccccc-0000-4000-8000-00000000000c' where name like 'admin 올리기:%';
do $$ begin
  begin perform kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'push', '{"group_id":"99999999-0000-4000-8000-000000000001","items":[{"id":"g3","cipher":"v1.AA","edited_at":1}]}');
        insert into r(name,pass) values('member 는 올리기 못 함(보기만)', false);
  exception when others then insert into r(name,pass) values('member 는 올리기 못 함(보기만)', sqlerrm = 'kg:group_read_only'); end;
end $$;
do $$ begin
  begin perform kongi_group('dddddddd-0000-4000-8000-00000000000d', 'pull', '{"group_id":"99999999-0000-4000-8000-000000000001"}');
        insert into r(name,pass) values('바깥 사람은 받기 못 함', false);
  exception when others then insert into r(name,pass) values('바깥 사람은 받기 못 함', sqlerrm = 'kg:not_member'); end;
end $$;
do $$ begin
  begin perform kongi_group('aaaaaaaa-0000-4000-8000-00000000000a', 'push', '{"group_id":"99999999-0000-4000-8000-000000000001","items":[{"id":"g4","cipher":"평문","edited_at":1}]}');
        insert into r(name,pass) values('잠그지 않은 글 거부', false);
  exception when check_violation then insert into r(name,pass) values('잠그지 않은 글 거부', true); end;
end $$;
insert into r(name,pass) select 'member 받기: 2개, 시각 뒤로만',
  (select jsonb_array_length(x->'items') = 2 and not (x->>'more')::boolean from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'pull', '{"group_id":"99999999-0000-4000-8000-000000000001"}') x) y)
  and (select jsonb_array_length(x->'items') = 0 from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'pull', jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001', 'gt', now() + interval '1 minute')) x) y);
insert into r(name,pass) select '지움 표시: 글을 비움',
  (select (x->>'applied')::int = 1 from (select kongi_group('aaaaaaaa-0000-4000-8000-00000000000a', 'push', jsonb_build_object('group_id', '99999999-0000-4000-8000-000000000001',
     'items', '[{"id":"g1","cipher":"v1.eHg","deleted":true,"edited_at":3000}]'::jsonb)) x) y);
update r set pass = pass and (select deleted and cipher is null from kongi_group_items where id = 'g1') where name = '지움 표시: 글을 비움';
insert into r(name,pass) select '목록: B 는 그룹 1개, 구성원 3명, 내 역할 member',
  (select jsonb_array_length(x->'groups') = 1 and x->'groups'->0->>'role' = 'member' and (x->'groups'->0->>'members')::int = 3
     from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'list') x) y)
  and (select jsonb_array_length(x->'groups') = 0 from (select kongi_group('dddddddd-0000-4000-8000-00000000000d', 'list') x) y);

-- 표 직접 읽기(교사 화면 권한)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}', true);
insert into r(name,pass) select 'B: 내 그룹·구성원 3명·일정 2줄 보임',
  (select count(*) from kongi_groups) = 1 and (select count(*) from kongi_group_members) = 3 and (select count(*) from kongi_group_items) = 2;
do $$ begin
  begin perform join_hash from kongi_groups; insert into r(name,pass) values('B: 찾기 값 해시(join_hash)는 못 읽음', false);
  exception when insufficient_privilege then insert into r(name,pass) values('B: 찾기 값 해시(join_hash)는 못 읽음', true); end;
end $$;
do $$ begin
  begin insert into kongi_group_items (group_id, id, cipher, edited_at) values ('99999999-0000-4000-8000-000000000001','x','v1.AA',1);
        insert into r(name,pass) values('B: 일정 직접 넣기 거부(서버 함수만)', false);
  exception when insufficient_privilege then insert into r(name,pass) values('B: 일정 직접 넣기 거부(서버 함수만)', true); end;
end $$;
do $$ begin
  begin perform kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'list'); insert into r(name,pass) values('B: 그룹 함수 직접 부르기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('B: 그룹 함수 직접 부르기 거부', true); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-00000000000d","role":"authenticated"}', true);
insert into r(name,pass) select 'D(바깥 사람): 남의 그룹 안 보임',
  (select count(*) from kongi_groups) = 0 and (select count(*) from kongi_group_members) = 0 and (select count(*) from kongi_group_items) = 0;
reset role;
update profiles set teacher_status = 'unverified' where id = 'bbbbbbbb-0000-4000-8000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}', true);
insert into r(name,pass) select '인증이 풀린 B: 아무것도 안 보임', (select count(*) from kongi_group_items) = 0;
reset role;
update profiles set teacher_status = 'verified' where id = 'bbbbbbbb-0000-4000-8000-00000000000b';

-- 닫기·내보내기·나가기
insert into r(name,pass) select '새로 들어오기 막기: owner·admin 만',
  (select x->>'ok' = 'true' from (select kongi_group('cccccccc-0000-4000-8000-00000000000c', 'set', '{"group_id":"99999999-0000-4000-8000-000000000001","open":false}') x) y)
  and (select x->>'error' = 'group_not_found' from (select kongi_group('dddddddd-0000-4000-8000-00000000000d', 'join', jsonb_build_object('join_hash', repeat('a', 64), 'my_name_cipher', 'v1.RA')) x) y);
do $$ begin
  begin perform kongi_group('cccccccc-0000-4000-8000-00000000000c', 'kick', '{"group_id":"99999999-0000-4000-8000-000000000001","user_id":"aaaaaaaa-0000-4000-8000-00000000000a"}');
        insert into r(name,pass) values('owner 는 못 내보냄', false);
  exception when others then insert into r(name,pass) values('owner 는 못 내보냄', sqlerrm = 'kg:member_not_found'); end;
end $$;
insert into r(name,pass) select 'admin 이 member(B) 내보냄 → B 는 not_member',
  (select x->>'ok' = 'true' from (select kongi_group('cccccccc-0000-4000-8000-00000000000c', 'kick', '{"group_id":"99999999-0000-4000-8000-000000000001","user_id":"bbbbbbbb-0000-4000-8000-00000000000b"}') x) y);
do $$ begin
  begin perform kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'pull', '{"group_id":"99999999-0000-4000-8000-000000000001"}');
        update r set pass = false where name = 'admin 이 member(B) 내보냄 → B 는 not_member';
  exception when others then update r set pass = pass and sqlerrm = 'kg:not_member' where name = 'admin 이 member(B) 내보냄 → B 는 not_member'; end;
end $$;
insert into r(name,pass) select '닫힌 그룹: 내보낸 B 는 코드로 다시 못 들어옴',
  (select x->>'error' = 'group_not_found' from (select kongi_group('bbbbbbbb-0000-4000-8000-00000000000b', 'join', jsonb_build_object('join_hash', repeat('a', 64), 'my_name_cipher', 'v1.Qg')) x) y);

-- 틀린 시도 제한(10분에 20번)
insert into kongi_group_tries (user_id) select 'dddddddd-0000-4000-8000-00000000000d' from generate_series(1, 20);
do $$ begin
  begin perform kongi_group('dddddddd-0000-4000-8000-00000000000d', 'peek', jsonb_build_object('join_hash', repeat('a', 64)));
        insert into r(name,pass) values('틀린 시도 20번 넘으면 막힘', false);
  exception when others then insert into r(name,pass) values('틀린 시도 20번 넘으면 막힘', sqlerrm = 'kg:too_many_tries'); end;
end $$;

-- 수 제한: 교사 한 명 그룹 10개
do $$ declare i int; begin
  for i in 2..10 loop
    perform kongi_group('dddddddd-0000-4000-8000-00000000000d', 'create', jsonb_build_object('group_id', gen_random_uuid(), 'join_hash', lpad(to_hex(i), 64, '0'), 'name_cipher', 'v1.Rw', 'my_name_cipher', 'v1.RA'));
  end loop;
  perform kongi_group('dddddddd-0000-4000-8000-00000000000d', 'create', jsonb_build_object('group_id', gen_random_uuid(), 'join_hash', lpad('b1', 64, '0'), 'name_cipher', 'v1.Rw', 'my_name_cipher', 'v1.RA'));
  begin perform kongi_group('dddddddd-0000-4000-8000-00000000000d', 'create', jsonb_build_object('group_id', gen_random_uuid(), 'join_hash', lpad('b2', 64, '0'), 'name_cipher', 'v1.Rw', 'my_name_cipher', 'v1.RA'));
        insert into r(name,pass) values('그룹 10개 넘게 만들기 거부', false);
  exception when others then insert into r(name,pass) values('그룹 10개 넘게 만들기 거부', sqlerrm = 'kg:too_many_groups'); end;
end $$;

-- owner 탈퇴 → 가장 먼저 들어온 admin(C) 이 owner
delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-00000000000a';
insert into r(name,pass) select 'owner 탈퇴 → admin C 가 owner, 그룹·일정은 남음',
  (select role from kongi_group_members where user_id = 'cccccccc-0000-4000-8000-00000000000c' and group_id = '99999999-0000-4000-8000-000000000001') = 'owner'
  and (select owner from kongi_groups where id = '99999999-0000-4000-8000-000000000001') = 'cccccccc-0000-4000-8000-00000000000c'
  and (select count(*) from kongi_group_items where group_id = '99999999-0000-4000-8000-000000000001') = 2;
-- 마지막 사람이 나가면 그룹 지움
insert into r(name,pass) select '마지막 구성원이 나가면 그룹·일정 지움',
  (select x->>'ok' = 'true' from (select kongi_group('cccccccc-0000-4000-8000-00000000000c', 'leave', '{"group_id":"99999999-0000-4000-8000-000000000001"}') x) y);
update r set pass = pass and not exists (select 1 from kongi_groups where id = '99999999-0000-4000-8000-000000000001')
  and not exists (select 1 from kongi_group_items where group_id = '99999999-0000-4000-8000-000000000001') where name like '마지막 구성원%';

-- 그룹 지우기(owner 만) · 정리
insert into r(name,pass) select 'owner 가 그룹 지우기',
  (select x->>'ok' = 'true' from (select kongi_group('dddddddd-0000-4000-8000-00000000000d', 'delete', (select jsonb_build_object('group_id', id) from kongi_groups where join_hash = lpad('b1', 64, '0'))) x) y);
update r set pass = pass and not exists (select 1 from kongi_groups where join_hash = lpad('b1', 64, '0')) where name = 'owner 가 그룹 지우기';
insert into kongi_groups (id, join_hash, name_cipher) values ('99999999-0000-4000-8000-0000000000ee', repeat('e', 64), 'v1.RQ');   -- 구성원 없는 그룹
insert into r(name,pass) select '정리: 구성원 없는 그룹·하루 지난 시도 기록',
  (select (x->>'groups')::int = 1 and (x->>'tries')::int >= 20 from (select private.kongi_cleanup(now() + interval '2 days') x) y);
insert into r(name,pass) select '서버에 저장된 그룹 글은 잠근 글(v1.)만',
  not exists (select 1 from kongi_group_items where cipher is not null and cipher !~ '^v1\.')
  and not exists (select 1 from kongi_groups where name_cipher !~ '^v1\.');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
