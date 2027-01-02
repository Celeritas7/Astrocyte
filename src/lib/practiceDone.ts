// "Practice done" notes from other apps, read through Akatsuki, tick the matching habit for that day.
import { useEffect } from 'react';
import { addEvent, dayKey, markOf, type AutoTick, type Habit, type HabitStore } from './habits';
import { getClient, hasSession } from './supabase';

/** The senders a habit can follow. `app` is the Akatsuki app id; `source`, when set, must match the note's payload.source. */
export const AUTO_SOURCES: (AutoTick & { label: string })[] = [
  { app: 'jlpt', label: 'Japanese study app' },
  { app: 'speak', label: 'Speaking bot' },
];
export const sourceLabel = (a: AutoTick) => AUTO_SOURCES.find((s) => s.app === a.app && (s.source ?? '') === (a.source ?? ''))?.label ?? a.app;

/** One row of rpc astrocyte_done_notes (sql/astrocyte_done_notes_R6.sql). */
export interface DoneNote { seq: number; from_app: string; source: string | null; created_at: string }
const matches = (a: AutoTick, n: DoneNote) => n.from_app === a.app && (!a.source || n.source === a.source);

/** Adds a "done" tap for each note on its own day. A day that already has an outcome or this note is left as it is. */
export function applyNotes(habits: Habit[], notes: DoneNote[]): Habit[] {
  return habits.map((h) => {
    if (!h.auto || h.kind !== 'making') return h;
    let next = h;
    for (const n of notes) {
      if (!matches(h.auto, n) || Number.isNaN(Date.parse(n.created_at))) continue;
      const day = dayKey(new Date(n.created_at)), id = `ak-${n.seq}`;
      if (next.entries[day]?.events?.some((e) => e.id === id)) continue;
      if (!['none', 'logged'].includes(markOf(next, day))) continue;
      next = addEvent(next, day, { id, at: new Date(n.created_at).toISOString(), kind: 'done', by: sourceLabel(h.auto) });
    }
    return next;
  });
}

let last = 0;
/** Reads the last two weeks of notes when a habit follows a sender and you are signed in. Quiet when the SQL (R6) has not been run yet. */
export function usePracticeDone(store: HabitStore) {
  const follows = store.data.habits.some((h) => h.auto);
  useEffect(() => {
    if (!follows || store.blocked || !hasSession() || Date.now() - last < 5 * 60e3) return;
    last = Date.now();
    let live = true;
    (async () => {
      try {
        const sb = await getClient();
        const since = new Date(Date.now() - 14 * 864e5).toISOString();
        const { data, error } = await sb.rpc('astrocyte_done_notes', { p_since: since });
        if (error || !live || !Array.isArray(data) || !data.length) return;
        store.setData((d) => { const habits = applyNotes(d.habits, data as DoneNote[]); return habits.every((h, i) => h === d.habits[i]) ? d : { ...d, habits }; });
      } catch { /* offline, or the view is not there yet */ }
    })();
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follows, store.blocked]);
}
