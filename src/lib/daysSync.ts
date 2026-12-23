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
/** Raise this when a fix changes how days are measured: every saved day is then worked out again, once per browser. */
export const RULES = 2;

export interface Change { day: string; before: DaySummary; after: DaySummary }
export interface DaysResult { days: DaySummary[]; /** Saved days whose numbers a recompute changed. */ changed: Change[] }

const sorted = (m: Map<string, DaySummary>) => [...m.values()].sort((a, b) => (a.day < b.day ? -1 : 1));

/**
 * Saves every finished day that is missing or has changed, and returns all summaries.
 * With nothing saved yet it starts at the oldest stay: that is the one-time backfill.
 * `recompute` works out every day again and overwrites it. One row per day, so nothing is doubled.
 */
export async function syncDays(remote: DaysRemote, now: number, recompute = false): Promise<DaysResult> {
  const saved = new Map((await remote.saved()).map((d) => [d.day, d]));
  const yesterday = addDays(tokyoDay(now), -1);
  const last = [...saved.keys()].sort().pop();
  // Resumes after an interrupted backfill, or after weeks without opening the app.
  let from = last && !recompute ? [addDays(last, 1), addDays(yesterday, 1 - RECHECK)].sort()[0] : null;
  const stays = await remote.stays(from && new Date(startOf(from) - (LOOKBACK + 1) * DAY_MS).toISOString());
  if (!from) {
    if (!stays.length) return { days: sorted(saved), changed: [] };
    from = tokyoDay(Math.min(...stays.map((s) => Date.parse(s.since))));
  } else {
    // Not before the first day already saved.
    const first = [...saved.keys()].sort()[0];
    if (from < first) from = first;
  }
  const changed: Change[] = [];
  const write = summarise(stays, from, yesterday, now).filter((d) => {
    const old = saved.get(d.day);
    if (!old) return true;
    // Never replace a recorded day with an empty one: the stays may be gone, the memory stays.
    if (old.recorded > 0 && d.recorded === 0) return false;
    const differs = hash(old) !== hash(d);
    if (differs && recompute) changed.push({ day: d.day, before: old, after: d });
    return differs || recompute;
  });
  for (let i = 0; i < write.length; i += CHUNK) await remote.save(write.slice(i, i + CHUNK));
  for (const d of write) saved.set(d.day, d);
  return { days: sorted(saved), changed };
}
