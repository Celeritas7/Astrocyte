-- Astrocyte R2 · longer place memory. Run once in Supabase → SQL Editor, before merging the PR. Safe to run again.
-- Adds one table and one view. It changes no Akatsuki table and copies nothing: the app fills the table itself, once.

-- One summary per Tokyo day. There is no column for a coordinate.
create table if not exists public.astrocyte_days (
  user_id  uuid         not null default auth.uid() references auth.users (id) on delete cascade,
  day      date         not null,
  recorded int          not null check (recorded between 0 and 1080),       -- minutes recorded, 06:00–24:00
  novelty  numeric(3,2) check (novelty between 0 and 1),                    -- null = no reading
  f1       numeric(3,2) check (f1 between 0 and 1),                         -- strength of the repeat; null = too little data
  claim    text         check (length(claim) <= 500),                       -- what F1 saw repeat, if it raised a flag
  places   jsonb        not null default '[]' check (jsonb_typeof(places) = 'array' and pg_column_size(places) < 32768),
                                                                            -- [{k: place key, n: name, m: minutes}]
  primary key (user_id, day)
);
comment on table public.astrocyte_days is 'Astrocyte: one summary per day, private to each account. No coordinates.';

alter table public.astrocyte_days enable row level security;
revoke all on public.astrocyte_days from anon, authenticated;
grant select, insert, update on public.astrocyte_days to authenticated;

drop policy if exists astrocyte_days_read on public.astrocyte_days;
create policy astrocyte_days_read on public.astrocyte_days
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists astrocyte_days_add on public.astrocyte_days;
create policy astrocyte_days_add on public.astrocyte_days
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists astrocyte_days_change on public.astrocyte_days;
create policy astrocyte_days_change on public.astrocyte_days
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Your own stays, older than the 30 days of akatsuki_visits_recent too. Times and names only, no coordinates.
-- security_invoker: Akatsuki's own row-level security decides what is visible, so each account sees only its own.
create or replace view public.astrocyte_stays with (security_invoker = on) as
select v.device, v.since, v.until, v.place_id, p.label as place_label, p.class, n.label as anchor_label, v.source_app
  from public.akatsuki_visits v
  left join public.akatsuki_anchors n on n.user_id = v.user_id and n.id = v.anchor_id
  left join public.akatsuki_places  p on p.user_id = v.user_id and p.id = v.place_id
 where v.merged_into is null;
revoke all on public.astrocyte_stays from anon, authenticated;
grant select on public.astrocyte_stays to authenticated;

notify pgrst, 'reload schema';

-- Check: should return one row: rls = true, policies = 3, view_uses_your_access = true, coordinate_columns = 0.
select (select relrowsecurity from pg_class where oid = 'public.astrocyte_days'::regclass) as rls,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'astrocyte_days') as policies,
       (select 'security_invoker=on' = any (reloptions) from pg_class where oid = 'public.astrocyte_stays'::regclass) as view_uses_your_access,
       (select count(*) from information_schema.columns where table_schema = 'public'
         and table_name in ('astrocyte_days', 'astrocyte_stays') and column_name in ('lat', 'lng', 'latitude', 'longitude')) as coordinate_columns;
