-- 교사의 개인정보 수집·이용 동의 기록.
-- profiles 에는 지금 동의한 처리방침 판(시행일)과 시각을, privacy_consents 에는 동의할 때마다 한 줄씩(증빙) 남긴다.
-- 화면은 동의 기록을 직접 쓰지 못하고 agree_privacy() 로만 남긴다(profiles 의 수정 가능 칸에 넣지 않음).
-- 처리방침 판은 /shared/config.js 의 PRIVACY_VERSION 과 같은 값(YYYY-MM-DD). 판이 바뀌면 다시 동의해야 한다.
alter table public.profiles
  add column if not exists privacy_version text check (privacy_version is null or privacy_version ~ '^\d{4}-\d{2}-\d{2}$'),
  add column if not exists privacy_agreed_at timestamptz;

create table public.privacy_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  agreed_at timestamptz not null default now()
);
create index privacy_consents_user_idx on public.privacy_consents (user_id, agreed_at desc);
alter table public.privacy_consents enable row level security;
revoke all on table public.privacy_consents from public, anon, authenticated;

-- 로그인한 교사 본인이 지금 판에 동의한다
create or replace function public.agree_privacy(p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad_version'; end if;
  update public.profiles set privacy_version = p_version, privacy_agreed_at = now() where id = v_uid;
  if not found then raise exception 'no_profile'; end if;
  insert into public.privacy_consents (user_id, version) values (v_uid, p_version);
end $$;
revoke all on function public.agree_privacy(text) from public, anon;
grant execute on function public.agree_privacy(text) to authenticated;
