-- 할 일 콩이 Windows 설치 파일 받기 링크(관리자가 버전마다 넣음). 콩이 메모 PC 안내 화면의 [⬇ 할 일 콩이 Windows 받기]가 최신 버전을,
-- "지난 버전 보기"가 그 밖의 버전을 보여 준다. 링크는 GitHub 주소만(https://github.com/…, https://raw.githubusercontent.com/…).
-- 같은 버전으로 다시 저장하면 그 버전의 링크·메모를 고친다(버전은 쌓인다). 비밀 값이 아니므로 로그인한 사용자는 누구나 읽는다.

create table public.kongi_releases (
  id uuid primary key default gen_random_uuid(),
  version text not null unique check (version ~ '^[0-9]+(\.[0-9]+){1,3}$'),
  url text not null check (char_length(url) <= 500 and url ~ '^https://(github\.com|raw\.githubusercontent\.com)/[^\s<>"'']+$'),
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.kongi_releases enable row level security;
revoke all on table public.kongi_releases from public, anon, authenticated;

-- 버전 목록(최신 먼저: 버전 숫자 큰 것). 로그인한 사용자 누구나
create or replace function public.kongi_releases()
returns table (id uuid, version text, url text, note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.version, r.url, r.note, r.created_at from public.kongi_releases r
  order by string_to_array(r.version, '.')::int[] desc, r.created_at desc
$$;
revoke all on function public.kongi_releases() from public, anon;
grant execute on function public.kongi_releases() to authenticated;

-- 저장(관리자 전용): 새 버전이면 더하고, 있는 버전이면 링크·메모를 고친다. 잘못된 값은 'bad_version' / 'bad_url' 오류
create or replace function public.admin_save_kongi_release(p_version text, p_url text, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ver text := btrim(coalesce(p_version, '')); v_url text := btrim(coalesce(p_url, ''));
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_ver := regexp_replace(v_ver, '^[vV]', '');
  if v_ver !~ '^[0-9]+(\.[0-9]+){1,3}$' then raise exception 'bad_version'; end if;
  if char_length(v_url) > 500 or v_url !~ '^https://(github\.com|raw\.githubusercontent\.com)/[^\s<>"'']+$' then raise exception 'bad_url'; end if;
  insert into public.kongi_releases (version, url, note, updated_by)
  values (v_ver, v_url, left(btrim(coalesce(p_note, '')), 200), (select auth.uid()))
  on conflict (version) do update set url = excluded.url, note = excluded.note, updated_at = now(), updated_by = excluded.updated_by
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.admin_save_kongi_release(text, text, text) from public, anon;
grant execute on function public.admin_save_kongi_release(text, text, text) to authenticated;

-- 지우기(관리자 전용, 잘못 넣은 버전)
create or replace function public.admin_delete_kongi_release(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.kongi_releases where id = p_id;
  return found;
end $$;
revoke all on function public.admin_delete_kongi_release(uuid) from public, anon;
grant execute on function public.admin_delete_kongi_release(uuid) to authenticated;
