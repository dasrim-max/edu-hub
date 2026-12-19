-- 문제 꾸러미(설계: docs/문제-꾸러미-설계.md, 운영 교사 확인 2026-12-19). 다른 교과 문제 세트를 선생님이 만들거나 파일에서 가져와 모아 두고,
-- 게임 앱이 설정 패널에서 골라 쓴다. AI 는 쓰지 않는다. 학생 정보는 없다(선생님이 만든 문제만).
--   quiz_sets        세트(이름·교과·학년·공개 범위 나만/우리 학교/쌤허브 전체·가져온 문제 표시·저작권 확인 시각)
--   quiz_items       문제(단답·객관식·OX, 세트마다 100개까지). 저장은 quiz_set_save 로 한 번에 바꾼다(검사는 DB 가)
--   quiz_set_reports 공개 세트 저작권 알리기(관리자만 읽음)
-- 공개 세트의 만든 사람은 "○○초 선생님"(별명 학교면 별명)으로만 보인다 — 교사 이름 없음.

-- ------------------------------------------------------------------
-- 1. 표
-- ------------------------------------------------------------------
create table public.quiz_sets (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  subject text not null default 'etc' check (subject in ('kor', 'math', 'soc', 'sci', 'eng', 'etc')),
  grade smallint check (grade is null or grade between 1 and 6),
  visibility text not null default 'private' check (visibility in ('private', 'school', 'public')),
  origin text not null default 'own' check (origin in ('own', 'imported')),   -- imported = 다른 사이트·다른 선생님의 공개 세트를 가져옴 → 다시 공개 못 함
  source_note text check (source_note is null or char_length(source_note) <= 100),
  public_checked_at timestamptz,   -- 공개할 때 저작권 확인 체크를 한 시각
  item_count smallint not null default 0 check (item_count between 0 and 100),
  copied_from uuid references public.quiz_sets(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = 'private' or (origin = 'own' and public_checked_at is not null))
);
create index quiz_sets_teacher_idx on public.quiz_sets (teacher_id, updated_at desc);
create index quiz_sets_shared_idx on public.quiz_sets (visibility, updated_at desc) where visibility <> 'private';

create table public.quiz_items (
  set_id uuid not null references public.quiz_sets(id) on delete cascade,
  pos smallint not null check (pos between 0 and 99),
  kind text not null check (kind in ('short', 'choice', 'ox')),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 300),
  choices text[] check (choices is null or (array_length(choices, 1) between 2 and 5)),
  answers text[] not null check (array_length(answers, 1) between 1 and 10),
  primary key (set_id, pos),
  check ((kind = 'choice') = (choices is not null))
);

create table public.quiz_set_reports (
  id bigint generated always as identity primary key,
  set_id uuid not null references public.quiz_sets(id) on delete cascade,
  reporter uuid not null references public.profiles(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  unique (set_id, reporter)
);

-- ------------------------------------------------------------------
-- 2. 읽기 권한: 내 세트 + 범위에 맞는 공개 세트(인증 교사만). 쓰기는 아래 함수만(지우기는 내 세트만)
-- ------------------------------------------------------------------
/** 이 세트를 읽을 수 있나: 내 것이거나, 우리 학교(같은 나이스 학교 코드) 공개, 쌤허브 전체 공개 */
create or replace function private.quiz_set_readable(p_set uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select private.is_verified_teacher()) and exists (
    select 1 from public.quiz_sets s
     where s.id = p_set and (
       s.teacher_id = (select auth.uid())
       or s.visibility = 'public'
       or (s.visibility = 'school' and exists (
             select 1 from public.profiles a, public.profiles b
              where a.id = s.teacher_id and b.id = (select auth.uid()) and a.school_code is not null and a.school_code = b.school_code))))
$$;

alter table public.quiz_sets enable row level security;
alter table public.quiz_items enable row level security;
alter table public.quiz_set_reports enable row level security;
revoke all on public.quiz_sets, public.quiz_items, public.quiz_set_reports from anon, authenticated;
grant select, delete on public.quiz_sets to authenticated;
grant select on public.quiz_items to authenticated;
create policy quiz_sets_read on public.quiz_sets for select to authenticated using (private.quiz_set_readable(id));
create policy quiz_sets_delete on public.quiz_sets for delete to authenticated using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()));
create policy quiz_items_read on public.quiz_items for select to authenticated using (private.quiz_set_readable(set_id));

-- ------------------------------------------------------------------
-- 3. 함수(교사)
-- ------------------------------------------------------------------
/** 세트 저장(새로 만들기: p_id null). 문제는 통째로 바꾼다. p_items = [{ kind, prompt, choices?, answers }] 최대 100개. → 세트 id */
create or replace function public.quiz_set_save(p_id uuid, p_title text, p_subject text, p_grade smallint, p_items jsonb, p_origin text default 'own', p_source text default null)
  returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); sid uuid := p_id; it jsonb; i int := 0; k text; ch text[]; an text[];
