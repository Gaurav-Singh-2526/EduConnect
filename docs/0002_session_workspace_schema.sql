-- EduConnect MVP Session Workspace Additions
-- Tables: public.messages, public.code_snapshots

-- ============================================================================
-- 1. MESSAGES TABLE
-- ============================================================================
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_session_created
  on public.messages(session_id, created_at asc);

alter table public.messages enable row level security;

drop policy if exists "Session participants can read messages" on public.messages;
create policy "Session participants can read messages"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = messages.session_id
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );

drop policy if exists "Session participants can send messages" on public.messages;
create policy "Session participants can send messages"
  on public.messages
  for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1
      from public.sessions s
      where s.id = messages.session_id
        and s.status <> 'ended'
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );

-- ============================================================================
-- 2. CODE SNAPSHOTS TABLE
-- ============================================================================
create table if not exists public.code_snapshots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid unique not null references public.sessions(id) on delete cascade,
  language varchar(32) not null default 'javascript'
    check (language in ('javascript', 'typescript', 'python', 'cpp', 'java', 'html', 'css')),
  code_content text not null default E'// Start coding together...\n',
  updated_at timestamptz not null default now()
);

alter table public.code_snapshots enable row level security;

drop policy if exists "Session participants can read code snapshots" on public.code_snapshots;
create policy "Session participants can read code snapshots"
  on public.code_snapshots
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = code_snapshots.session_id
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );

drop policy if exists "Session participants can insert code snapshots" on public.code_snapshots;
create policy "Session participants can insert code snapshots"
  on public.code_snapshots
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.sessions s
      where s.id = code_snapshots.session_id
        and s.status <> 'ended'
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );

drop policy if exists "Session participants can update code snapshots" on public.code_snapshots;
create policy "Session participants can update code snapshots"
  on public.code_snapshots
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = code_snapshots.session_id
        and s.status <> 'ended'
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.sessions s
      where s.id = code_snapshots.session_id
        and s.status <> 'ended'
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );
