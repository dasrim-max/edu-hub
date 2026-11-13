-- 가입(최초 로그인) 시 profiles 행을 자동 생성한다. 항상 teacher / unverified 로 시작하며
-- 클라이언트가 보낸 메타데이터로는 role·teacher_status를 정할 수 없다.
create function private.handle_new_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data->>'name',
                               new.raw_user_meta_data->>'nickname',
                               new.raw_user_meta_data->>'full_name', '')), 50), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
