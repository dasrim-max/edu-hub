-- 할 일 콩이 — 2단계 그룹(교사끼리 학년·업무 일정 함께 보기). 지시서: tools/kongi/작업지시서-그룹-동기화.md, 서버 규칙: docs/콩이-동기화-서버.md "2단계 그룹"
--   * 로그인 + 교사 인증 교사만(서버 함수 kongi-sync 가 확인한 뒤 서버 키로 public.kongi_group 을 부른다).
--   * 그룹 이름·표시 이름·그룹 일정은 기기에서 그룹 열쇠로 잠가 올린다. 그룹 열쇠는 그룹 코드에서만 나오고
--     서버는 코드를 모른다(찾기 값의 sha256 = join_hash 만 저장) → 운영자도 읽지 못한다.
--   * 고치기는 만든 사람(owner)·관리자(admin)만, 구성원(member)은 보기만. 완료는 각자(개인 동기화에 따로).
--   * 수 제한: 교사 한 명 그룹 10개, 그룹 한 개 구성원 50명, 그룹 일정 2000개. 틀린 코드는 사용자별 10분에 20번까지.
--   * 탈퇴: 구성원 줄이 지워지면(auth.users 연쇄 삭제) owner 를 가장 먼저 들어온 admin → member 에게 넘기고, 아무도 없으면 그룹을 지운다.

-- 1. 그룹
create table public.kongi_groups (
  id uuid primary key,                                               -- 기기가 만든 uuid(잠근 이름의 확인 값에 들어가므로 먼저 정한다)
  join_hash text not null unique check (join_hash ~ '^[0-9a-f]{64}$'),
  name_cipher text not null check (char_length(name_cipher) <= 2000 and name_cipher ~ '^v1\.[A-Za-z0-9_-]+$'),
  owner uuid references auth.users(id) on delete set null,          -- 지금 owner(넘겨주면 바뀐다)
  open boolean not null default true,                                -- 새로 들어오기 허용
  created_at timestamptz not null default now()
);

-- 2. 구성원
create table public.kongi_group_members (
  group_id uuid not null references public.kongi_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  name_cipher text not null check (char_length(name_cipher) <= 2000 and name_cipher ~ '^v1\.[A-Za-z0-9_-]+$'),  -- 본인이 정한 표시 이름(잠금)
  joined_at timestamptz not null default clock_timestamp(),
  primary key (group_id, user_id)
);
create index kongi_group_members_user_idx on public.kongi_group_members (user_id);

