-- Applied to the Supabase project "morning-board" on 2026-12-24.
create table public.board_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 80),
  value jsonb check (value is null or octet_length(value::text) <= 8000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

comment on table public.board_data is 'Morning Board sync: one row per user and item (w:<widget id>, prefs, coords). A null value marks a deleted item.';

-- The server sets the time, so devices with wrong clocks can still compare versions.
create function public.board_data_touch() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.clock_timestamp();
  return new;
end $$;
create trigger board_data_touch before insert or update on public.board_data
  for each row execute function public.board_data_touch();
revoke execute on function public.board_data_touch() from public, anon, authenticated;

alter table public.board_data enable row level security;

create policy "Read own board" on public.board_data
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add to own board" on public.board_data
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own board" on public.board_data
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete from own board" on public.board_data
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.board_data from anon;
grant select, insert, update, delete on public.board_data to authenticated;
