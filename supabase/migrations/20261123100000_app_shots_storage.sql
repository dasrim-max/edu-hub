-- 앱 첫 화면 사진 보관함(app-shots). 관리자 화면에서 PC 사진·캡처 붙여넣기로 올린다.
--   * 공개 읽기: 교사 홈 앱 카드가 사진 주소로 바로 불러온다(로그인 없이도 보이는 사진이라 비밀이 아님)
--   * 올리기·바꾸기·지우기: 관리자만
--   * 그림 파일만, 한 장 1MB 까지(화면에서 600×800 으로 줄여 올리므로 보통 100KB 안팎)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-shots', 'app-shots', true, 1048576, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy app_shots_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'app-shots' and (select private.is_admin()));
create policy app_shots_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'app-shots' and (select private.is_admin()));
create policy app_shots_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'app-shots' and (select private.is_admin()))
  with check (bucket_id = 'app-shots' and (select private.is_admin()));
create policy app_shots_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'app-shots' and (select private.is_admin()));
