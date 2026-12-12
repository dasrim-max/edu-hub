-- 할 일 콩이 — 폰 메모함 · 내 할 일 동기화 (1단계). 설계: tools/kongi/폰메모함-동기화-설계.md, 서버 규칙: docs/콩이-동기화-서버.md
--   * 로그인 + 교사 인증(teacher_status = 'verified') 교사만. 로그인하지 않은 콩이는 지금처럼 PC 에만 저장한다.
--   * 서버에는 잠근 글(AES-GCM, cipher)만 둔다. 열쇠는 교사 기기에만 있어 운영자도 읽지 못한다.
--   * 기기 출입증(토큰)은 해시(sha256)만 저장한다. 출입증으로 부르는 일은 서버 함수 kongi-sync 가 서버 키로 한다.
--   * 탈퇴하면 auth.users 연쇄 삭제(on delete cascade)로 모두 지워진다(delete-account 도 먼저 지운다).
--   * 매일 정리: 폰 메모함 30일 · 지움 표시 30일 · 1년 안 쓴 기기 · 끝난 연결 번호.

-- 1. 연결된 기기(PC 콩이, 폰 콩이 메모)
create table public.kongi_devices (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('pc', 'phone')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  revoked_at timestamptz
);
create index kongi_devices_owner_idx on public.kongi_devices (owner);

-- 2. 내 할 일(할 일 한 개 = 잠근 글 한 줄). 같은 할 일을 두 곳에서 고치면 나중에 고친 것(edited_at 이 큰 것)이 남는다
create table public.kongi_items (
  owner uuid not null references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),           -- 콩이의 할 일 id
  cipher text check (cipher is null or (char_length(cipher) <= 24000 and cipher ~ '^v1\.[A-Za-z0-9_-]+$')),
  edited_at bigint not null check (edited_at > 0),                  -- 기기에서 고친 시각(밀리초)
  updated_at timestamptz not null default now(),                    -- 서버에 들어온 시각(다른 기기가 가져갈 기준)
  deleted boolean not null default false,                           -- 지움 표시(30일 뒤 정리). 지우면 글도 비운다
  primary key (owner, id),
  check ((deleted and cipher is null) or (not deleted and cipher is not null))
);
create index kongi_items_owner_updated_idx on public.kongi_items (owner, updated_at);

