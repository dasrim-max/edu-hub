-- 앱 요청 게시판 시험(새 앱 제안·기존 앱 고치기·오류 신고). 마이그레이션 *_app_requests.sql 적용 뒤 실행(적용 전 시험은 그 SQL 을 begin 다음에 붙여 넣는다).
-- 한 트랜잭션 안에서 실행하고 마지막에 오류를 내어 되돌린다 → 가짜 데이터는 남지 않음. 결과는 오류 문구 TEST_RESULT 에.
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사1"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사2"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"관리자"}',now(),now()),
       ('55555555-5555-4555-8555-555555555555','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t5@test.invalid','{"provider":"kakao"}','{"name":"미인증"}',now(),now());
update public.profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333');
update public.profiles set role='admin' where id='33333333-3333-4333-8333-333333333333';
insert into public.apps (slug, name, url, is_active) values ('rq-test', '시험 앱', '/rq-test/', true), ('rq-off', '꺼진 앱', '/rq-off/', false);
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
create temp table v (k text primary key, id uuid) on commit drop;
grant all on r, v to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

set local role authenticated;
-- 교사1: 요청 쓰기
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into v values ('a', public.app_request_create('new', '  모둠 발표 타이머 ', 'lesson', array['모둠마다 시간 재기', '  ', '끝나기 전 알림'], 'rq-test', 'pc'));
insert into r(name,pass) select '쓰기: 이름 앞뒤 공백·빈 줄 정리, 내 추천 1개', exists (select 1 from public.app_requests_list() where id=(select id from v where k='a') and title='모둠 발표 타이머' and features=array['모둠마다 시간 재기','끝나기 전 알림'] and votes=1 and voted and mine and kind='new' and app_slug is null and device is null);
do $$ begin
  begin perform public.app_request_create('new', 'x', 'etc', array['a'], null, null); insert into r(name,pass) values('쓰기: 없는 분류는 거절', false);
  exception when others then insert into r(name,pass) values('쓰기: 없는 분류는 거절', true); end;
  begin perform public.app_request_create('new', 'x', 'game', array['1','2','3','4','5','6'], null, null); insert into r(name,pass) values('쓰기: 기능 6개는 거절', false);
  exception when others then insert into r(name,pass) values('쓰기: 기능 6개는 거절', true); end;
  begin perform public.app_request_vote((select id from v where k='a'), false); insert into r(name,pass) values('추천: 내 요청은 추천을 바꿀 수 없음', false);
  exception when others then insert into r(name,pass) values('추천: 내 요청은 추천을 바꿀 수 없음', true); end;
end $$;
-- 교사1: 기존 앱 고치기·오류 신고
insert into v values ('i', public.app_request_create('improve', '모둠별 보드', 'game', array['모둠마다 칸'], 'rq-test', 'pc'));
insert into r(name,pass) select '고치기: 앱·내 추천 1개, 분류·기기는 비움', exists (select 1 from public.app_requests_list() where id=(select id from v where k='i') and kind='improve' and app_slug='rq-test' and category is null and device is null and votes=1 and mine);
insert into v values ('g', public.app_request_create('bug', '시작 단추가 안 눌려요', null, array['첫 화면에서', '반응 없음'], 'rq-test', 'tablet'));
insert into r(name,pass) select '오류: 추천 0개, 자세히 한 칸으로, 기기', exists (select 1 from public.app_requests_list() where id=(select id from v where k='g') and kind='bug' and votes=0 and not voted and mine and device='tablet' and features=array['첫 화면에서 반응 없음']);
do $$ begin
  begin perform public.app_request_create('improve', 'x', null, array['a'], null, null); insert into r(name,pass) values('고치기: 앱 없으면 거절', false);
  exception when others then insert into r(name,pass) values('고치기: 앱 없으면 거절', true); end;
  begin perform public.app_request_create('improve', 'x', null, array['a'], 'rq-off', null); insert into r(name,pass) values('고치기: 꺼진 앱은 거절', false);
  exception when others then insert into r(name,pass) values('고치기: 꺼진 앱은 거절', true); end;
  begin perform public.app_request_create('bug', 'x', null, array['a'], 'rq-test', null); insert into r(name,pass) values('오류: 기기 없으면 거절', false);
  exception when others then insert into r(name,pass) values('오류: 기기 없으면 거절', true); end;
  begin perform public.app_request_create('etc', 'x', 'game', array['a'], null, null); insert into r(name,pass) values('없는 종류는 거절', false);
  exception when others then insert into r(name,pass) values('없는 종류는 거절', true); end;
  begin perform public.app_request_vote((select id from v where k='g'), true); insert into r(name,pass) values('오류: 내 신고도 추천 못 함', false);
  exception when others then insert into r(name,pass) values('오류: 내 신고도 추천 못 함', true); end;
end $$;
insert into r(name,pass) select '표를 직접 읽을 수 없음', not has_table_privilege('authenticated', 'public.app_requests', 'select') and not has_table_privilege('authenticated', 'public.app_request_votes', 'select');

-- 교사2: 추천·취소, 남의 요청 지우기 못 함
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '오류: 남의 신고는 안 보임', not exists (select 1 from public.app_requests_list() where id=(select id from v where k='g'));
insert into r(name,pass) select '고치기: 남이 추천 → 2개', public.app_request_vote((select id from v where k='i'), true) = 2;
do $$ begin
  begin perform public.app_request_vote((select id from v where k='g'), true); insert into r(name,pass) values('오류: 남의 신고 추천 못 함', false);
  exception when others then insert into r(name,pass) values('오류: 남의 신고 추천 못 함', true); end;
