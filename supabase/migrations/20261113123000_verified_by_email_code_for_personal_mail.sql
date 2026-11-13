-- 개인 메일 인증 허용: 학교·공무원 메일이 아니면 verified_by = 'email_code' 로 기록해 나중에 구분·재검토할 수 있게 한다.
create or replace function public.complete_teacher_verification(p_user_id uuid, p_email text)
returns text language plpgsql set search_path = '' as $$
declare v_status text; v_by text; v_domain text;
begin
  select teacher_status into v_status from public.profiles where id = p_user_id for update;
  if v_status is null then return 'no_profile'; end if;
  if v_status = 'suspended' then return 'suspended'; end if;
  v_domain := lower(split_part(p_email, '@', 2));
  v_by := case
    when v_domain = 'korea.kr' then 'korea_code'
    when v_domain in ('goedu.kr', 'gge.goe.go.kr') then 'goedu_code'
    else 'email_code' end;
  begin
    insert into public.teacher_emails (user_id, email, verified_by, verified_at)
    values (p_user_id, lower(p_email), v_by, now())
    on conflict (user_id) do update set email = excluded.email, verified_by = excluded.verified_by, verified_at = now();
  exception when unique_violation then
    return 'email_taken';
  end;
  update public.profiles set teacher_status = 'verified' where id = p_user_id;
  return 'ok';
end $$;
revoke all on function public.complete_teacher_verification(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_teacher_verification(uuid, text) to service_role;
