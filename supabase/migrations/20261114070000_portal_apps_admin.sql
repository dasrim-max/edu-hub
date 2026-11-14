-- 6단계(포털): 앱 레지스트리 확장과 관리자 기능
--  * apps: 아이콘 색·한 줄 설명 추가, 분류를 4가지로 확장(학습용 앱·학습용 게임·학급 운영·업무)
--  * 관리자가 교사 목록(인증 메일 포함)을 보고 상태(정상·정지)를 바꿀 수 있는 함수

alter table public.apps
  add column if not exists color text,          -- 아이콘 배경색 (#rrggbb). 비우면 포털이 slug로 색을 정한다
  add column if not exists description text;    -- 아이콘에 마우스를 올리면 보이는 한 줄 설명

alter table public.apps drop constraint if exists apps_category_check;
alter table public.apps add constraint apps_category_check
  check (category in ('learning', 'game', 'classroom', 'work'));
alter table public.apps add constraint apps_color_check
  check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
alter table public.apps add constraint apps_slug_check
  check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$');
alter table public.apps add constraint apps_url_check
  check (url ~ '^/[^\s]*$' or url ~ '^https://[^\s]+$');

-- 교사 목록(관리자 전용): 프로필 + 인증 메일. 함수 안에서 관리자 여부를 직접 검사한다
create or replace function public.admin_list_teachers()
returns table (id uuid, display_name text, role text, teacher_status text, email text,
               verified_by text, verified_at timestamptz, created_at timestamptz, student_count bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.role, p.teacher_status, e.email, e.verified_by, e.verified_at, p.created_at,
         (select count(*) from public.students s where s.teacher_id = p.id)
  from public.profiles p
  left join public.teacher_emails e on e.user_id = p.id
  where (select private.is_admin())
  order by p.created_at desc
$$;
revoke all on function public.admin_list_teachers() from public, anon;
grant execute on function public.admin_list_teachers() to authenticated;

-- 교사 상태 변경(관리자 전용): verified ↔ suspended 만. 자기 자신과 다른 관리자는 바꿀 수 없다
create or replace function public.admin_set_teacher_status(target uuid, new_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if new_status not in ('verified', 'suspended') then raise exception 'bad_status'; end if;
  if target = (select auth.uid()) then raise exception 'cannot_change_self'; end if;
  update public.profiles set teacher_status = new_status
   where id = target and role <> 'admin' and teacher_status in ('verified', 'suspended');
  if not found then raise exception 'not_found'; end if;
end $$;
revoke all on function public.admin_set_teacher_status(uuid, text) from public, anon;
grant execute on function public.admin_set_teacher_status(uuid, text) to authenticated;

-- 샘플 앱에 색·설명을 채운다(목록에는 여전히 비활성)
update public.apps set color = '#7c8aa5', description = '공통 모듈 시험용 앱' where slug = 'sample';
