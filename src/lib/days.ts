// Longer place memory: one small summary per Tokyo day. Pure: no React, storage, network or clock.
import { DAY_MS, addDays, analyse, claim, knownAt, startOf, toVisits, tokyoDay, type Stay } from './autopilot';
import { OPEN_MAX, dayReader } from './novelty';

export interface PlaceTime { /** Place key. */ k: string; /** Name. */ n: string; /** Minutes that day. */ m: number }
/** One row of astrocyte_days. There are no coordinates in it. */
export interface DaySummary {
  day: string;
  /** Minutes recorded between 06:00 and 24:00. */
  recorded: number;
  /** null = no reading. */
  novelty: number | null;
  /** Strength of what F1 saw repeat, as known that day. null = too little data. */
  f1: number | null;
  /** What it saw, if it raised a flag. */
  claim: string | null;
  /** Named places, most time first. */
  places: PlaceTime[];
}

/** F1 looks back this far, and so does each summary. */
export const LOOKBACK = 30;
/** Places count as first visits only after this many days of records. */
export const SETTLE = 14;

/** Every day from `from` to `to`. Give it stays from LOOKBACK days before `from`. */
export function summarise(stays: Stay[], from: string, to: string, readAt: number): DaySummary[] {
  if (from > to) return [];
  const read = dayReader(stays, readAt, readAt, from, to);
  const times = new Map<string, Map<string, PlaceTime>>();
  for (const v of toVisits(stays, readAt)) {
    if (!v.named) continue;
    const end = Math.min(v.end, readAt, v.open ? v.start + OPEN_MAX : Infinity);
    for (let d = tokyoDay(v.start); startOf(d) < end; d = addDays(d, 1)) {
      const m = Math.round((Math.min(end, startOf(d) + DAY_MS) - Math.max(v.start, startOf(d))) / 60_000);
      if (m < 5) continue;
      const day = times.get(d) ?? new Map<string, PlaceTime>();
      day.set(v.key, { k: v.key, n: v.name, m: (day.get(v.key)?.m ?? 0) + m });
      times.set(d, day);
    }
  }
  const out: DaySummary[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const n = read(day);
    const end = Math.min(readAt, startOf(day) + DAY_MS - 1), oldest = startOf(day) - LOOKBACK * DAY_MS;
    const a = analyse(knownAt(stays.filter((s) => Date.parse(s.since) >= oldest), end), end);
    out.push({
      day, recorded: n.recorded, novelty: n.value,
      f1: a.enough ? a.strength : null, claim: a.flagged && a.pattern ? claim(a.pattern) : null,
      places: [...(times.get(day)?.values() ?? [])].sort((x, y) => y.m - x.m || (x.k < y.k ? -1 : 1)),
    });
  }
  return out;
}

/** The first and last day of the record, or null when nothing was ever recorded. */
export function span(days: DaySummary[]): { from: string; to: string } | null {
  const has = days.filter((d) => d.recorded > 0 || d.places.length).map((d) => d.day).sort();
  return has.length ? { from: has[0], to: has[has.length - 1] } : null;
}

const same = (name: string) => `n:${name.trim().toLowerCase()}`;
/** Places on the first day they appear. A place that was renamed, or saved again under the same name, is not new. */
export function firstVisits(days: DaySummary[]): Map<string, string[]> {
  const out = new Map<string, string[]>(), seen = new Set<string>();
  const start = span(days)?.from;
  if (!start) return out;
  const settled = addDays(start, SETTLE);
  for (const d of [...days].sort((a, b) => (a.day < b.day ? -1 : 1))) {
    const fresh = d.places.filter((p) => !seen.has(p.k) && !seen.has(same(p.n)));
    for (const p of d.places) { seen.add(p.k); seen.add(same(p.n)); }
    if (fresh.length && d.day >= settled) out.set(d.day, [...new Set(fresh.map((p) => p.n))]);
  }
  return out;
}

export interface PlaceTotal { k: string; name: string; days: number; minutes: number }
/** Places by number of days, then by time, under their latest name. */
export function topPlaces(days: DaySummary[]): PlaceTotal[] {
  const out = new Map<string, PlaceTotal>();
  for (const d of [...days].sort((a, b) => (a.day < b.day ? -1 : 1))) {
    for (const p of d.places) { const t = out.get(p.k); out.set(p.k, { k: p.k, name: p.n, days: (t?.days ?? 0) + 1, minutes: (t?.minutes ?? 0) + p.m }); }
  }
  return [...out.values()].sort((a, b) => b.days - a.days || b.minutes - a.minutes);
}

export const monthOf = (day: string) => day.slice(0, 7);
export const addMonths = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
/** Every day of the month, and how many blanks come before it in a week that starts on Monday. */
export function monthDays(month: string): { blanks: number; days: string[] } {
  const days: string[] = [];
  for (let d = `${month}-01`; monthOf(d) === month; d = addDays(d, 1)) days.push(d);
  return { blanks: (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7, days };
}
