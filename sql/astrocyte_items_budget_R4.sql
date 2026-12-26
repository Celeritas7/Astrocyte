-- Astrocyte R4 · the explore budget. Run once in Supabase → SQL Editor, after R1. Safe to run again.
-- astrocyte_items accepted five kinds of rows. This adds a sixth, 'budget'. No row, policy or other table changes.
-- It includes what R3 did, so R3 does not need to be run again.

alter table public.astrocyte_items
  drop constraint if exists astrocyte_items_kind_check,
  add constraint astrocyte_items_kind_check check (kind in ('habit', 'entry', 'event', 'log', 'flag', 'budget'));

-- Check: should return one row, with budget = true, flags = true, rls = true and policies = 3.
select c.relname, pg_get_constraintdef(k.oid) like '%budget%' as budget, pg_get_constraintdef(k.oid) like '%flag%' as flags, c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
  from pg_class c join pg_constraint k on k.conrelid = c.oid and k.conname = 'astrocyte_items_kind_check'
 where c.oid = 'public.astrocyte_items'::regclass;
