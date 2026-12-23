// Fills astrocyte_days. The caller passes in the reads and writes, so this can be tested without a server.
import { DAY_MS, addDays, startOf, tokyoDay, type Stay } from './autopilot';
import { LOOKBACK, summarise, type DaySummary } from './days';
import { hash } from './sync';

export interface DaysRemote {
  /** Every saved summary. */
  saved: () => Promise<DaySummary[]>;
  /** Own stays that began at or after `since`, or all of them. */
  stays: (since: string | null) => Promise<Stay[]>;
  /** Insert or replace, oldest first. */
  save: (days: DaySummary[]) => Promise<void>;
}
/** Recent days are worked out again, because a phone can deliver its recordings days late. */
const RECHECK = 30;
const CHUNK = 200;

/**
 * Saves every finished day that is missing or has changed, and returns all summaries.
 * With nothing saved yet it starts at the oldest stay: that is the one-time backfill.
 */
export async function syncDays(remote: DaysRemote, now: number): Promise<DaySummary[]> {
  const saved = new Map((await remote.saved()).map((d) => [d.day, d]));
  const yesterday = addDays(tokyoDay(now), -1);
  const last = [...saved.keys()].sort().pop();
  // Resumes after an interrupted backfill, or after weeks without opening the app.
  let from = last ? [addDays(last, 1), addDays(yesterday, 1 - RECHECK)].sort()[0] : null;
  const stays = await remote.stays(from && new Date(startOf(from) - (LOOKBACK + 1) * DAY_MS).toISOString());
  if (!from) {
    if (!stays.length) return [];
    from = tokyoDay(Math.min(...stays.map((s) => Date.parse(s.since))));
  } else {
    // Not before the first day already saved.
    const first = [...saved.keys()].sort()[0];
    if (from < first) from = first;
  }
  const changed = summarise(stays, from, yesterday, now).filter((d) => {
    const old = saved.get(d.day);
    // Never replace a recorded day with an empty one: the stays may be gone, the memory stays.
    return !old || (hash(old) !== hash(d) && !(old.recorded > 0 && d.recorded === 0));
  });
  for (let i = 0; i < changed.length; i += CHUNK) await remote.save(changed.slice(i, i + CHUNK));
  for (const d of changed) saved.set(d.day, d);
  return [...saved.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}
