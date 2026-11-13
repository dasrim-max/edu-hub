-- 권한 판별 함수를 외부 API로 노출되지 않는 private 스키마로 옮긴다 (정책은 그대로 동작)
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
alter function public.is_verified_teacher() set schema private;
alter function public.is_admin() set schema private;

-- profiles: 읽기 정책 하나로 합침 (본인 또는 관리자)
drop policy profiles_read_own on public.profiles;
drop policy profiles_read_admin on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

-- apps: 쓰기 정책을 동작별로 나눠 읽기 정책과 겹치지 않게 함
drop policy apps_admin_write on public.apps;
create policy apps_admin_insert on public.apps for insert to authenticated
  with check ((select private.is_admin()));
create policy apps_admin_update on public.apps for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy apps_admin_delete on public.apps for delete to authenticated
  using ((select private.is_admin()));
