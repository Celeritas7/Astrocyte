-- Astrocyte R5 · Around you, Prompts and daily suggestions. Run once in Supabase → SQL Editor, after R1. Safe to run again.
-- astrocyte_items accepted six kinds of rows. This adds three: 'around', 'prompt' and 'break'. No row, policy or other table changes.
-- It includes what R3 and R4 did, so they do not need to be run again. Do not run R3 or R4 after this one.

alter table public.astrocyte_items
  drop constraint if exists astrocyte_items_kind_check,
  add constraint astrocyte_items_kind_check check (kind in ('habit', 'entry', 'event', 'log', 'flag', 'budget', 'around', 'prompt', 'break'));

-- Check: should return one row, with new_kinds = true, old_kinds = true, rls = true and policies = 3.
select c.relname,
       pg_get_constraintdef(k.oid) like all (array['%around%', '%prompt%', '%break%']) as new_kinds,
       pg_get_constraintdef(k.oid) like all (array['%habit%', '%entry%', '%event%', '%log%', '%flag%', '%budget%']) as old_kinds,
       c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
  from pg_class c join pg_constraint k on k.conrelid = c.oid and k.conname = 'astrocyte_items_kind_check'
 where c.oid = 'public.astrocyte_items'::regclass;
