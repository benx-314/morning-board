-- Applied to the Supabase project "morning-board" on 2026-12-11.
create table public.checklist_log (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  task text not null check (char_length(task) between 1 and 200),
  done boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, day, task)
);

comment on table public.checklist_log is 'Morning Board daily checklist: one row per user, day and task.';

alter table public.checklist_log enable row level security;

create policy "Read own checklist log" on public.checklist_log
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add to own checklist log" on public.checklist_log
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own checklist log" on public.checklist_log
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete from own checklist log" on public.checklist_log
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.checklist_log from anon;
grant select, insert, update, delete on public.checklist_log to authenticated;