-- 3. 폰 메모함: 폰에서 적은 한 줄(잠근 글). PC 콩이가 가져가며 지운다(최대 30일 보관)
create table public.kongi_inbox (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  cipher text not null check (char_length(cipher) <= 8000 and cipher ~ '^v1\.[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);
create index kongi_inbox_owner_idx on public.kongi_inbox (owner, created_at);

-- 4. [쌤허브 연결] 한 번용 번호(5분). 번호는 브라우저 주소에, 비밀은 콩이에만 있다(둘 다 해시만 저장)
create table public.kongi_link (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  name text not null check (char_length(name) between 1 and 40),    -- 연결할 기기 이름(연결 화면에 보임)
  kind text not null default 'pc' check (kind in ('pc', 'phone')),
  owner uuid references auth.users(id) on delete cascade,           -- [연결]을 누른 교사(누르기 전에는 비어 있음)
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes'
);

-- 권한: 표 직접 쓰기는 막고, 본인(인증 교사)이 읽고 지우는 것만 허용. 쓰기는 서버 함수(kongi-sync)가 서버 키로 한다
alter table public.kongi_devices enable row level security;
alter table public.kongi_items enable row level security;
alter table public.kongi_inbox enable row level security;
alter table public.kongi_link enable row level security;
revoke all on public.kongi_devices, public.kongi_items, public.kongi_inbox, public.kongi_link from public, anon, authenticated;

-- 출입증 해시(token_hash)는 본인에게도 보여 주지 않는다
grant select (id, owner, name, kind, created_at, last_seen, revoked_at), delete on public.kongi_devices to authenticated;
grant select (owner, id, cipher, edited_at, updated_at, deleted) on public.kongi_items to authenticated;
grant select, delete on public.kongi_inbox to authenticated;

create policy kongi_devices_owner_read on public.kongi_devices for select to authenticated
  using (owner = (select auth.uid()) and (select private.is_verified_teacher()));
create policy kongi_devices_owner_delete on public.kongi_devices for delete to authenticated
  using (owner = (select auth.uid()) and (select private.is_verified_teacher()));
create policy kongi_items_owner_read on public.kongi_items for select to authenticated
  using (owner = (select auth.uid()) and (select private.is_verified_teacher()));
create policy kongi_inbox_owner_read on public.kongi_inbox for select to authenticated
  using (owner = (select auth.uid()) and (select private.is_verified_teacher()));
create policy kongi_inbox_owner_delete on public.kongi_inbox for delete to authenticated
  using (owner = (select auth.uid()) and (select private.is_verified_teacher()));
-- kongi_link: 규칙 없음(서버 함수만)

-- 5. 할 일 올리기(서버 함수 전용): 나중에 고친 것만 반영하고, 서버 쪽이 더 새것이면 그 id 를 돌려준다(stale)
create or replace function public.kongi_push(p_owner uuid, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  it jsonb;
  n_applied int := 0;
  stale text[] := '{}';
  hit int;
  total int;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
    raise exception 'kongi_bad_items' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    insert into public.kongi_items as k (owner, id, cipher, edited_at, deleted, updated_at)
    values (p_owner, it->>'id',
            case when coalesce((it->>'deleted')::boolean, false) then null else it->>'cipher' end,
            (it->>'edited_at')::bigint, coalesce((it->>'deleted')::boolean, false), clock_timestamp())
    on conflict (owner, id) do update
      set cipher = excluded.cipher, edited_at = excluded.edited_at, deleted = excluded.deleted, updated_at = excluded.updated_at
      where k.edited_at < excluded.edited_at;
    get diagnostics hit = row_count;
    if hit = 1 then n_applied := n_applied + 1; else stale := stale || (it->>'id'); end if;
  end loop;
  select count(*) into total from public.kongi_items where owner = p_owner;
  if total > 5000 then
    raise exception 'kongi_items_limit' using errcode = '54000';
  end if;
  return jsonb_build_object('applied', n_applied, 'stale', to_jsonb(stale));
end
$$;
revoke all on function public.kongi_push(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.kongi_push(uuid, jsonb) to service_role;

-- 6. 매일 정리(한국 시간 0시 20분)
create or replace function private.kongi_cleanup(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare a int; b int; c int; d int;
begin
  delete from public.kongi_inbox where created_at < p_now - interval '30 days';
  get diagnostics a = row_count;
  delete from public.kongi_items where deleted and updated_at < p_now - interval '30 days';
  get diagnostics b = row_count;
  delete from public.kongi_devices where revoked_at is not null or last_seen < p_now - interval '1 year';
  get diagnostics c = row_count;
  delete from public.kongi_link where expires_at < p_now - interval '1 hour';
  get diagnostics d = row_count;
  return jsonb_build_object('inbox', a, 'items', b, 'devices', c, 'links', d);
end
$$;
revoke all on function private.kongi_cleanup(timestamptz) from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('kongi-cleanup', '20 15 * * *', 'select private.kongi_cleanup()');

-- 7. 관리자 앱 등록 표: "콩이 메모"(업무 앱). PC 에서 열면 폰 연결 QR, 폰에서는 한 줄 입력
--    수업 흐름(앱 바구니)에 넣는 앱이 아니고(app_entry false), 내가 만든 활동도 없다(show_activities false)
insert into public.apps (slug, name, url, icon, category, sort_order, is_active, description, shot, app_entry, show_activities)
values ('kongi-memo', '콩이 메모', '/kongi-memo/', '📝', 'work', 70, true,
        '폰에서 한 줄 적으면 PC 할 일 콩이에 들어가요(로그인·교사 인증, 잠가서 보관)', '/kongi-memo/img/shot.png', false, false)
on conflict (slug) do update set
  name = excluded.name, url = excluded.url, category = excluded.category, is_active = excluded.is_active,
  description = excluded.description, shot = excluded.shot, app_entry = excluded.app_entry, show_activities = excluded.show_activities;
