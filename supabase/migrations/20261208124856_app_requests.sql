-- 앱 요청 게시판(화면 /requests.html, 시안 /shared/ui/request-b3.html): 가입(인증)한 교사가 요청하고 추천한다.
--   종류 kind: new 새 앱 제안(추천 100개면 개발 반영) · improve 기존 앱 고치기(앱을 고르고, 추천 30개면 반영)
--              · bug 오류 신고(앱을 고르고, 추천 없음, 쓴 교사와 관리자만 봄)
--   분류 category(새 앱만): lesson 수업용 · study 학습용 · game 게임용 · class 학급 운영. 고치기·오류는 고른 앱(app_slug)의 분류를 화면이 씀
--   상태 status: open 추천 모으는 중(오류: 접수됨) · check 확인 중(오류만) · dev 개발 중 · done 완료(오류: 고쳤어요) · hidden 숨김(관리자만 봄)
--   "개발 반영" 은 추천이 목표(100 / 30) 이상이거나 dev/done.
--   요청한 교사는 돌려주지 않는다(내 요청인지만 mine 으로). 교사가 탈퇴하면 그 교사의 요청·추천도 함께 지워진다. 앱이 지워지면 그 앱의 요청도 지워진다.
--   오류 신고 글에 학생 개인정보를 적지 않게 화면에서 안내한다(서버에 학생 실명을 두지 않는 규칙).
--   표는 직접 읽고 쓰지 못하게 막고(RLS, 정책 없음), 아래 함수로만 쓴다.
create table public.app_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'new' check (kind in ('new', 'improve', 'bug')),
  app_slug text references public.apps(slug) on delete cascade on update cascade,
  category text check (category in ('lesson', 'study', 'game', 'class')),
  title text not null check (char_length(title) between 1 and 40),
  features text[] not null default '{}' check (cardinality(features) <= 5),
  device text check (device in ('pc', 'tablet', 'phone', 'board')),
  status text not null default 'open' check (status in ('open', 'check', 'dev', 'done', 'hidden')),
  created_at timestamptz not null default now(),
  check ((kind = 'new') = (app_slug is null)),
  check ((kind = 'new') = (category is not null)),
  check ((kind = 'bug') = (device is not null))
);
create index app_requests_teacher_idx on public.app_requests (teacher_id);
create index app_requests_app_idx on public.app_requests (app_slug);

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

