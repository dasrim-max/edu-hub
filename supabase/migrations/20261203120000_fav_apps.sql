-- 교사 홈 앱 PICK 의 "즐겨 찾기": 교사가 고른 앱(slug) 10개까지, 고른 순서대로.
-- 교사 계정에 저장해서 어느 컴퓨터에서 로그인해도 같게 보인다. 이 칸이 없으면(DB 변경 전) 화면은 그 기기에 저장한다.

-- 목록의 값 하나하나가 앱 slug 형식인지(빈 목록은 참)
create or replace function private.all_slugs(p text[]) returns boolean
  language sql immutable set search_path = '' as $$
  select coalesce(bool_and(s ~ '^[a-z0-9][a-z0-9-]{0,39}$'), true) from unnest(p) as s
$$;

alter table public.profiles
  add column if not exists fav_apps text[] not null default '{}'
    check (cardinality(fav_apps) <= 10 and private.all_slugs(fav_apps));
-- 본인 행만 고칠 수 있다(profiles_update_own 정책) + 이 칸만 수정 권한
grant update (fav_apps) on public.profiles to authenticated;
