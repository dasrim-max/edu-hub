-- 쌤허브 공통 파일 모듈(1단계: Supabase Storage). 설계: docs/파일-저장-설계.md
--   * 버킷 hub-files: 비공개, 파일 한 개 50MB. Storage RLS 정책은 만들지 않는다 → 교사·학생 모두 직접 접근 불가.
--     올리기·보기·지우기는 서버 함수(hub-files, 각 앱의 학생 함수)가 서버 키로 만든 임시 주소로만 한다(R2 presigned URL 과 같은 방식).
--   * hub_files: 파일마다 한 줄(사용량·정리용). 교사는 자기 것만 읽고, 쓰기는 서버 함수만.
--   * 교사별 한도 profiles.file_quota_bytes(기본 2GB). 교사는 읽기만, 관리자만 바꾼다(admin_set_file_quota).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hub-files', 'hub-files', false, 52428800, null)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create table public.hub_files (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  app_slug text not null check (app_slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  content_id uuid not null,
  owner_kind text not null check (owner_kind in ('teacher', 'student')),
  student_id uuid references public.students(id) on delete set null,
  path text not null unique check (char_length(path) between 1 and 300),
  store text not null default 'supabase' check (store in ('supabase', 'r2')),
  kind text not null check (kind in ('image', 'video', 'file')),
  mime text not null default 'application/octet-stream' check (char_length(mime) <= 100),
  size bigint not null check (size >= 0),
  created_at timestamptz not null default now(),
  check (owner_kind = 'teacher' and student_id is null or owner_kind = 'student')
);
create index hub_files_teacher_idx on public.hub_files (teacher_id, app_slug);
create index hub_files_content_idx on public.hub_files (app_slug, content_id);
create index hub_files_student_idx on public.hub_files (student_id) where student_id is not null;

alter table public.hub_files enable row level security;
revoke all on public.hub_files from anon, authenticated;
grant select on public.hub_files to authenticated;
create policy hub_files_owner_read on public.hub_files for select to authenticated
  using (teacher_id = (select auth.uid()));

-- 교사별 파일 저장 한도(기본 2GB)
alter table public.profiles add column if not exists file_quota_bytes bigint not null default 2147483648
  check (file_quota_bytes >= 0);
grant select (file_quota_bytes) on public.profiles to authenticated;

-- 내 파일 사용량: 앱별 합계 + 전체 합계 + 한도. RLS 를 그대로 따르므로(security invoker) 부른 교사 것만 나온다
create or replace function public.hub_file_usage() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'apps', coalesce((select jsonb_agg(jsonb_build_object('app_slug', a.app_slug, 'bytes', a.bytes, 'files', a.files) order by a.bytes desc)
                      from (select f.app_slug, sum(f.size)::bigint as bytes, count(*)::bigint as files
                              from public.hub_files f where f.teacher_id = (select auth.uid()) group by f.app_slug) a), '[]'::jsonb),
    'total', coalesce((select sum(f.size)::bigint from public.hub_files f where f.teacher_id = (select auth.uid())), 0),
    'quota', (select p.file_quota_bytes from public.profiles p where p.id = (select auth.uid()))
  );
$$;
revoke all on function public.hub_file_usage() from public, anon;
grant execute on function public.hub_file_usage() to authenticated;

-- 서버 함수 전용: 교사 한 명의 사용량 합계와 한도(올리기 주소를 주기 전 한도 검사에 쓴다). 교사·학생은 부를 수 없다
create or replace function public.hub_file_quota_state(p_teacher uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', coalesce((select sum(f.size)::bigint from public.hub_files f where f.teacher_id = p_teacher), 0),
    'quota', (select p.file_quota_bytes from public.profiles p where p.id = p_teacher)
  );
$$;
revoke all on function public.hub_file_quota_state(uuid) from public, anon, authenticated;
grant execute on function public.hub_file_quota_state(uuid) to service_role;

-- 관리자: 교사의 파일 저장 한도 바꾸기
create or replace function public.admin_set_file_quota(target uuid, quota_bytes bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if quota_bytes is null or quota_bytes < 0 or quota_bytes > 1099511627776 then raise exception 'bad_quota'; end if;
  update public.profiles set file_quota_bytes = quota_bytes where id = target;
  if not found then raise exception 'not_found'; end if;
end $$;
revoke all on function public.admin_set_file_quota(uuid, bigint) from public, anon;
grant execute on function public.admin_set_file_quota(uuid, bigint) to authenticated;
