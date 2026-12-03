-- 교사 인증 메일 종류 설정 시험: 관리자만 저장, 로그인한 사용자는 읽기만, 직접 표 접근 불가, official 항상 포함, 모르는 종류 거부.
-- 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음. 실행: SQL Editor 또는 MCP execute_sql
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333');
update profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
delete from portal_settings where key = 'teacher_mail_kinds';

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- 교사: 읽기만
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '저장값이 없으면 null', public.teacher_mail_kinds() is null;
do $$ begin
  begin perform public.admin_set_teacher_mail_kinds('google'); insert into r(name,pass) values('교사: 저장 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사: 저장 거부', true); end;
end $$;
do $$ begin
  begin perform 1 from public.portal_settings; insert into r(name,pass) values('교사: 설정 표 직접 읽기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사: 설정 표 직접 읽기 거부', true); end;
end $$;
do $$ begin
  begin insert into public.portal_settings(key, value) values ('teacher_mail_kinds', 'official,google,general'); insert into r(name,pass) values('교사: 설정 표 직접 쓰기 거부', false);
  exception when insufficient_privilege then insert into r(name,pass) values('교사: 설정 표 직접 쓰기 거부', true); end;
end $$;

-- 관리자: 저장
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
insert into r(name,pass) select '관리자: google 만 고르면 official,google', public.admin_set_teacher_mail_kinds('google') = 'official,google';
insert into r(name,pass) select '관리자: 저장 직후 읽은 값이 같음', public.teacher_mail_kinds() = 'official,google';
insert into r(name,pass) select '관리자: 순서·중복·공백·대문자 정리', public.admin_set_teacher_mail_kinds(' General , GOOGLE,google,official ') = 'official,google,general';
insert into r(name,pass) select '관리자: 빈 값이면 official 만', public.admin_set_teacher_mail_kinds('') = 'official';
insert into r(name,pass) select '관리자: official 을 빼도 항상 포함', public.admin_set_teacher_mail_kinds('general') = 'official,general';
do $$ begin
  begin perform public.admin_set_teacher_mail_kinds('google,naver'); insert into r(name,pass) values('관리자: 모르는 종류 거부', false);
  exception when others then insert into r(name,pass) values('관리자: 모르는 종류 거부', sqlerrm = 'bad_kind'); end;
end $$;
insert into r(name,pass) select '모르는 종류가 거부되어도 이전 값 유지', public.teacher_mail_kinds() = 'official,general';

-- 교사: 바뀐 값을 읽음
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사: 바뀐 값 읽기', public.teacher_mail_kinds() = 'official,general';

-- anon: 함수 실행 불가
reset role;
insert into r(name,pass) select 'anon: 읽기·저장 함수 실행 불가', not has_function_privilege('anon','public.teacher_mail_kinds()','execute') and not has_function_privilege('anon','public.admin_set_teacher_mail_kinds(text)','execute');

select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where not pass) as fails from r;
rollback;