end $$;
insert into r(name,pass) select '추천: 2개가 됨', public.app_request_vote((select id from v where k='a'), true) = 2;
insert into r(name,pass) select '추천: 두 번 눌러도 2개', public.app_request_vote((select id from v where k='a'), true) = 2;
insert into r(name,pass) select '남이 보면 mine=false·voted=true', exists (select 1 from public.app_requests_list() where id=(select id from v where k='a') and not mine and voted);
insert into r(name,pass) select '추천 취소: 1개', public.app_request_vote((select id from v where k='a'), false) = 1;
do $$ begin
  begin perform public.app_request_delete((select id from v where k='a')); insert into r(name,pass) values('지우기: 남의 요청은 못 지움', false);
  exception when others then insert into r(name,pass) values('지우기: 남의 요청은 못 지움', true); end;
  begin perform public.admin_set_app_request_status((select id from v where k='a'), 'dev'); insert into r(name,pass) values('상태: 관리자 아니면 못 바꿈', false);
  exception when others then insert into r(name,pass) values('상태: 관리자 아니면 못 바꿈', true); end;
end $$;
insert into r(name,pass) select '요청한 교사 id 는 돌려주지 않음', not exists (select 1 from information_schema.routines r2 join information_schema.parameters p on p.specific_name=r2.specific_name where r2.routine_name='app_requests_list' and p.parameter_mode='OUT' and p.parameter_name='teacher_id');

-- 관리자: 오류 신고를 보고 상태를 바꿈(오류는 check, 새 앱·고치기는 dev)
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
insert into r(name,pass) select '오류: 관리자에게는 보임', exists (select 1 from public.app_requests_list() where id=(select id from v where k='g') and not mine);
select public.admin_set_app_request_status((select id from v where k='g'), 'check');
do $$ begin
  begin perform public.admin_set_app_request_status((select id from v where k='g'), 'dev'); insert into r(name,pass) values('상태: 오류에 개발 중은 거절', false);
  exception when others then insert into r(name,pass) values('상태: 오류에 개발 중은 거절', true); end;
  begin perform public.admin_set_app_request_status((select id from v where k='i'), 'check'); insert into r(name,pass) values('상태: 고치기에 확인 중은 거절', false);
  exception when others then insert into r(name,pass) values('상태: 고치기에 확인 중은 거절', true); end;
end $$;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '오류: 쓴 교사는 확인 중으로 봄', exists (select 1 from public.app_requests_list() where id=(select id from v where k='g') and status='check');
-- 고치기는 추천 30개가 되면 내 요청도 못 지움(가짜 교사 28명이 추천 → 2+28 = 30)
reset role;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'x' || g || '@test.invalid', '{"provider":"kakao"}', '{"name":"x"}', now(), now() from generate_series(1, 28) g;
insert into public.app_request_votes (request_id, teacher_id) select (select id from v where k='i'), id from auth.users where email like 'x%@test.invalid';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
do $$ begin
  begin perform public.app_request_delete((select id from v where k='i')); insert into r(name,pass) values('지우기: 추천 30개 된 고치기는 못 지움', false);
  exception when others then insert into r(name,pass) values('지우기: 추천 30개 된 고치기는 못 지움', true); end;
end $$;

-- 관리자: 숨김 → 교사에게 안 보임, 관리자에게 보임
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select public.admin_set_app_request_status((select id from v where k='a'), 'hidden');
insert into r(name,pass) select '숨김: 관리자에게는 보임', exists (select 1 from public.app_requests_list() where id=(select id from v where k='a') and status='hidden');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '숨김: 교사에게는 안 보임', not exists (select 1 from public.app_requests_list() where id=(select id from v where k='a'));

-- 교사1: 개발 중이 된 내 요청은 못 지움, 추천 모으는 중인 내 요청은 지움
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select public.admin_set_app_request_status((select id from v where k='a'), 'dev');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
do $$ begin
  begin perform public.app_request_delete((select id from v where k='a')); insert into r(name,pass) values('지우기: 개발 중인 내 요청은 못 지움', false);
  exception when others then insert into r(name,pass) values('지우기: 개발 중인 내 요청은 못 지움', true); end;
end $$;
insert into v values ('b', public.app_request_create('new', '칭찬 스티커판', 'class', array['스티커 붙이기'], null, null));
select public.app_request_delete((select id from v where k='b'));
insert into r(name,pass) select '지우기: 내 요청(추천 모으는 중)은 지움', not exists (select 1 from public.app_requests_list() where id=(select id from v where k='b'));

-- 미인증 교사: 빈 목록, 쓰기 거절
select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
insert into r(name,pass) select '미인증: 빈 목록', not exists (select 1 from public.app_requests_list());
do $$ begin
  begin perform public.app_request_create('new', 'x', 'game', array['a'], null, null); insert into r(name,pass) values('미인증: 쓰기 거절', false);
  exception when others then insert into r(name,pass) values('미인증: 쓰기 거절', true); end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform public.app_requests_list(); insert into r(name,pass) values('anon: 부를 수 없음', false);
  exception when others then insert into r(name,pass) values('anon: 부를 수 없음', true); end;
end $$;
reset role;
-- 탈퇴: 교사 계정을 지우면 그 교사의 요청·추천도 지워짐
delete from auth.users where id='11111111-1111-4111-8111-111111111111';
insert into r(name,pass) select '탈퇴: 요청·추천 함께 지움', not exists (select 1 from public.app_requests where id=(select id from v where k='a')) and not exists (select 1 from public.app_request_votes where request_id=(select id from v where k='a'));
do $$ declare res text; begin
  select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), ' | ' order by n) into res from r;
  raise exception 'TEST_RESULT %', res;
end $$;
