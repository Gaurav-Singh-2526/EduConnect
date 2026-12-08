-- EduConnect Day 8-9: Chat System with System Messages
-- Updates public.messages to support nullable sender_id and message type ('user' | 'system')

alter table public.messages
  alter column sender_id drop not null;

alter table public.messages
  add column if not exists type text not null default 'user';

alter table public.messages
  drop constraint if exists messages_type_check;

alter table public.messages
  add constraint messages_type_check check (type in ('user', 'system'));

drop policy if exists "Session participants can send messages" on public.messages;
create policy "Session participants can send messages"
  on public.messages
  for insert
  to authenticated
  with check (
    type = 'user'
    and sender_id = auth.uid()
    and exists (
      select 1
      from public.sessions s
      where s.id = messages.session_id
        and s.status <> 'ended'
        and (s.mentor_id = auth.uid() or s.student_id = auth.uid())
    )
  );
