-- EduConnect MVP Initial Schema
-- Target: Supabase PostgreSQL

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES TABLE
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  role text not null check (role in ('mentor', 'student')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- ============================================================================
-- 2. SESSIONS TABLE
-- ============================================================================
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid references public.profiles(id) on delete set null,
  invite_code varchar(12) unique not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_sessions_mentor_id on public.sessions(mentor_id);
create index if not exists idx_sessions_student_id on public.sessions(student_id);
create index if not exists idx_sessions_invite_code on public.sessions(invite_code);

alter table public.sessions enable row level security;

-- ============================================================================
-- 3. ROW LEVEL SECURITY POLICIES (created after both tables exist)
-- ============================================================================
drop policy if exists "Profiles are viewable by self or session peers" on public.profiles;
create policy "Profiles are viewable by self or session peers"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or exists (
      select 1
      from public.sessions s
      where (s.mentor_id = auth.uid() and s.student_id = profiles.id)
         or (s.student_id = auth.uid() and s.mentor_id = profiles.id)
    )
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Session participants can view their sessions" on public.sessions;
create policy "Session participants can view their sessions"
  on public.sessions
  for select
  to authenticated
  using (
    auth.uid() = mentor_id
    or auth.uid() = student_id
  );

drop policy if exists "Mentors can create sessions" on public.sessions;
create policy "Mentors can create sessions"
  on public.sessions
  for insert
  to authenticated
  with check (
    auth.uid() = mentor_id
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'mentor'
    )
  );

drop policy if exists "Mentors can update their own sessions" on public.sessions;
create policy "Mentors can update their own sessions"
  on public.sessions
  for update
  to authenticated
  using (auth.uid() = mentor_id)
  with check (auth.uid() = mentor_id);

-- ============================================================================
-- 4. SIGNUP TRIGGER: AUTOMATIC PROFILE CREATION
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_role text;
  user_full_name text;
begin
  user_role := coalesce(new.raw_user_meta_data ->> 'role', 'student');

  if user_role not in ('mentor', 'student') then
    raise exception 'Invalid role "%" supplied during signup. Must be mentor or student.', user_role;
  end if;

  user_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    user_full_name,
    user_role
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
