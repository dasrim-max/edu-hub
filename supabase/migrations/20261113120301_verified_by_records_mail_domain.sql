-- 인증에 쓴 메일 도메인을 verified_by에 기록한다 (korea.kr → 'korea_code', 그 외 → 'goedu_code').
create or replace function public.complete_teacher_verification(p_user_id uuid, p_email text)
returns text language plpgsql set search_path = '' as $$
declare v_status text; v_by text;
begin
  select teacher_status into v_status from public.profiles where id = p_user_id for update;
  if v_status is null then return 'no_profile'; end if;
  if v_status = 'suspended' then return 'suspended'; end if;
  v_by := case when lower(split_part(p_email, '@', 2)) = 'korea.kr' then 'korea_code' else 'goedu_code' end;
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
