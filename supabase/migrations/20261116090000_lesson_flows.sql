-- 7단계: 수업 흐름. 교사가 수업에 쓸 활동(앱 + 콘텐츠)을 순서대로 묶어 두고, 수업 중에 하나씩 전환한다.
--  * 학생 입장은 기존 share_links 를 그대로 쓴다: app_slug = 'flow', content_id = lesson_flows.id (QR 한 번)
--  * 학생은 DB를 직접 읽지 못한다. 지금 단계는 서버 함수(student-session 의 flow_state)가 알려 준다
--  * 전환은 DB 함수(lesson_flow_switch)만 한다. 전환할 때마다 switch_no 가 1씩 늘어 학생 화면이 새로 시작된다

create table public.lesson_flows (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  current_step int not null default 0,      -- 지금 학생에게 보이는 단계(lesson_flow_steps.position)
  switch_no int not null default 0,         -- 전환 횟수. 같은 단계를 다시 눌러도 늘어난다(처음부터 다시 시작)
  -- 전환 알림 채널 이름에 쓰는 무작위 값. 입장한 학생에게만 서버 함수가 알려 준다
  channel_key text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lesson_flows_teacher_idx on public.lesson_flows (teacher_id, updated_at desc);

create table public.lesson_flow_steps (
  id uuid primary key default gen_random_uuid(),
  flow_id uuid not null references public.lesson_flows(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  position int not null check (position between 0 and 19),   -- 한 수업에 최대 20단계
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9-]{0,39}$' and app_slug <> 'flow'),
  content_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  unique (flow_id, position)
);
create index lesson_flow_steps_content_idx on public.lesson_flow_steps (teacher_id, app_slug, content_id);

alter table public.lesson_flows      enable row level security;
alter table public.lesson_flow_steps enable row level security;
revoke all on public.lesson_flows, public.lesson_flow_steps from anon, authenticated;

-- 교사 화면이 바꿀 수 있는 것은 제목과 단계 목록뿐. 현재 단계·전환 횟수·채널 값은 DB 함수만 바꾼다
grant select, delete on public.lesson_flows to authenticated;
grant insert (teacher_id, title) on public.lesson_flows to authenticated;
grant update (title) on public.lesson_flows to authenticated;
grant select, delete on public.lesson_flow_steps to authenticated;
grant insert (flow_id, teacher_id, position, app_slug, content_id, title) on public.lesson_flow_steps to authenticated;

create policy lesson_flows_owner on public.lesson_flows for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()));

-- 단계는 내 수업 흐름에만 넣을 수 있다
create policy lesson_flow_steps_owner on public.lesson_flow_steps for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select private.is_verified_teacher())
    and exists (select 1 from public.lesson_flows f where f.id = flow_id and f.teacher_id = (select auth.uid())));

-- 교사 한 명당 수업 흐름 200개 상한(남용 방지)
create or replace function private.lesson_flows_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lesson_flows where teacher_id = new.teacher_id) >= 200 then
    raise exception 'lesson_flow_limit' using errcode = 'P0001', hint = '수업 흐름은 200개까지 만들 수 있습니다.';
  end if;
  return new;
end $$;
revoke all on function private.lesson_flows_limit() from public, anon, authenticated;
create trigger lesson_flows_limit before insert on public.lesson_flows
  for each row execute function private.lesson_flows_limit();

-- 전환: 내 수업 흐름의 있는 단계로만. 돌려주는 값은 새 전환 횟수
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
  update public.lesson_flows
     set current_step = p_position, switch_no = switch_no + 1, updated_at = now()
   where id = p_flow_id and teacher_id = auth.uid()
   returning switch_no into v_no;
  if v_no is null then raise exception 'not_found' using errcode = '42501'; end if;
  return v_no;
end $$;
revoke all on function public.lesson_flow_switch(uuid, int) from public, anon;
grant execute on function public.lesson_flow_switch(uuid, int) to authenticated;

-- 수업 흐름을 앱 하나로 등록한다(학생 입장 뒤 이동할 주소를 찾는 데 쓴다). 포털 목록에는 아직 보이지 않게 비활성
insert into public.apps (slug, name, url, icon, category, sort_order, is_active, color, description)
values ('flow', '수업 흐름', '/flow.html', '🧭', 'classroom', 5, false, '#3b6cf0', '수업에 쓸 활동을 순서대로 이어 붙여 QR 한 번으로 진행')
on conflict (slug) do nothing;
