-- 문제 꾸러미 시험(20261219170000_quiz_sets.sql 적용 뒤). 한 트랜잭션 안에서 실행하고 마지막에 롤백한다.
-- 교사 A·B 는 같은 학교, C 는 다른 학교. 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('11111111-1111-4111-8111-1111111111b1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qs1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
  ('11111111-1111-4111-8111-1111111111b2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qs2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
  ('11111111-1111-4111-8111-1111111111b3','00000000-0000-0000-0000-000000000000','authenticated','authenticated','qs3@test.invalid','{"provider":"kakao"}','{"name":"교사C"}',now(),now());
update profiles set teacher_status = 'verified' where id::text like '11111111-1111-4111-8111-1111111111b%';
update profiles set school_code = '7539001', school_name = '시험꾸러미초등학교', school_region = '경기도', school_set_at = now()
 where id in ('11111111-1111-4111-8111-1111111111b1', '11111111-1111-4111-8111-1111111111b2');
update profiles set school_code = '7539002', school_name = '다른꾸러미초등학교', school_region = '경기도', school_set_at = now()
 where id = '11111111-1111-4111-8111-1111111111b3';
create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
create temp table ids (k text primary key, id uuid) on commit drop;
grant all on r, ids to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

set local role authenticated;
-- 교사 A: 세트 만들기
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-1111111111b1","role":"authenticated"}', true);
insert into ids select 'a', public.quiz_set_save(null, ' 우리 국토 ', 'soc', 5::smallint,
  '[{"kind":"short","prompt":"가장 높은 산은?","answers":["백두산","백두"]},
    {"kind":"choice","prompt":"섬이 가장 많은 도는?","choices":["강원도","전라남도","경상북도"],"answers":["전라남도"]},
    {"kind":"ox","prompt":"독도는 동해에 있다","answers":["O"]}]'::jsonb);
insert into r(name,pass) select '저장: 이름 다듬고 문제 3개', (select title = '우리 국토' and item_count = 3 and visibility = 'private' and origin = 'own' from quiz_sets where id = (select id from ids where k='a'));
insert into r(name,pass) select '문제 순서·보기 그대로', (select string_agg(kind, ',' order by pos) = 'short,choice,ox' from quiz_items where set_id = (select id from ids where k='a'));
do $$ begin
  perform public.quiz_set_save(null, '틀림', 'etc', null, '[{"kind":"choice","prompt":"?","choices":["가","나"],"answers":["다"]}]'::jsonb);
  insert into r(name,pass) values ('보기에 없는 객관식 정답 거부', false);
exception when others then insert into r(name,pass) values ('보기에 없는 객관식 정답 거부', true); end $$;
do $$ begin
  perform public.quiz_set_save(null, '틀림', 'etc', null, '[{"kind":"ox","prompt":"?","answers":["세모"]}]'::jsonb);
  insert into r(name,pass) values ('OX 정답은 O/X 만', false);
exception when others then insert into r(name,pass) values ('OX 정답은 O/X 만', true); end $$;
do $$ begin
  perform public.quiz_set_save(null, '많음', 'etc', null, (select jsonb_agg(jsonb_build_object('kind','short','prompt','문제'||g,'answers',jsonb_build_array('답'))) from generate_series(1,101) g));
  insert into r(name,pass) values ('101문제 거부', false);
exception when others then insert into r(name,pass) values ('101문제 거부', true); end $$;
do $$ begin
  perform public.quiz_set_share((select id from ids where k='a'), 'public', false);
  insert into r(name,pass) values ('저작권 확인 없이 공개 거부', false);
exception when others then insert into r(name,pass) values ('저작권 확인 없이 공개 거부', true); end $$;
select public.quiz_set_share((select id from ids where k='a'), 'school', true);
-- 가져온 세트(다시 공개 못 함)
insert into ids select 'imp', public.quiz_set_save(null, '가져온 세트', 'eng', null, '[{"kind":"short","prompt":"apple","answers":["사과"]}]'::jsonb, 'imported', '○○ 사이트');
do $$ begin
  perform public.quiz_set_share((select id from ids where k='imp'), 'public', true);
  insert into r(name,pass) values ('가져온 세트는 공개 거부', false);
exception when others then insert into r(name,pass) values ('가져온 세트는 공개 거부', true); end $$;

-- 교사 B(같은 학교): 우리 학교 공개는 보이고 복사하면 가져온 문제
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-1111111111b2","role":"authenticated"}', true);
insert into r(name,pass) select '같은 학교 B: 우리 학교 목록에 보임(만든 사람 학교 이름)',
  (select count(*) = 1 and bool_and(author = '시험꾸러미초등학교 선생님') from public.quiz_sets_shared('school') where id = (select id from ids where k='a'));
insert into r(name,pass) select '같은 학교 B: 문제도 읽음', (select count(*) = 3 from quiz_items where set_id = (select id from ids where k='a'));
insert into r(name,pass) select 'B: 나만 세트(가져온 세트)는 안 보임', (select count(*) = 0 from quiz_sets where id = (select id from ids where k='imp'));
insert into ids select 'b', public.quiz_set_copy((select id from ids where k='a'));
insert into r(name,pass) select 'B 복사본: 가져온 문제 + 출처 표시 + 문제 3개',
  (select origin = 'imported' and source_note = '쌤허브 시험꾸러미초등학교 선생님' and item_count = 3 and teacher_id = auth.uid() from quiz_sets where id = (select id from ids where k='b'));
do $$ begin
  perform public.quiz_set_save((select id from ids where k='a'), '빼앗기', 'soc', null, '[]'::jsonb);
  insert into r(name,pass) values ('남의 세트 고치기 거부', false);
exception when others then insert into r(name,pass) values ('남의 세트 고치기 거부', true); end $$;
delete from quiz_sets where id = (select id from ids where k='a');
insert into r(name,pass) select '남의 세트 지우기 안 됨(0줄)', (select count(*) = 1 from quiz_sets where id = (select id from ids where k='a'));
select public.quiz_set_report((select id from ids where k='a'), '문제집 그대로예요');

-- 교사 C(다른 학교): 우리 학교 공개는 안 보임, 전체 공개가 되면 보임
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-1111111111b3","role":"authenticated"}', true);
insert into r(name,pass) select '다른 학교 C: 우리 학교 공개 안 보임',
  (select count(*) = 0 from quiz_sets where id = (select id from ids where k='a')) and (select count(*) = 0 from quiz_items where set_id = (select id from ids where k='a'));
do $$ begin
  perform public.quiz_set_copy((select id from ids where k='a'));
  insert into r(name,pass) values ('다른 학교 C: 복사 거부', false);
exception when others then insert into r(name,pass) values ('다른 학교 C: 복사 거부', true); end $$;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-1111111111b1","role":"authenticated"}', true);
select public.quiz_set_share((select id from ids where k='a'), 'public', true);
-- 가져온 문제를 더해 저장하면 세트가 가져온 문제가 되고 공개가 내려감
insert into ids select 'a2', public.quiz_set_save(null, '섞기', 'sci', null, '[{"kind":"short","prompt":"물의 끓는점","answers":["100"]}]'::jsonb);
select public.quiz_set_share((select id from ids where k='a2'), 'public', true);
select public.quiz_set_save((select id from ids where k='a2'), '섞기', 'sci', null, '[{"kind":"short","prompt":"물의 끓는점","answers":["100"]}]'::jsonb, 'imported', '다른 사이트');
insert into r(name,pass) select '가져온 문제를 더하면 가져온 세트 + 나만으로', (select origin = 'imported' and visibility = 'private' from quiz_sets where id = (select id from ids where k='a2'));
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-1111111111b3","role":"authenticated"}', true);
insert into r(name,pass) select '다른 학교 C: 전체 공개는 보임', (select count(*) = 1 from public.quiz_sets_shared('public') where id = (select id from ids where k='a'));
do $$ begin
  perform * from public.admin_quiz_reports();
  insert into r(name,pass) values ('관리자 아니면 알림 목록 거부', false);
exception when insufficient_privilege then insert into r(name,pass) values ('관리자 아니면 알림 목록 거부', true); end $$;

reset role;
update profiles set role = 'admin' where id = '11111111-1111-4111-8111-1111111111b3';
set local role authenticated;
insert into r(name,pass) select '관리자: 알림 1건 + 까닭', (select count(*) = 1 and bool_and(reports = 1 and reasons = array['문제집 그대로예요']) from public.admin_quiz_reports() where set_id = (select id from ids where k='a'));
select public.admin_quiz_set_unshare((select id from ids where k='a'));
reset role;
insert into r(name,pass) select '공개 내리기: 나만 + 알림 지움', (select visibility = 'private' and public_checked_at is null from quiz_sets where id = (select id from ids where k='a'))
  and (select count(*) = 0 from quiz_set_reports where set_id = (select id from ids where k='a'));
insert into r(name,pass) select '복사본은 원본이 내려가도 그대로', (select item_count = 3 from quiz_sets where id = (select id from ids where k='b'));
set local role anon;
do $$ begin
  perform 1 from public.quiz_sets limit 1;
  insert into r(name,pass) values ('로그인 안 한 사람 읽기 거부', false);
exception when insufficient_privilege then insert into r(name,pass) values ('로그인 안 한 사람 읽기 거부', true); end $$;
reset role;
select string_agg(format('%s %s', case when pass then 'PASS' else 'FAIL' end, name), E'\n' order by n) as result, count(*) filter (where pass is not true) as fails from r;
rollback;