begin
  if not (select private.is_verified_teacher()) then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 100 then raise exception '문제는 100개까지 넣을 수 있어요' using errcode = '22023'; end if;
  if sid is null then
    insert into public.quiz_sets (teacher_id, title, subject, grade, origin, source_note)
    values (me, btrim(p_title), coalesce(p_subject, 'etc'), p_grade, case when p_origin = 'imported' then 'imported' else 'own' end, nullif(btrim(coalesce(p_source, '')), ''))
    returning id into sid;
  else
    -- 가져온 문제를 더해 저장하면 세트 전체가 "가져온 문제"가 되고 공개가 내려간다(한번 가져온 문제는 되돌리지 않음)
    update public.quiz_sets set title = btrim(p_title), subject = coalesce(p_subject, 'etc'), grade = p_grade, updated_at = now(),
      source_note = coalesce(nullif(btrim(coalesce(p_source, '')), ''), source_note),
      origin = case when p_origin = 'imported' then 'imported' else origin end,
      visibility = case when p_origin = 'imported' then 'private' else visibility end,
      public_checked_at = case when p_origin = 'imported' then null else public_checked_at end
     where id = sid and teacher_id = me;
    if not found then raise exception '내 세트만 고칠 수 있어요' using errcode = '42501'; end if;
    delete from public.quiz_items where set_id = sid;
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    k := it ->> 'kind';
    ch := case when k = 'choice' then array(select btrim(x) from jsonb_array_elements_text(it -> 'choices') x where btrim(x) <> '') end;
    an := array(select btrim(x) from jsonb_array_elements_text(coalesce(it -> 'answers', '[]')) x where btrim(x) <> '');
    if k not in ('short', 'choice', 'ox') then raise exception '%번 문제의 종류가 올바르지 않아요', i + 1 using errcode = '22023'; end if;
    if k = 'ox' and (array_length(an, 1) <> 1 or an[1] not in ('O', 'X')) then raise exception '%번 OX 문제의 정답은 O 또는 X 예요', i + 1 using errcode = '22023'; end if;
    if k = 'choice' and (array_length(an, 1) <> 1 or not (an[1] = any (ch))) then raise exception '%번 객관식 문제의 정답이 보기에 없어요', i + 1 using errcode = '22023'; end if;
    if exists (select 1 from unnest(coalesce(an, '{}') || coalesce(ch, '{}')) x where char_length(x) > 60) then raise exception '%번 문제의 보기·정답은 60자까지예요', i + 1 using errcode = '22023'; end if;
    insert into public.quiz_items (set_id, pos, kind, prompt, choices, answers) values (sid, i, k, btrim(it ->> 'prompt'), ch, an);
    i := i + 1;
  end loop;
  update public.quiz_sets set item_count = i where id = sid;
  return sid;
end $$;
revoke all on function public.quiz_set_save(uuid, text, text, smallint, jsonb, text, text) from public, anon;
grant execute on function public.quiz_set_save(uuid, text, text, smallint, jsonb, text, text) to authenticated;

/** 공개 범위 바꾸기. 나만이 아닌 범위는 직접 만든 세트 + 저작권 확인 체크가 있어야 */
create or replace function public.quiz_set_share(p_id uuid, p_visibility text, p_checked boolean, p_source text default null)
  returns text language plpgsql security definer set search_path = '' as $$
declare s public.quiz_sets;
begin
  if not (select private.is_verified_teacher()) then raise exception '권한이 없어요' using errcode = '42501'; end if;
  select * into s from public.quiz_sets where id = p_id and teacher_id = (select auth.uid());
  if not found then raise exception '내 세트만 바꿀 수 있어요' using errcode = '42501'; end if;
  if p_visibility not in ('private', 'school', 'public') then raise exception '공개 범위가 올바르지 않아요' using errcode = '22023'; end if;
  if p_visibility <> 'private' then
    if s.origin <> 'own' then raise exception '가져온 문제는 공개할 수 없어요' using errcode = '23514'; end if;
    if not coalesce(p_checked, false) then raise exception '저작권 확인에 체크해 주세요' using errcode = '23514'; end if;
    if s.item_count = 0 then raise exception '문제가 없는 세트는 공개할 수 없어요' using errcode = '23514'; end if;
    if p_visibility = 'school' and (select school_code from public.profiles where id = s.teacher_id) is null then
      raise exception '우리 학교 공개는 내 정보에서 소속 학교를 먼저 등록해 주세요' using errcode = '23514'; end if;
  end if;
  update public.quiz_sets set visibility = p_visibility, updated_at = now(),
    public_checked_at = case when p_visibility = 'private' then null else now() end,
    source_note = coalesce(nullif(btrim(coalesce(p_source, '')), ''), source_note)
   where id = p_id;
  return p_visibility;
end $$;
revoke all on function public.quiz_set_share(uuid, text, boolean, text) from public, anon;
grant execute on function public.quiz_set_share(uuid, text, boolean, text) to authenticated;