-- 목록: 숨김은 관리자만, 오류 신고는 쓴 교사와 관리자만. 추천 수·내가 추천했는지·내 요청인지
create or replace function public.app_requests_list()
returns table (id uuid, kind text, app_slug text, category text, title text, features text[], device text, status text,
               created_at timestamptz, votes bigint, voted boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, q.kind, q.app_slug, q.category, q.title, q.features, q.device, q.status, q.created_at,
         (select count(*) from public.app_request_votes v where v.request_id = q.id),
         exists (select 1 from public.app_request_votes v where v.request_id = q.id and v.teacher_id = (select auth.uid())),
         q.teacher_id = (select auth.uid())
    from public.app_requests q
   where (select private.is_verified_teacher())
     and ((q.status <> 'hidden' and (q.kind <> 'bug' or q.teacher_id = (select auth.uid()))) or (select private.is_admin()))
$$;

-- 요청 쓰기. 하루 10개까지(세 종류 합쳐). 새 앱·고치기는 내 추천 1개가 먼저 들어간다
--   new: 앱 이름 30자 · 분류 · 기능 1~5줄(한 줄 60자)
--   improve: 앱 · 요청 제목 30자 · 원하는 것 1~5줄(한 줄 60자)
--   bug: 앱 · 무엇이 안 되나요 40자 · 자세히 0~1개(300자) · 쓴 기기
create or replace function public.app_request_create(p_kind text, p_title text, p_category text, p_features text[], p_app text, p_device text)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text := btrim(coalesce(p_title, ''));
  fs text[];
  new_id uuid;
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 요청할 수 있어요.'; end if;
  if p_kind is null or p_kind not in ('new', 'improve', 'bug') then raise exception '요청 종류가 올바르지 않아요.'; end if;
  select coalesce(array_agg(f order by o), '{}') into fs
    from (select btrim(x) f, o from unnest(coalesce(p_features, '{}')) with ordinality u(x, o)) s where f <> '';
  if p_kind = 'new' then
    if t = '' or char_length(t) > 30 then raise exception '앱 이름은 1~30자로 적어 주세요.'; end if;
    if p_category is null or p_category not in ('lesson', 'study', 'game', 'class') then raise exception '분류를 골라 주세요.'; end if;
  else
    if p_app is null or not exists (select 1 from public.apps a where a.slug = p_app and a.is_active) then raise exception '앱을 골라 주세요.'; end if;
    if p_kind = 'improve' and (t = '' or char_length(t) > 30) then raise exception '요청 제목은 1~30자로 적어 주세요.'; end if;
    if p_kind = 'bug' and (t = '' or char_length(t) > 40) then raise exception '무엇이 안 되는지 1~40자로 적어 주세요.'; end if;
  end if;
  if p_kind = 'bug' then
    if p_device is null or p_device not in ('pc', 'tablet', 'phone', 'board') then raise exception '쓴 기기를 골라 주세요.'; end if;
    if cardinality(fs) > 1 then fs := array[array_to_string(fs, ' ')]; end if;
    if exists (select 1 from unnest(fs) f where char_length(f) > 300) then raise exception '자세히는 300자까지 적어 주세요.'; end if;
  else
    if cardinality(fs) = 0 then raise exception '내용을 한 줄 이상 적어 주세요.'; end if;
    if cardinality(fs) > 5 then raise exception '5줄까지 적을 수 있어요.'; end if;
    if exists (select 1 from unnest(fs) f where char_length(f) > 60) then raise exception '한 줄은 60자까지 적어 주세요.'; end if;
  end if;
  if (select count(*) from public.app_requests q where q.teacher_id = me and q.created_at > now() - interval '1 day') >= 10 then
    raise exception '요청은 하루에 10개까지 올릴 수 있어요.';
  end if;
  insert into public.app_requests (teacher_id, kind, app_slug, category, title, features, device)
  values (me, p_kind, case when p_kind = 'new' then null else p_app end, case when p_kind = 'new' then p_category end, t, fs,
          case when p_kind = 'bug' then p_device end)
  returning app_requests.id into new_id;
  if p_kind <> 'bug' then insert into public.app_request_votes (request_id, teacher_id) values (new_id, me); end if;
  return new_id;
end $$;

-- 추천하기·취소: 교사 한 사람이 요청마다 한 번. 내 요청·오류 신고는 추천할 수 없다. 새 추천 수를 돌려준다
create or replace function public.app_request_vote(p_id uuid, p_on boolean)
returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); owner uuid; st text; k text;
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 추천할 수 있어요.'; end if;
  select q.teacher_id, q.status, q.kind into owner, st, k from public.app_requests q where q.id = p_id;
  if owner is null or st = 'hidden' or (k = 'bug' and owner <> me) then raise exception '없는 요청이에요. 새로 고침해 주세요.'; end if;
  if k = 'bug' then raise exception '오류 신고는 추천하지 않아요.'; end if;
  if owner = me then raise exception '내 요청에는 추천이 이미 들어가 있어요.'; end if;
  if p_on then
    insert into public.app_request_votes (request_id, teacher_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.app_request_votes v where v.request_id = p_id and v.teacher_id = me;
  end if;
  return (select count(*) from public.app_request_votes v where v.request_id = p_id);
end $$;

-- 지우기: 내 요청(추천 모으는 중·접수됨이고, 새 앱 100개·고치기 30개 추천 전) 또는 관리자
create or replace function public.app_request_delete(p_id uuid)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select private.is_verified_teacher()) then raise exception '교사 인증을 마친 선생님만 지울 수 있어요.'; end if;
  delete from public.app_requests q
   where q.id = p_id
     and ((q.teacher_id = (select auth.uid()) and q.status = 'open'
           and (select count(*) from public.app_request_votes v where v.request_id = q.id)
               < case q.kind when 'new' then 100 when 'improve' then 30 else 2147483647 end)
          or (select private.is_admin()));
  if not found then raise exception '지울 수 없는 요청이에요(내 요청이 아니거나 이미 개발에 반영됐어요).'; end if;
end $$;

-- 상태 바꾸기: 관리자만. 새 앱·고치기 open·dev·done·hidden / 오류 신고 open(접수됨)·check(확인 중)·done(고쳤어요)·hidden
create or replace function public.admin_set_app_request_status(p_id uuid, p_status text)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare k text;
begin
  if not (select private.is_admin()) then raise exception '관리자만 상태를 바꿀 수 있어요.'; end if;
  select q.kind into k from public.app_requests q where q.id = p_id;
  if k is null then raise exception '없는 요청이에요.'; end if;
  if p_status is null or p_status not in ('open', 'done', 'hidden', case when k = 'bug' then 'check' else 'dev' end) then
    raise exception '상태 값이 올바르지 않아요.';
  end if;
  update public.app_requests q set status = p_status where q.id = p_id;
end $$;

revoke all on function public.app_requests_list(), public.app_request_create(text, text, text, text[], text, text), public.app_request_vote(uuid, boolean),
  public.app_request_delete(uuid), public.admin_set_app_request_status(uuid, text) from public, anon;
grant execute on function public.app_requests_list(), public.app_request_create(text, text, text, text[], text, text), public.app_request_vote(uuid, boolean),
  public.app_request_delete(uuid), public.admin_set_app_request_status(uuid, text) to authenticated;
