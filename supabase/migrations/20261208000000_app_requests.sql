-- 앱 요청 게시판: 가입(인증)한 교사가 필요한 앱을 요청하고 추천한다. 추천이 100개가 넘으면 개발에 반영(화면 /requests.html).
--   분류: lesson 수업용 · study 학습용 · game 게임용 · class 학급 운영
--   상태: open 추천 모으는 중 · dev 개발 중 · done 완료 · hidden 숨김(관리자만 봄). "개발 반영" 은 추천 100개 이상이거나 dev/done.
--   요청한 교사는 돌려주지 않는다(내 요청인지만 mine 으로). 교사가 탈퇴하면 그 교사의 요청·추천도 함께 지워진다.
--   표는 직접 읽고 쓰지 못하게 막고(RLS, 정책 없음), 아래 함수로만 쓴다.
create table public.app_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('lesson', 'study', 'game', 'class')),
  title text not null check (char_length(title) between 1 and 30),
  features text[] not null check (cardinality(features) between 1 and 5),
  status text not null default 'open' check (status in ('open', 'dev', 'done', 'hidden')),
  created_at timestamptz not null default now()
);
create index app_requests_teacher_idx on public.app_requests (teacher_id);

create table public.app_request_votes (
  request_id uuid not null references public.app_requests(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (request_id, teacher_id)
);
create index app_request_votes_teacher_idx on public.app_request_votes (teacher_id);

alter table public.app_requests enable row level security;
alter table public.app_request_votes enable row level security;
revoke all on public.app_requests, public.app_request_votes from anon, authenticated;

-- 목록: 숨김은 관리자만. 추천 수·내가 추천했는지·내 요청인지
create or replace function public.app_requests_list()
returns table (id uuid, category text, title text, features text[], status text, created_at timestamptz, votes bigint, voted boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, q.category, q.title, q.features, q.status, q.created_at,
         (select count(*) from public.app_request_votes v where v.request_id = q.id),
         exists (select 1 from public.app_request_votes v where v.request_id = q.id and v.teacher_id = (select auth.uid())),
         q.teacher_id = (select auth.uid())
    from public.app_requests q
   where (select private.is_verified_teacher())
     and (q.status <> 'hidden' or (select private.is_admin()))
$$;

-- 요청 쓰기: 앱 이름 30자, 기능 1~5개(한 개 60자), 하루 10개까지. 내 추천 1개가 먼저 들어간다
create or replace function public.app_request_create(p_title text, p_category text, p_features text[])
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text := btrim(coalesce(p_title, ''));
  fs text[];
  new_id uuid;
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 요청할 수 있어요.'; end if;
  select coalesce(array_agg(f order by o), '{}') into fs
    from (select btrim(x) f, o from unnest(coalesce(p_features, '{}')) with ordinality u(x, o)) s where f <> '';
  if t = '' or char_length(t) > 30 then raise exception '앱 이름은 1~30자로 적어 주세요.'; end if;
  if p_category is null or p_category not in ('lesson', 'study', 'game', 'class') then raise exception '분류를 골라 주세요.'; end if;
  if cardinality(fs) = 0 then raise exception '필요한 기능을 한 줄 이상 적어 주세요.'; end if;
  if cardinality(fs) > 5 then raise exception '필요한 기능은 5개까지 적을 수 있어요.'; end if;
  if exists (select 1 from unnest(fs) f where char_length(f) > 60) then raise exception '기능 한 줄은 60자까지 적어 주세요.'; end if;
  if (select count(*) from public.app_requests q where q.teacher_id = me and q.created_at > now() - interval '1 day') >= 10 then
    raise exception '요청은 하루에 10개까지 올릴 수 있어요.';
  end if;
  insert into public.app_requests (teacher_id, category, title, features) values (me, p_category, t, fs) returning app_requests.id into new_id;
  insert into public.app_request_votes (request_id, teacher_id) values (new_id, me);
  return new_id;
end $$;

-- 추천하기·취소: 교사 한 사람이 요청마다 한 번. 내 요청은 추천을 바꿀 수 없다(올릴 때 1개가 들어감). 새 추천 수를 돌려준다
create or replace function public.app_request_vote(p_id uuid, p_on boolean)
returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); owner uuid; st text;
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 추천할 수 있어요.'; end if;
  select q.teacher_id, q.status into owner, st from public.app_requests q where q.id = p_id;
  if owner is null or st = 'hidden' then raise exception '없는 요청이에요. 새로 고침해 주세요.'; end if;
  if owner = me then raise exception '내 요청에는 추천이 이미 들어가 있어요.'; end if;
  if p_on then
    insert into public.app_request_votes (request_id, teacher_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.app_request_votes v where v.request_id = p_id and v.teacher_id = me;
  end if;
  return (select count(*) from public.app_request_votes v where v.request_id = p_id);
end $$;

-- 지우기: 내 요청(추천 모으는 중이고 추천 100개 전) 또는 관리자
create or replace function public.app_request_delete(p_id uuid)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 지울 수 있어요.'; end if;
  delete from public.app_requests q
   where q.id = p_id
     and ((q.teacher_id = (select auth.uid()) and q.status = 'open'
           and (select count(*) from public.app_request_votes v where v.request_id = q.id) < 100)
          or (select private.is_admin()));
  if not found then raise exception '지울 수 없는 요청이에요(내 요청이 아니거나 이미 개발에 반영됐어요).'; end if;
end $$;

-- 상태 바꾸기: 관리자만(open · dev · done · hidden)
create or replace function public.admin_set_app_request_status(p_id uuid, p_status text)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception '관리자만 상태를 바꿀 수 있어요.'; end if;
  if p_status not in ('open', 'dev', 'done', 'hidden') then raise exception '상태 값이 올바르지 않아요.'; end if;
  update public.app_requests q set status = p_status where q.id = p_id;
  if not found then raise exception '없는 요청이에요.'; end if;
end $$;

revoke all on function public.app_requests_list(), public.app_request_create(text, text, text[]), public.app_request_vote(uuid, boolean),
  public.app_request_delete(uuid), public.admin_set_app_request_status(uuid, text) from public, anon;
grant execute on function public.app_requests_list(), public.app_request_create(text, text, text[]), public.app_request_vote(uuid, boolean),
  public.app_request_delete(uuid), public.admin_set_app_request_status(uuid, text) to authenticated;