/** 공개 세트를 내 세트로 복사(가져온 문제로 표시 → 다시 공개 못 함). → 새 세트 id */
create or replace function public.quiz_set_copy(p_id uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare s public.quiz_sets; nid uuid; who text;
begin
  if not private.quiz_set_readable(p_id) then raise exception '가져올 수 없는 세트예요' using errcode = '42501'; end if;
  select * into s from public.quiz_sets where id = p_id;
  if s.teacher_id = (select auth.uid()) then who := s.source_note;
  else who := '쌤허브 ' || coalesce(private.quiz_author_label(s.teacher_id), '선생님'); end if;
  insert into public.quiz_sets (teacher_id, title, subject, grade, origin, source_note, item_count, copied_from)
  values ((select auth.uid()), left(s.title, 60), s.subject, s.grade,
          case when s.teacher_id = (select auth.uid()) then s.origin else 'imported' end, left(who, 100), s.item_count, s.id)
  returning id into nid;
  insert into public.quiz_items (set_id, pos, kind, prompt, choices, answers)
  select nid, pos, kind, prompt, choices, answers from public.quiz_items where set_id = p_id;
  return nid;
end $$;
revoke all on function public.quiz_set_copy(uuid) from public, anon;
grant execute on function public.quiz_set_copy(uuid) to authenticated;

/** 만든 사람 표시: "○○초등학교 선생님" 또는 별명 학교 "△△ 학교 선생님", 학교 미등록이면 null */
create or replace function private.quiz_author_label(p_teacher uuid) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce(sa.alias, p.school_name) || ' 선생님'
    from public.profiles p left join public.school_aliases sa on sa.school_code = p.school_code
   where p.id = p_teacher and p.school_code is not null
$$;

/** 공개 세트 목록(우리 학교 / 쌤허브 전체): 만든 사람은 학교 이름표만 */
create or replace function public.quiz_sets_shared(p_scope text, p_query text default null)
  returns table (id uuid, title text, subject text, grade smallint, item_count smallint, author text, mine boolean, updated_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.subject, s.grade, s.item_count,
         coalesce(private.quiz_author_label(s.teacher_id), '선생님'), s.teacher_id = (select auth.uid()), s.updated_at
    from public.quiz_sets s
   where (select private.is_verified_teacher())
     and s.visibility = case when p_scope = 'school' then 'school' else 'public' end
     and private.quiz_set_readable(s.id)
     and (p_query is null or btrim(p_query) = '' or s.title ilike '%' || replace(replace(btrim(p_query), '%', ''), '_', '') || '%')
   order by s.updated_at desc
   limit 100
$$;
revoke all on function public.quiz_sets_shared(text, text) from public, anon;
grant execute on function public.quiz_sets_shared(text, text) to authenticated;

/** 저작권 문제 알리기(공개 세트, 남의 세트만, 한 사람 한 번) */
create or replace function public.quiz_set_report(p_id uuid, p_reason text default null) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not private.quiz_set_readable(p_id) then raise exception '알릴 수 없는 세트예요' using errcode = '42501'; end if;
  if exists (select 1 from public.quiz_sets where id = p_id and (teacher_id = (select auth.uid()) or visibility = 'private')) then
    raise exception '다른 선생님의 공개 세트만 알릴 수 있어요' using errcode = '23514'; end if;
  insert into public.quiz_set_reports (set_id, reporter, reason) values (p_id, (select auth.uid()), left(nullif(btrim(coalesce(p_reason, '')), ''), 200))
  on conflict (set_id, reporter) do update set reason = excluded.reason, created_at = now();
end $$;
revoke all on function public.quiz_set_report(uuid, text) from public, anon;
grant execute on function public.quiz_set_report(uuid, text) to authenticated;

-- ------------------------------------------------------------------
-- 4. 관리자: 알림 목록, 공개 내리기(만든 선생님의 "나만"으로)
-- ------------------------------------------------------------------
create or replace function public.admin_quiz_reports() returns table (set_id uuid, title text, visibility text, author text, reports bigint, reasons text[], last_at timestamptz)
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select s.id, s.title, s.visibility, coalesce(private.quiz_author_label(s.teacher_id), '선생님'), count(r.id),
                      array_remove(array_agg(r.reason order by r.created_at desc), null), max(r.created_at)
    from public.quiz_set_reports r join public.quiz_sets s on s.id = r.set_id
   group by s.id order by max(r.created_at) desc limit 100;
end $$;
revoke all on function public.admin_quiz_reports() from public, anon;
grant execute on function public.admin_quiz_reports() to authenticated;

create or replace function public.admin_quiz_set_unshare(p_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.quiz_sets set visibility = 'private', public_checked_at = null, updated_at = now() where id = p_id;
  delete from public.quiz_set_reports where set_id = p_id;
end $$;
revoke all on function public.admin_quiz_set_unshare(uuid) from public, anon;
grant execute on function public.admin_quiz_set_unshare(uuid) to authenticated;

/** 알림 지우기(문제가 없다고 본 경우, 공개는 그대로) */
create or replace function public.admin_quiz_report_clear(p_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.quiz_set_reports where set_id = p_id;
end $$;
revoke all on function public.admin_quiz_report_clear(uuid) from public, anon;
grant execute on function public.admin_quiz_report_clear(uuid) to authenticated;
