-- 수업 흐름 진행 상태: "수업 시작"으로 켜고 "수업 종료"로 끈다. DB 함수로만 바꾼다.
-- 끝난 수업은 학생 화면에 "수업이 끝났어요"가 뜨고, 그 안의 활동에도 들어갈 수 없다(서버 함수가 is_live 를 확인).
-- QR(share_links)은 그대로라 다음에 "수업 시작"을 다시 누르면 같은 QR로 들어온다.
alter table public.lesson_flows add column is_live boolean not null default false;

create or replace function public.lesson_flow_set_live(p_flow_id uuid, p_live boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v_no int;
begin
  if not private.is_verified_teacher() then
    raise exception 'not_verified' using errcode = '42501';
  end if;
  -- 전환 횟수도 올려 학생 화면이 "끝났어요"/첫 활동으로 다시 그려지게 한다
  update public.lesson_flows
     set is_live = p_live, switch_no = switch_no + 1, updated_at = now()
   where id = p_flow_id and teacher_id = auth.uid()
   returning switch_no into v_no;
  if v_no is null then raise exception 'not_found' using errcode = '42501'; end if;
  return v_no;
end $$;
revoke all on function public.lesson_flow_set_live(uuid, boolean) from public, anon;
grant execute on function public.lesson_flow_set_live(uuid, boolean) to authenticated;

-- 전환하면 진행 중으로 켠다(홈에서 아이콘을 눌러 바로 시작하는 경우)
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
     set current_step = p_position, switch_no = switch_no + 1, is_live = true, updated_at = now()
   where id = p_flow_id and teacher_id = auth.uid()
   returning switch_no into v_no;
  if v_no is null then raise exception 'not_found' using errcode = '42501'; end if;
  return v_no;
end $$;
