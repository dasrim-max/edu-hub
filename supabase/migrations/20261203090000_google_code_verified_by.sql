-- 구글 메일(gmail.com·googlemail.com)로 교사 인증을 한 경우 verified_by 를 'google_code' 로 기록한다.
-- 기록값: korea.kr → 'korea_code', goedu.kr → 'goedu_code', 그 밖의 *.go.kr → 'gokr_code', gmail.com·googlemail.com → 'google_code', 그 외 일반 메일 → 'email_code'
-- (서버 코드 _shared/email.ts 의 verifiedByFor 와 같은 기준. 이 마이그레이션을 적용하기 전에는 구글 메일도 'email_code' 로 기록되며 인증 자체는 똑같이 된다.)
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
    when v_domain = 'goedu.kr' then 'goedu_code'
    when v_domain like '%.go.kr' then 'gokr_code'
    when v_domain in ('gmail.com', 'googlemail.com') then 'google_code'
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
