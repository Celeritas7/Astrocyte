-- Astrocyte R1 · habit and log sync. Run once in Supabase → SQL Editor. Safe to run again.
-- One table, private to each account. It adds nothing to, and reads nothing from, any other app's tables.
-- One row per habit, per day's outcome, per one-tap event and per Log entry, so two devices merge row by row.

create table if not exists public.astrocyte_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('habit', 'entry', 'event', 'log')),
  id         text        not null check (length(id) between 1 and 2100),
  data       jsonb       check (data is null or pg_column_size(data) < 65536),
  deleted    boolean     not null default false,  -- a removed item stays as an empty row, so other devices remove it too
  updated_at timestamptz not null default now(),  -- always the server's clock, see the trigger
  primary key (user_id, kind, id),
  check (deleted = (data is null))
);
create index if not exists astrocyte_items_changed on public.astrocyte_items (user_id, updated_at);

create or replace function public.astrocyte_items_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists astrocyte_items_stamp on public.astrocyte_items;
create trigger astrocyte_items_stamp before insert or update on public.astrocyte_items
  for each row execute function public.astrocyte_items_stamp();

alter table public.astrocyte_items enable row level security;
revoke all on public.astrocyte_items from anon, authenticated;
grant select, insert, update on public.astrocyte_items to authenticated;

drop policy if exists astrocyte_items_read on public.astrocyte_items;
create policy astrocyte_items_read on public.astrocyte_items
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists astrocyte_items_add on public.astrocyte_items;
create policy astrocyte_items_add on public.astrocyte_items
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists astrocyte_items_change on public.astrocyte_items;
create policy astrocyte_items_change on public.astrocyte_items
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';

-- Check: should return one row, with rls = true and policies = 3.
select c.relname, c.relrowsecurity as rls, (select count(*) from pg_policies p where p.tablename = c.relname) as policies
  from pg_class c where c.oid = 'public.astrocyte_items'::regclass;
