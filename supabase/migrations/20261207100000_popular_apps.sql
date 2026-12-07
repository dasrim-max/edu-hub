-- 인기 앱: 쌤허브 교사 전체의 앱 사용을 앱별 "교사 수"로만 모아 보여 준다(누가 썼는지는 돌려주지 않음).
--   now_teachers : 지금 사용 중인 교사 수 = 최근 1시간 안에 그 앱을 연 교사 + 진행 중인 수업 흐름의 지금 단계가 그 앱인 교사
--                  (진행 중 표시가 2시간 넘게 그대로인 수업은 끝내지 않은 것으로 보고 세지 않는다)
--   week_teachers: 최근 7일 동안 그 앱을 연 교사 수
--   한 교사가 여러 번 열어도 1명. 인증된 교사만 부를 수 있다.
create index if not exists app_launches_time_idx on public.app_launches (launched_at desc);

create or replace function public.popular_apps()
returns table (app_slug text, now_teachers bigint, week_teachers bigint)
language sql stable security definer set search_path = '' as $$
  with now_use as (
    select l.app_slug, l.teacher_id
      from public.app_launches l
     where l.launched_at > now() - interval '1 hour'
    union
    select s.app_slug, f.teacher_id
      from public.lesson_flows f
      join public.lesson_flow_steps s on s.flow_id = f.id and s.position = f.current_step
     where f.is_live and f.updated_at > now() - interval '2 hours'
  ), now_n as (
    select n.app_slug, count(distinct n.teacher_id) as n from now_use n group by n.app_slug
  ), week_n as (
    select l.app_slug, count(distinct l.teacher_id) as n
      from public.app_launches l
     where l.launched_at > now() - interval '7 days'
     group by l.app_slug
  )
  select app_slug, coalesce(now_n.n, 0), coalesce(week_n.n, 0)
    from now_n full join week_n using (app_slug)
   where (select private.is_verified_teacher())
$$;
revoke all on function public.popular_apps() from public, anon;
grant execute on function public.popular_apps() to authenticated;
