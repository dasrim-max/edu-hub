-- 교사 소속 학교 시험: 화면에서 학교 칸 직접 고치기 불가, 본인 학교는 읽기 가능, 남의 학교는 못 봄, 별명 표는 화면 권한 없음, 형식 검사.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now());

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 서버 함수(관리자 권한)가 저장한 것처럼
update profiles set school_code = '7531001', school_name = '시험초등학교', school_region = '경기도', school_set_at = now()
  where id = '11111111-1111-4111-8111-111111111111';
insert into school_aliases (school_code, alias, set_by) values ('7531001', '반짝별 학교', '11111111-1111-4111-8111-111111111111');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 내 학교 읽기', (select school_code = '7531001' and school_name = '시험초등학교' from profiles where id = auth.uid());
do $$ begin
  begin update profiles set school_code = '9999999', school_name = '남의학교' where id = auth.uid(); insert into r(name,pass) values('화면에서 학교 칸 직접 고치기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('화면에서 학교 칸 직접 고치기 거부', true); end;
end $$;
do $$ begin
  begin perform 1 from school_aliases; insert into r(name,pass) values('별명 표 직접 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('별명 표 직접 읽기 거부', true); end;
end $$;
update profiles set display_name = '김선생' where id = auth.uid();   -- 다른 칸은 그대로 고칠 수 있음
update profiles set homeroom_nickname = '햇살반' where id = auth.uid();   -- 우리 반 별명은 직접 고침
update profiles set homeroom_nick_only = true where id = auth.uid();
insert into r(name,pass) select '우리 반 별명·별명만 보이기 직접 저장', (select homeroom_nickname = '햇살반' and homeroom_nick_only from profiles where id = auth.uid());
do $$ begin
  begin update profiles set homeroom_nickname = '<b>반' where id = auth.uid(); insert into r(name,pass) values('반 별명 기호 거부', false);
  exception when check_violation then insert into r(name,pass) values('반 별명 기호 거부', true); end;
end $$;
do $$ begin
  begin update profiles set homeroom_nickname = '가나다라마바사아자차카' where id = auth.uid(); insert into r(name,pass) values('반 별명 11글자 거부', false);
  exception when check_violation then insert into r(name,pass) values('반 별명 11글자 거부', true); end;
end $$;
insert into r(name,pass) select '표시 이름 고치기는 그대로 됨', (select display_name = '김선생' from profiles where id = auth.uid());

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: 교사A 학교 못 봄', not exists (select 1 from profiles where id = '11111111-1111-4111-8111-111111111111');
insert into r(name,pass) select '교사B: 처음엔 학교 미등록', (select school_code is null from profiles where id = auth.uid());

reset role;
do $$ begin
  begin update profiles set school_code = 'abc' , school_name = 'x' where id = '22222222-2222-4222-8222-222222222222'; insert into r(name,pass) values('학교 코드 형식 검사', false);
  exception when check_violation then insert into r(name,pass) values('학교 코드 형식 검사', true); end;
end $$;
do $$ begin
  begin update profiles set school_code = '7531002', school_name = null where id = '22222222-2222-4222-8222-222222222222'; insert into r(name,pass) values('코드만 있고 이름 없음 거부', false);
  exception when check_violation then insert into r(name,pass) values('코드만 있고 이름 없음 거부', true); end;
end $$;
do $$ begin
  begin insert into school_aliases (school_code, alias) values ('7531002', '반짝별 학교'); insert into r(name,pass) values('같은 별명 두 학교 거부', false);
  exception when unique_violation then insert into r(name,pass) values('같은 별명 두 학교 거부', true); end;
end $$;
insert into r(name,pass) select 'anon: 별명 표 권한 없음', not has_table_privilege('anon', 'public.school_aliases', 'select');
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';   -- 탈퇴
insert into r(name,pass) select '정한 교사 탈퇴: 별명은 남고 set_by 만 비움', (select set_by is null from school_aliases where school_code = '7531001');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
