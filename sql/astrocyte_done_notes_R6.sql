-- Astrocyte R6 · "practice done" notes for habits that tick themselves. Run once in Supabase → SQL Editor. Safe to run again.
--
-- What it does: lets Astrocyte read, for the signed-in person only, when another app sent a
-- session.completed note through Akatsuki (today: the Japanese study app, R020 → Roadmap).
-- It returns four fields and nothing else: the note's number, the sending app, the payload's
-- "source" and when it arrived. No task ids, words, scores or other payload fields leave the hub.
-- It writes nothing, changes no table, and does not mark any Akatsuki row as read, so Roadmap
-- still receives every note exactly as before.
--
-- Until this has been run, Astrocyte simply never auto-ticks; tapping Done works as always.

create or replace function public.astrocyte_done_notes(p_since timestamptz)
returns table (seq bigint, from_app text, source text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.seq, r.from_app, left(r.payload->>'source', 100), r.created_at
    from public.akatsuki_requests r
   where r.user_id = (select auth.uid())
     and r.kind = 'session.completed'
     and r.created_at >= greatest(p_since, now() - interval '60 days')
   order by r.seq
   limit 500
$$;
revoke all on function public.astrocyte_done_notes(timestamptz) from public, anon;
grant execute on function public.astrocyte_done_notes(timestamptz) to authenticated;

-- Check (while signed in to the SQL editor as yourself this returns nothing, since auth.uid() is empty there):
-- select * from public.astrocyte_done_notes(now() - interval '14 days');