-- 3. 그룹 일정(잠근 글 한 줄 = 일정 하나). 1단계 kongi_items 와 같은 규칙
create table public.kongi_group_items (
  group_id uuid not null references public.kongi_groups(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  cipher text check (cipher is null or (char_length(cipher) <= 24000 and cipher ~ '^v1\.[A-Za-z0-9_-]+$')),
  edited_at bigint not null check (edited_at > 0),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  author uuid references auth.users(id) on delete set null,          -- 마지막으로 고친 사람
  primary key (group_id, id),
  check ((deleted and cipher is null) or (not deleted and cipher is not null))
);
create index kongi_group_items_updated_idx on public.kongi_group_items (group_id, updated_at);

-- 4. 틀린 코드 시도(사용자별 10분에 20번까지, 하루 뒤 정리)
create table public.kongi_group_tries (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index kongi_group_tries_user_idx on public.kongi_group_tries (user_id, at);

-- 권한: 표 직접 쓰기는 막고, 같은 그룹 구성원(인증 교사)만 읽기. 쓰기는 서버 함수만
alter table public.kongi_groups enable row level security;
alter table public.kongi_group_members enable row level security;
alter table public.kongi_group_items enable row level security;
alter table public.kongi_group_tries enable row level security;
revoke all on public.kongi_groups, public.kongi_group_members, public.kongi_group_items, public.kongi_group_tries from public, anon, authenticated;

-- 찾기 값 해시(join_hash)는 구성원에게도 보여 주지 않는다
grant select (id, name_cipher, owner, open, created_at) on public.kongi_groups to authenticated;
grant select on public.kongi_group_members to authenticated;
grant select on public.kongi_group_items to authenticated;

-- 내가 들어가 있는 그룹(규칙 안에서 구성원 표를 다시 읽으면 돌고 돌아서, 서버 권한 함수로)
create or replace function private.kongi_my_groups()
returns setof uuid
language sql stable security definer set search_path = ''
as $$ select group_id from public.kongi_group_members where user_id = (select auth.uid()) $$;
revoke all on function private.kongi_my_groups() from public, anon;
grant execute on function private.kongi_my_groups() to authenticated;

create policy kongi_groups_member_read on public.kongi_groups for select to authenticated
  using ((select private.is_verified_teacher()) and id in (select private.kongi_my_groups()));
create policy kongi_group_members_member_read on public.kongi_group_members for select to authenticated
  using ((select private.is_verified_teacher()) and group_id in (select private.kongi_my_groups()));
create policy kongi_group_items_member_read on public.kongi_group_items for select to authenticated
  using ((select private.is_verified_teacher()) and group_id in (select private.kongi_my_groups()));
-- kongi_group_tries: 규칙 없음(서버 함수만)

-- 5. 구성원이 빠지면: owner 넘겨주기(가장 먼저 들어온 admin → member), 아무도 없으면 그룹 지우기
create or replace function private.kongi_group_member_gone()
returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare nxt uuid;
begin
  if not exists (select 1 from public.kongi_groups where id = old.group_id) then return null; end if;   -- 그룹째 지우는 중
  if old.role <> 'owner' then return null; end if;
  if exists (select 1 from public.kongi_group_members where group_id = old.group_id and role = 'owner') then return null; end if;
  select user_id into nxt from public.kongi_group_members where group_id = old.group_id
    order by (role = 'admin') desc, joined_at, user_id limit 1;
  if nxt is null then
    delete from public.kongi_groups where id = old.group_id;
  else
    update public.kongi_group_members set role = 'owner' where group_id = old.group_id and user_id = nxt;
    update public.kongi_groups set owner = nxt where id = old.group_id;
  end if;
  return null;
end
$$;
revoke all on function private.kongi_group_member_gone() from public, anon, authenticated;
create trigger kongi_group_member_gone after delete on public.kongi_group_members
  for each row execute function private.kongi_group_member_gone();

-- 6. 그룹 일 한곳(서버 함수 kongi-sync 전용). 오류는 'kg:<코드>' 로 던지고 서버 함수가 한국어 문구로 바꾼다
create or replace function public.kongi_group(p_uid uuid, p_action text, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  gid uuid;
  g public.kongi_groups%rowtype;
  my_role text;
  n int;
  it jsonb;
  hit int;
  n_applied int := 0;
  stale text[] := '{}';
  lim int;
  rows jsonb;
begin
  if p_uid is null then raise exception 'kg:bad_request'; end if;

  -- 코드로 찾기·들어가기: 틀린 시도 제한
  if p_action in ('peek', 'join') then
    select count(*) into n from public.kongi_group_tries where user_id = p_uid and at > now() - interval '10 minutes';
    if n >= 20 then raise exception 'kg:too_many_tries'; end if;
    select * into g from public.kongi_groups where join_hash = a->>'join_hash' for update;
    if g.id is null or (not g.open and not exists (select 1 from public.kongi_group_members where group_id = g.id and user_id = p_uid)) then
      insert into public.kongi_group_tries (user_id) values (p_uid);
      return jsonb_build_object('error', 'group_not_found');   -- 시도 기록이 남도록 던지지 않고 돌려준다
    end if;
    select role into my_role from public.kongi_group_members where group_id = g.id and user_id = p_uid;
    if p_action = 'peek' then
      return jsonb_build_object('group_id', g.id, 'name_cipher', g.name_cipher, 'role', my_role);
    end if;
    if my_role is not null then
      return jsonb_build_object('group_id', g.id, 'name_cipher', g.name_cipher, 'role', my_role);
    end if;
    select count(*) into n from public.kongi_group_members where user_id = p_uid;
    if n >= 10 then raise exception 'kg:too_many_groups'; end if;
    select count(*) into n from public.kongi_group_members where group_id = g.id;
    if n >= 50 then raise exception 'kg:group_full'; end if;
    insert into public.kongi_group_members (group_id, user_id, role, name_cipher) values (g.id, p_uid, 'member', a->>'my_name_cipher');
    return jsonb_build_object('group_id', g.id, 'name_cipher', g.name_cipher, 'role', 'member');
  end if;

  if p_action = 'create' then
    select count(*) into n from public.kongi_group_members where user_id = p_uid;
    if n >= 10 then raise exception 'kg:too_many_groups'; end if;
    gid := (a->>'group_id')::uuid;
    if exists (select 1 from public.kongi_groups where id = gid or join_hash = a->>'join_hash') then raise exception 'kg:group_exists'; end if;
    insert into public.kongi_groups (id, join_hash, name_cipher, owner) values (gid, a->>'join_hash', a->>'name_cipher', p_uid);
    insert into public.kongi_group_members (group_id, user_id, role, name_cipher) values (gid, p_uid, 'owner', a->>'my_name_cipher');
    return jsonb_build_object('group_id', gid);
  end if;

  if p_action = 'list' then
    return jsonb_build_object('groups', coalesce((
      select jsonb_agg(jsonb_build_object('group_id', g2.id, 'name_cipher', g2.name_cipher, 'role', m.role, 'open', g2.open,
               'members', (select count(*) from public.kongi_group_members m2 where m2.group_id = g2.id), 'my_name_cipher', m.name_cipher)
             order by m.joined_at)
      from public.kongi_group_members m join public.kongi_groups g2 on g2.id = m.group_id where m.user_id = p_uid), '[]'::jsonb));
  end if;

  -- 여기부터는 그룹 하나에 대한 일: 구성원만
  gid := (a->>'group_id')::uuid;
  select role into my_role from public.kongi_group_members where group_id = gid and user_id = p_uid;
  if my_role is null then raise exception 'kg:not_member'; end if;

  if p_action = 'members' then
    return jsonb_build_object('members', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'name_cipher', m.name_cipher, 'joined_at', m.joined_at, 'me', m.user_id = p_uid)
             order by m.joined_at)
      from public.kongi_group_members m where m.group_id = gid), '[]'::jsonb));
  end if;

  if p_action = 'rename_me' then
    update public.kongi_group_members set name_cipher = a->>'my_name_cipher' where group_id = gid and user_id = p_uid;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'leave' then
    delete from public.kongi_group_members where group_id = gid and user_id = p_uid;   -- owner 면 넘겨주기(트리거)
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'pull' then
    -- gt: 이 시각보다 뒤에 들어온 것(서버 함수가 since 는 30초 겹쳐서, after 는 그대로 넘긴다)
    lim := least(greatest(coalesce((a->>'limit')::int, 1000), 1), 1000);
    select coalesce(jsonb_agg(x order by x->>'updated_at'), '[]'::jsonb) into rows from (
      select jsonb_build_object('id', i.id, 'cipher', i.cipher, 'edited_at', i.edited_at, 'deleted', i.deleted,
               'updated_at', to_char(i.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) x
      from public.kongi_group_items i
      where i.group_id = gid and (a->>'gt' is null or i.updated_at > (a->>'gt')::timestamptz)
      order by i.updated_at limit lim) s;
    return jsonb_build_object('items', rows, 'more', jsonb_array_length(rows) >= lim);
  end if;

  if p_action = 'push' then
    if my_role = 'member' then raise exception 'kg:group_read_only'; end if;
    if jsonb_typeof(a->'items') <> 'array' or jsonb_array_length(a->'items') > 500 then raise exception 'kg:bad_request'; end if;
    for it in select * from jsonb_array_elements(a->'items') loop
      insert into public.kongi_group_items as k (group_id, id, cipher, edited_at, deleted, updated_at, author)
      values (gid, it->>'id',
              case when coalesce((it->>'deleted')::boolean, false) then null else it->>'cipher' end,
              (it->>'edited_at')::bigint, coalesce((it->>'deleted')::boolean, false), clock_timestamp(), p_uid)
      on conflict (group_id, id) do update
        set cipher = excluded.cipher, edited_at = excluded.edited_at, deleted = excluded.deleted, updated_at = excluded.updated_at, author = excluded.author
        where k.edited_at < excluded.edited_at;
      get diagnostics hit = row_count;
      if hit = 1 then n_applied := n_applied + 1; else stale := stale || (it->>'id'); end if;
    end loop;
    select count(*) into n from public.kongi_group_items where group_id = gid;
    if n > 2000 then raise exception 'kg:too_many_items'; end if;
    return jsonb_build_object('applied', n_applied, 'stale', to_jsonb(stale));
  end if;

  if p_action = 'set' then
    if my_role = 'member' then raise exception 'kg:group_read_only'; end if;
    update public.kongi_groups set name_cipher = coalesce(a->>'name_cipher', name_cipher),
                                   open = coalesce((a->>'open')::boolean, open) where id = gid;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'member_set' then
    if my_role <> 'owner' then raise exception 'kg:owner_only'; end if;
    if a->>'role' not in ('admin', 'member') then raise exception 'kg:bad_request'; end if;
    update public.kongi_group_members set role = a->>'role'
      where group_id = gid and user_id = (a->>'user_id')::uuid and role <> 'owner';
    get diagnostics hit = row_count;
    if hit = 0 then raise exception 'kg:member_not_found'; end if;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'kick' then
    if my_role = 'member' then raise exception 'kg:group_read_only'; end if;
    -- owner 는 못 내보냄, 관리자는 구성원만 내보냄
    delete from public.kongi_group_members
      where group_id = gid and user_id = (a->>'user_id')::uuid and user_id <> p_uid
        and role <> 'owner' and (my_role = 'owner' or role = 'member');
    get diagnostics hit = row_count;
    if hit = 0 then raise exception 'kg:member_not_found'; end if;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'delete' then
    if my_role <> 'owner' then raise exception 'kg:owner_only'; end if;
    delete from public.kongi_groups where id = gid;   -- 구성원·일정도 함께 지워진다
    return jsonb_build_object('ok', true);
  end if;

  raise exception 'kg:bad_request';
end
$$;
revoke all on function public.kongi_group(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.kongi_group(uuid, text, jsonb) to service_role;

-- 7. 매일 정리에 그룹 더하기(1단계 것 + 그룹 일정 지움 표시 30일 · 구성원 없는 그룹 · 지난 시도 기록)
create or replace function private.kongi_cleanup(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare a int; b int; c int; d int; e int; f int; g int;
begin
  delete from public.kongi_inbox where created_at < p_now - interval '30 days';
  get diagnostics a = row_count;
  delete from public.kongi_items where deleted and updated_at < p_now - interval '30 days';
  get diagnostics b = row_count;
  delete from public.kongi_devices where revoked_at is not null or last_seen < p_now - interval '1 year';
  get diagnostics c = row_count;
  delete from public.kongi_link where expires_at < p_now - interval '1 hour';
  get diagnostics d = row_count;
  delete from public.kongi_group_items where deleted and updated_at < p_now - interval '30 days';
  get diagnostics e = row_count;
  delete from public.kongi_groups gr where not exists (select 1 from public.kongi_group_members m where m.group_id = gr.id);
  get diagnostics f = row_count;
  delete from public.kongi_group_tries where at < p_now - interval '1 day';
  get diagnostics g = row_count;
  return jsonb_build_object('inbox', a, 'items', b, 'devices', c, 'links', d, 'group_items', e, 'groups', f, 'tries', g);
end
$$;
revoke all on function private.kongi_cleanup(timestamptz) from public, anon, authenticated;
