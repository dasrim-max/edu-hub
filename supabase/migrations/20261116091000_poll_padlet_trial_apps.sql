-- 수업 흐름 시험용 작은 앱 두 개: 설문(poll)·보드(padlet).
-- 교사는 자기 것만 다룬다(RLS). 학생은 DB를 직접 쓰지 못하고 서버 함수(poll-student, padlet-student)를 거친다.

create table public.poll_polls (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 200),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  created_at timestamptz not null default now()
);
create index poll_polls_teacher_idx on public.poll_polls (teacher_id, created_at desc);

create table public.poll_votes (
  poll_id uuid not null references public.poll_polls(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  choice smallint not null check (choice between 0 and 5),
  updated_at timestamptz not null default now(),
  primary key (poll_id, student_id)
);

create table public.padlet_boards (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index padlet_boards_teacher_idx on public.padlet_boards (teacher_id, created_at desc);

create table public.padlet_posts (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.padlet_boards(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  author_name text not null check (char_length(author_name) between 1 and 50),
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index padlet_posts_board_idx on public.padlet_posts (board_id, created_at);

alter table public.poll_polls    enable row level security;
alter table public.poll_votes    enable row level security;
alter table public.padlet_boards enable row level security;
alter table public.padlet_posts  enable row level security;
revoke all on public.poll_polls, public.poll_votes, public.padlet_boards, public.padlet_posts from anon, authenticated;

grant select, delete on public.poll_polls to authenticated;
grant insert (teacher_id, question, options) on public.poll_polls to authenticated;
grant select on public.poll_votes to authenticated;                 -- 교사는 결과를 읽기만 한다
grant select, delete on public.padlet_boards to authenticated;
grant insert (teacher_id, title) on public.padlet_boards to authenticated;
grant select, delete on public.padlet_posts to authenticated;       -- 교사는 글을 읽고 지울 수 있다

create policy poll_polls_owner on public.poll_polls for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()));
create policy poll_votes_owner_read on public.poll_votes for select to authenticated
  using ((select private.is_verified_teacher())
    and exists (select 1 from public.poll_polls p where p.id = poll_id and p.teacher_id = (select auth.uid())));
create policy padlet_boards_owner on public.padlet_boards for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()));
create policy padlet_posts_owner_read on public.padlet_posts for select to authenticated
  using ((select private.is_verified_teacher())
    and exists (select 1 from public.padlet_boards b where b.id = board_id and b.teacher_id = (select auth.uid())));
create policy padlet_posts_owner_delete on public.padlet_posts for delete to authenticated
  using ((select private.is_verified_teacher())
    and exists (select 1 from public.padlet_boards b where b.id = board_id and b.teacher_id = (select auth.uid())));

-- 화면이 배포되기 전에는 포털 목록에 보이지 않게 비활성으로 등록한다(관리자 화면에서 켠다)
insert into public.apps (slug, name, url, icon, category, sort_order, is_active, color, description) values
  ('poll',   '설문', '/poll/',   '📊', 'learning', 10, false, '#2bb673', '질문 하나에 학생이 고르고 결과를 바로 확인'),
  ('padlet', '보드', '/padlet/', '📝', 'learning', 11, false, '#f2a93b', '학생이 짧은 글을 붙이는 보드')
on conflict (slug) do nothing;
