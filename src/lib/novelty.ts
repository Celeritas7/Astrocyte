// Novelty from real stays. Pure: no React, storage, network or clock.
// The share of a day's recorded time spent somewhere you usually weren't at that hour, against the 14 days before.
import { addDays, dayLabel, startOf, toVisits, tokyoDay, type Stay } from './autopilot';

const MIN = 60_000;
const HOUR = 60;
const FROM = 6 * HOUR; // 06:00–24:00, so nights at home don't pull every day towards repetition
const STEP = 10; // minutes
const STEPS = (24 * HOUR - FROM) / STEP;
const NEAR = 30 / STEP; // the same place up to 30 minutes earlier or later counts as the same
export const OPEN_MAX = 12 * HOUR * MIN; // a stay that was never closed: the phone may have gone quiet
export const BACK = 14;
export const MIN_BASE = 5;
/** At least half the day has to be recorded, and never less than this much of it. */
const MIN_RECORDED = 4 * HOUR;

export interface DayNovelty {
  day: string;
  label: string;
  /** 0 = all of it as usual, 1 = none of it. null = no reading. */
  value: number | null;
  why: 'recordings' | 'comparison' | null;
  /** Minutes recorded since 06:00, and how many a reading needs. */
  recorded: number;
  needed: number;
  /** Earlier days it was compared with. */
  base: number;
}
export interface Novelty {
  today: DayNovelty;
  /** 14 days, oldest first, today last. */
  days: DayNovelty[];
  /** Median of the earlier days shown that have a reading. */
  median: number | null;
  /** The last earlier day with a reading. */
  last: DayNovelty | null;
}

/** Reads any day from `from` to `to`, each against the 14 days before it. */
export function dayReader(stays: Stay[], readAt: number, now: number, from: string, to: string): (day: string) => DayNovelty {
  // Per day, the place at each 10-minute step, or null where nothing was recorded. Unnamed stops share one key.
  const places = new Map<string, (string | null)[]>();
  for (let d = addDays(from, -BACK); d <= to; d = addDays(d, 1)) places.set(d, Array(STEPS).fill(null));
  for (const v of toVisits(stays, readAt)) {
    const end = Math.min(v.end, readAt, v.open ? v.start + OPEN_MAX : Infinity);
    for (let d = tokyoDay(v.start); startOf(d) < end; d = addDays(d, 1)) {
      const row = places.get(d);
      if (!row) continue;
      const zero = startOf(d) + FROM * MIN;
      const a = Math.max(0, Math.ceil((v.start - zero) / (STEP * MIN)));
      const b = Math.min(STEPS, Math.ceil((end - zero) / (STEP * MIN)));
      for (let s = a; s < b; s++) row[s] = v.key;
    }
  }

  const recordedOf = (d: string) => places.get(d)!.filter((k) => k != null).length * STEP;
  const neededOf = (d: string) => {
    const passed = Math.min(24 * HOUR - FROM, Math.max(0, (Math.min(readAt, now) - startOf(d)) / MIN - FROM));
    return Math.max(MIN_RECORDED, Math.ceil(passed / 2 / STEP) * STEP);
  };
  const enough = (d: string) => recordedOf(d) >= neededOf(d);

  return (day) => {
    const out = { day, label: dayLabel(day), recorded: recordedOf(day), needed: neededOf(day) };
    const base = Array.from({ length: BACK }, (_, i) => addDays(day, i - BACK)).filter((d) => places.has(d) && enough(d)).map((d) => places.get(d)!);
    const none = (why: DayNovelty['why']) => ({ ...out, base: base.length, value: null, why });
    if (!enough(day)) return none('recordings');
    if (base.length < MIN_BASE) return none('comparison');
    let sum = 0, n = 0;
    places.get(day)!.forEach((key, s) => {
      if (key == null) return;
      let same = 0, known = 0;
      for (const row of base) {
        const near = row.slice(Math.max(0, s - NEAR), s + NEAR + 1);
        if (near.every((k) => k == null)) continue; // not recorded then: neither the same nor different
        known++;
        if (near.includes(key)) same++;
      }
      if (known) { sum += 1 - same / known; n++; }
    });
    return n ? { ...out, base: base.length, value: Math.round((sum / n) * 100) / 100, why: null } : none('comparison');
  };

}

/** `readAt` is when the stays were read, `now` decides which day is today. */
export function novelty(stays: Stay[], readAt: number, now: number): Novelty {
  const today = tokyoDay(now);
  const read = dayReader(stays, readAt, now, addDays(today, 1 - BACK), today);
  const days = Array.from({ length: BACK }, (_, i) => read(addDays(today, i - BACK + 1)));
  const earlier = days.slice(0, -1).filter((d) => d.value != null);
  const v = earlier.map((d) => d.value!).sort((a, b) => a - b);
  const mid = v.length >> 1;
  return {
    today: days[days.length - 1], days,
    median: v.length ? Math.round((v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2) * 100) / 100 : null,
    last: earlier[earlier.length - 1] ?? null,
  };
}

export const duration = (m: number) => (m < HOUR ? `${m} min` : `${Math.floor(m / HOUR)} h${m % HOUR ? ` ${m % HOUR} min` : ''}`);
/** Why today has no reading. */
export const whyNot = (d: DayNovelty) => (d.why === 'recordings'
  ? `${d.recorded ? duration(d.recorded) : 'Nothing'} recorded since 06:00. A reading needs ${duration(d.needed)}.`
  : `${d.base} of the ${BACK} days before have enough recordings. A reading needs ${MIN_BASE}.`);
