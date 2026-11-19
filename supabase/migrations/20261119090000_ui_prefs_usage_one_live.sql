-- 쌤허브 새 디자인(UI 묶음) 적용에 필요한 DB 변경
--  1) 교사 개인 설정: 화면 색상(a~f, 기본 c), 홈 앱 목록 방식(quick 기본 / tiles / shelf)
--  2) 앱 등록: 스타일 번호(Q1~Q5, B1~B6, G1~G9), 아이콘 색은 번호 1~10 도 받는다(예전 #rrggbb 도 허용)
--  3) 앱 사용 기록: 교사 홈의 "이번 주 사용 횟수". 기록·조회는 함수로만, 본인 것만
--  4) 동시에 하나만 진행: 수업을 시작·전환하면 같은 교사의 다른 진행 중 수업은 끝난다 + DB 제약

-- 1) 교사 개인 설정 (본인만 수정: profiles_update_own 정책 + 컬럼 권한)
alter table public.profiles
  add column if not exists palette text not null default 'c' check (palette in ('a','b','c','d','e','f')),
  add column if not exists home_layout text not null default 'quick' check (home_layout in ('quick','tiles','shelf'));
grant update (palette, home_layout) on public.profiles to authenticated;

-- 2) 앱 등록: 스타일 번호와 아이콘 색 번호
alter table public.apps add column if not exists style_code text;
alter table public.apps add constraint apps_style_code_check
  check (style_code is null or style_code ~ '^(Q[1-5]|B[1-6]|G[1-9])$');
alter table public.apps drop constraint if exists apps_color_check;
alter table public.apps add constraint apps_color_check
  check (color is null or color ~ '^#[0-9a-fA-F]{6}$' or color ~ '^([1-9]|10)$');
-- 이 저장소의 앱은 디자인의 아이콘 색 번호로 바꿔 둔다(다른 앱은 관리자 화면에서 고른다. 비우면 이름으로 자동 배정)
update public.apps set color = case slug when 'poll' then '2' when 'padlet' then '1' when 'flow' then '4' end
 where slug in ('poll', 'padlet', 'flow');

-- 3) 앱 사용 기록
create table public.app_launches (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  launched_at timestamptz not null default now()
);
create index app_launches_teacher_idx on public.app_launches (teacher_id, launched_at desc);
alter table public.app_launches enable row level security;   -- 정책 없음: 아래 함수로만 다룬다
revoke all on public.app_launches from anon, authenticated;

-- 교사가 앱을 열 때 한 줄 남긴다. 1분에 30번을 넘으면 더 남기지 않고, 60일 지난 내 기록은 지운다
create or replace function public.record_app_launch(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  if not exists (select 1 from public.apps where slug = p_slug) then
    raise exception 'bad_app' using errcode = '22023';
  end if;
  if (select count(*) from public.app_launches
       where teacher_id = auth.uid() and launched_at > now() - interval '1 minute') >= 30 then
    return;
  end if;
  insert into public.app_launches (teacher_id, app_slug) values (auth.uid(), p_slug);
  delete from public.app_launches where teacher_id = auth.uid() and launched_at < now() - interval '60 days';
end $$;
revoke all on function public.record_app_launch(text) from public, anon;
grant execute on function public.record_app_launch(text) to authenticated;

-- 이번 주(한국 시간 월요일 0시부터) 앱별 사용 횟수, 본인 것만
create or replace function public.my_app_uses_this_week() returns table (app_slug text, uses bigint)
language sql stable security definer set search_path = '' as $$
  select l.app_slug, count(*)
    from public.app_launches l
   where l.teacher_id = (select auth.uid())
     and (select private.is_verified_teacher())
     and l.launched_at >= (date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
   group by l.app_slug
$$;
revoke all on function public.my_app_uses_this_week() from public, anon;
grant execute on function public.my_app_uses_this_week() to authenticated;

-- 4) 동시에 하나만 진행
-- 이미 둘 이상 진행 중인 교사가 있으면 가장 최근 것만 남긴다(전환 횟수를 올려 학생 화면도 다시 그려지게)
update public.lesson_flows f set is_live = false, switch_no = switch_no + 1
 where f.is_live and exists (
   select 1 from public.lesson_flows g
    where g.teacher_id = f.teacher_id and g.is_live and (g.updated_at, g.id) > (f.updated_at, f.id));
create unique index lesson_flows_one_live on public.lesson_flows (teacher_id) where is_live;

create or replace function public.lesson_flow_set_live(p_flow_id uuid, p_live boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v_no int;
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  if not exists (select 1 from public.lesson_flows where id = p_flow_id and teacher_id = auth.uid()) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if p_live then   -- 다른 진행 중 수업은 먼저 끝낸다
    update public.lesson_flows set is_live = false, switch_no = switch_no + 1, updated_at = now()
     where teacher_id = auth.uid() and is_live and id <> p_flow_id;
  end if;
  update public.lesson_flows
     set is_live = p_live, switch_no = switch_no + 1, updated_at = now()
   where id = p_flow_id and teacher_id = auth.uid()
   returning switch_no into v_no;
  return v_no;
end $$;

create or replace function public.lesson_flow_switch(p_flow_id uuid, p_position int) returns int
language plpgsql security definer set search_path = '' as $$
declare v_no int;
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  if not exists (select 1 from public.lesson_flow_steps s
                 where s.flow_id = p_flow_id and s.position = p_position and s.teacher_id = auth.uid()) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  update public.lesson_flows set is_live = false, switch_no = switch_no + 1, updated_at = now()
   where teacher_id = auth.uid() and is_live and id <> p_flow_id;
  update public.lesson_flows
     set current_step = p_position, switch_no = switch_no + 1, is_live = true, updated_at = now()
   where id = p_flow_id and teacher_id = auth.uid()
   returning switch_no into v_no;
  if v_no is null then raise exception 'not_found' using errcode = '42501'; end if;
  return v_no;
end $$;
