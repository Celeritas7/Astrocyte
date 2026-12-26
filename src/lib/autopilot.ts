// F1 Autopilot, read from real stays. Pure: no React, storage, network or clock.
// It describes what repeated. It never says whether that is good or bad.
import type { Evidence, Flag, RouteDay, Trajectory } from '../types';
import { THRESHOLD } from './chart';

/** One row of akatsuki_visits_recent. There are no coordinates in it. */
export interface Stay {
  /** Missing in copies saved by older versions. */
  device?: string | null;
  since: string;
  until: string | null;
  dur?: string | null;
  place_id: string | null;
  place_label: string | null;
  class: string | null;
  anchor_label: string | null;
  source_app: string | null;
}

export const UNNAMED = 'unnamed stop';
export const MIN_DAYS = 7;
const MIN = 60_000;
const DAY = 1440 * MIN;
export const DAY_MS = DAY;
const TOKYO = 9 * 60 * MIN; // Japan has no daylight saving
const MIN_STAY = 5 * MIN;
const MERGE_GAP = 30 * MIN; // the same place either side of a short gap is one stay
const SILENT = 12 * 60 * MIN; // back at the same place within this, with nothing in between: the phone was quiet, not a new arrival
const SILENT_DAY = 2 * 60 * MIN; // the most of that silence that may fall between 06:00 and 24:00: longer could hide a trip
const MAX_TRIP = 6 * 60 * MIN; // longer than this between two places is not one route
const WINDOW = 40; // minutes: leaving within ±20
const ROUTE_DAYS = 7;
const ROUTE_MIN = 4;
const MAX_INTERIOR = 10;
export const SHORT_STOP = 15; // minutes: up to this long, a stop on the way is a pause, not part of the route

/** YYYY-MM-DD in Asia/Tokyo. */
export const tokyoDay = (ms: number) => new Date(ms + TOKYO).toISOString().slice(0, 10);
const minuteOf = (ms: number) => Math.floor((ms + TOKYO) / MIN) % 1440;
export const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`) - TOKYO;
export const addDays = (day: string, n: number) => tokyoDay(startOf(day) + n * DAY);
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const isWeekday = (day: string) => weekday(day) % 6 !== 0;
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayLabel = (day: string) => `${NAMES[weekday(day)]} ${Number(day.slice(8))}`;
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export interface Visit { key: string; name: string; named: boolean; cls: string | null; start: number; end: number; open: boolean; /** The whole stay, when a shorter one splits it. */ from: number; to: number; /** Set by joinSilent: the phone was quiet before this, so its start is not an arrival. */ resumed?: boolean }
export interface DayPlaces { day: string; places: Visit[] }

/**
 * Stays in order, short ones dropped, repeats of the same place merged.
 * Two devices can overlap. The place that started last counts; when it ends first, the longer stay goes on.
 */
export function toVisits(stays: Stay[], now: number): Visit[] {
  const rows = stays
    .map((s) => ({ s, start: Date.parse(s.since), until: s.until ? Date.parse(s.until) : null }))
    .filter((r) => Number.isFinite(r.start) && r.start <= now && (r.until == null || Number.isFinite(r.until)))
    .sort((a, b) => a.start - b.start);
  const out: Visit[] = [];
  const paused: Visit[] = []; // longer stays with a shorter one inside, the latest on top
  /** Up to `t`, fill the time after a shorter stay with the longer one around it. */
  const resume = (t: number) => {
    while (paused.length && out[out.length - 1].end < t) {
      const v = paused.pop()!, from = out[out.length - 1].end;
      if (v.end - from >= MIN_STAY) out.push({ ...v, start: from });
    }
  };
  rows.forEach(({ s, start, until }, i) => {
    // An open stay runs to now, but never past the next stay on the same device or a full day (the phone may have gone quiet).
    const next = until == null ? rows.slice(i + 1).find((r) => r.s.device === s.device)?.start : undefined;
    const end = until ?? Math.max(start, Math.min(now, next ?? now, start + DAY));
    if (end - start < MIN_STAY) return;
    resume(start);
    const label = s.place_label?.trim() || s.anchor_label?.trim() || '';
    const key = s.place_id ? `p:${s.place_id}` : label ? `a:${label}` : '?';
    const prev = out[out.length - 1];
    if (prev && prev.key === key && start - prev.end <= MERGE_GAP) {
      if (end >= prev.end) { prev.end = prev.to = end; prev.open = until == null; }
      return;
    }
    if (prev && prev.end > start) {
      if (prev.end > end) paused.push({ ...prev });
      prev.end = start; prev.open = false;
    }
    out.push({ key, name: label || UNNAMED, named: label !== '', cls: s.class, start, end, open: until == null, from: start, to: end });
  });
  resume(Infinity);
  return out;
}

/** How much of a stretch falls between 06:00 and 24:00 in Tokyo. */
function daytime(from: number, to: number): number {
  let sum = 0;
  for (let d = tokyoDay(from); startOf(d) < to; d = addDays(d, 1)) sum += Math.max(0, Math.min(to, startOf(d) + DAY) - Math.max(from, startOf(d) + 6 * 60 * MIN));
  return sum;
}
/**
 * For arrivals and routes only: a stay the server split while the phone was silent is one stay again.
 * After a long daytime silence a trip may be missing, so the parts stay apart; when the second one began is then unknown.
 * The silent time itself stays unrecorded, so minutes and novelty use the separate parts. Unnamed stops may be different places and stay apart.
 */
export function joinSilent(visits: Visit[]): Visit[] {
  const out: Visit[] = [];
  for (const v of visits) {
    const prev = out[out.length - 1];
    if (!prev || v.key === '?' || prev.key !== v.key || v.start - prev.end > SILENT) out.push(v);
    else if (daytime(prev.end, v.start) > SILENT_DAY) out.push({ ...v, resumed: true });
    else out[out.length - 1] = { ...prev, end: v.end, to: v.to, open: v.open };
  }
  return out;
}

/** The places of each Tokyo day, in order. A stay over midnight belongs to both days. */
export function groupByDay(visits: Visit[]): DayPlaces[] {
  const days = new Map<string, Visit[]>();
  for (const v of visits) {
    for (let d = tokyoDay(v.start); startOf(d) < v.end; d = addDays(d, 1)) {
      const from = startOf(d);
      if (Math.min(v.end, from + DAY) - Math.max(v.start, from) < MIN_STAY) continue;
      days.set(d, [...(days.get(d) ?? []), v]);
    }
  }
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, places]) => ({ day, places }));
}

interface Timed { day: string; minute: number }
/** The 40-minute window holding the most days. It may run over midnight. Each day counts once. */
function busiestWindow(times: Timed[]): Timed[] {
  let best: Timed[] = [];
  let bestSpread = Infinity;
  for (const from of times) {
    const offset = (t: Timed) => (t.minute - from.minute + 1440) % 1440;
    const seen = new Map<string, Timed>();
    for (const t of [...times].sort((a, b) => offset(a) - offset(b))) if (offset(t) <= WINDOW && !seen.has(t.day)) seen.set(t.day, t);
    const hit = [...seen.values()];
    const spread = Math.max(...hit.map(offset));
    if (hit.length > best.length || (hit.length === best.length && spread < bestSpread)) { best = hit; bestSpread = spread; }
  }
  return best; // ordered from the earliest time in the window to the latest
}
const range = (hits: Timed[]) => {
  const a = clock(hits[0].minute), b = clock(hits[hits.length - 1].minute);
  return a === b ? a : `${a}–${b}`;
};

interface Trip { key: string; stops: Visit[]; short: number; day: string; minute: number }
const isShort = (v: Visit) => v.to - v.from <= SHORT_STOP * MIN;
/**
 * Every run of stops between two different, identified places, dated by when it left.
 * With `skipShort`, short stops on the way are counted but don't make it another route.
 */
function trips(visits: Visit[], skipShort: boolean): Trip[] {
  const out: Trip[] = [];
  visits.forEach((from, i) => {
    if (from.key === '?' || from.open || (skipShort && isShort(from))) return;
    for (let j = i + 1; j < visits.length && j - i - 1 <= MAX_INTERIOR; j++) {
      const to = visits[j];
      if (to.key === from.key || to.start - from.end > MAX_TRIP) break;
      if (to.key === '?' || visits.slice(i + 1, j).some((v) => v.key === to.key)) continue;
      // A short stop can't be where a trip ends, unless the day is still there.
      if (skipShort && isShort(to) && !to.open) continue;
      const between = visits.slice(i + 1, j);
      const kept = skipShort ? between.filter((v) => !isShort(v)) : between;
      const stops = [from, ...kept, to];
      out.push({ key: stops.map((v) => v.key).join('>'), stops, short: between.length - kept.length, day: tokyoDay(from.end), minute: minuteOf(from.end) });
    }
  });
  return out;
}

export interface Pattern {
  kind: 'route' | 'place';
  id: string;
  stops: string[];
  toHome: boolean;
  matched: number;
  sampled: number;
  window: string;
  strength: number;
  unnamedStops: number;
  /** Same start, end and window, but the short stops on the way were not the same. */
  stopsDiffer: boolean;
  evidence: Extract<Evidence, { kind: 'route' }>;
}

function findRoute(visits: Visit[], sampled: Set<string>, today: string, skipShort: boolean): Pattern | null {
  const recent: string[] = [];
  for (let d = today; recent.length < ROUTE_DAYS; d = addDays(d, -1)) if (isWeekday(d)) recent.unshift(d);
  const byKey = new Map<string, Trip[]>();
  for (const t of trips(visits, skipShort)) if (recent.includes(t.day)) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);

  let best: { trips: Trip[]; hits: Timed[] } | null = null;
  for (const list of byKey.values()) {
    const hits = busiestWindow(list);
    const longer = list[0].stops.length - (best?.trips[0].stops.length ?? 0);
    if (!best || hits.length > best.hits.length || (hits.length === best.hits.length && longer > 0)) best = { trips: list, hits };
  }
  if (!best) return null;

  const { hits } = best;
  const stops = best.trips[0].stops;
  const at = new Map(hits.map((h) => [h.day, h.minute]));
  const tripOn = (d: string) => best!.trips.find((t) => t.day === d && t.minute === at.get(d));
  // Today isn't over, so it only counts once the route has happened.
  const window = recent.filter((d) => d !== today || at.has(d));
  const withData = window.filter((d) => sampled.has(d) || at.has(d));
  const days: RouteDay[] = window.map((d) => {
    if (at.has(d)) return { day: dayLabel(d), time: clock(at.get(d)!), ...(skipShort ? { short: tripOn(d)?.short ?? 0 } : {}) };
    const other = best!.trips.find((t) => t.day === d);
    return { day: dayLabel(d), time: null, note: other ? `${skipShort ? '' : 'same stops, '}left ${clock(other.minute)}` : sampled.has(d) ? 'other stops' : 'no data' };
  });
  return {
    kind: 'route', stopsDiffer: skipShort, id: (skipShort ? '~' : '') + best.trips[0].key, stops: stops.map((s) => s.name), toHome: stops[stops.length - 1].cls === 'home',
    matched: hits.length, sampled: withData.length, window: range(hits),
    strength: Math.min(1, hits.length * (THRESHOLD / ROUTE_MIN)), // the 4th repeat reaches the threshold
    unnamedStops: stops.filter((s) => !s.named).length,
    evidence: { kind: 'route', title: 'Evidence · route trace', range: `${days[0].day} – ${days[days.length - 1].day}`, stops: stops.map((s) => s.name), days },
  };
}

/** "Same stops" when they match as often as the trip itself does, otherwise the trip without its short stops. */
function chooseRoute(visits: Visit[], sampled: Set<string>, today: string): Pattern | null {
  const same = findRoute(visits, sampled, today, false);
  const trip = findRoute(visits, sampled, today, true);
  if (!same || !trip) return same ?? trip;
  // A stop without a name can't be shown to be the same one, so it doesn't earn "same stops" over an equal trip.
  return trip.matched > same.matched || (trip.matched === same.matched && same.unnamedStops > trip.unnamedStops) ? trip : same;
}

/** Same place, same arrival window, on more than half of the days with data. Home, office and transit are left out. */
function findPlace(visits: Visit[], days: string[], today: string): Pattern | null {
  const byKey = new Map<string, { name: string; times: Timed[] }>();
  for (const v of visits) {
    if (!v.named || v.resumed || ['home', 'office', 'transit'].includes(v.cls ?? '')) continue;
    const e = byKey.get(v.key) ?? { name: v.name, times: [] };
    e.times.push({ day: tokyoDay(v.start), minute: minuteOf(v.start) });
    byKey.set(v.key, e);
  }
  let best: { key: string; name: string; hits: Timed[] } | null = null;
  for (const [key, e] of byKey) {
    const hits = busiestWindow(e.times);
    if (!best || hits.length > best.hits.length) best = { key, name: e.name, hits };
  }
  if (!best) return null;
  const at = new Map(best.hits.map((h) => [h.day, h.minute]));
  const counted = days.filter((d) => d !== today || at.has(d));
  if (at.size * 2 <= counted.length) return null;
  const shown = counted.slice(-ROUTE_DAYS);
  return {
    kind: 'place', stopsDiffer: false, id: best.key, stops: [best.name], toHome: false, matched: at.size, sampled: counted.length,
    window: range(best.hits), strength: at.size / counted.length, unnamedStops: 0,
    evidence: {
      kind: 'route', title: 'Evidence · arrivals', range: `${dayLabel(shown[0])} – ${dayLabel(shown[shown.length - 1])}`, stops: [best.name],
      days: shown.map((d) => (at.has(d) ? { day: dayLabel(d), time: clock(at.get(d)!) } : { day: dayLabel(d), time: null, note: 'not in this window' })),
    },
  };
}

export interface Autopilot {
  enough: boolean;
  days: number;
  strength: number;
  confidence: number;
  flagged: boolean;
  /** The stronger of the two. */
  pattern: Pattern | null;
  route: Pattern | null;
  samePlace: Pattern | null;
  /** Named places first seen in the last 7 days. null until there are 14 days to compare with. */
  newPlaces: string[] | null;
}

export function analyse(stays: Stay[], now: number): Autopilot {
  const visits = toVisits(stays, now);
  const byDay = groupByDay(visits);
  const days = byDay.map((d) => d.day);
  const n = days.length;
  const today = tokyoDay(now);
  if (n < MIN_DAYS) return { enough: false, days: n, strength: 0, confidence: 0, flagged: false, pattern: null, route: null, samePlace: null, newPlaces: null };

  const whole = joinSilent(visits);
  const route = chooseRoute(whole, new Set(days), today);
  const samePlace = findPlace(whole, days, today);
  const pattern = samePlace && samePlace.strength > (route?.strength ?? 0) ? samePlace : route;
  const strength = pattern?.strength ?? 0;
  // 7 days 0.64, 14 days 0.78, 28 days 0.88. A stop without a name may not be the same stop each day.
  const confidence = n / (n + 4) - (pattern?.unnamedStops ? 0.1 : 0);

  let newPlaces: string[] | null = null;
  const weekAgo = addDays(today, -6);
  if (days[0] <= addDays(weekAgo, -7)) {
    const first = new Map<string, Visit>();
    for (const v of visits) if (v.named && !first.has(v.key)) first.set(v.key, v);
    newPlaces = [...first.values()].filter((v) => tokyoDay(v.start) >= weekAgo).map((v) => v.name);
  }
  // Rounded first, so what is shown and what decides are the same number.
  const s = Math.round(strength * 100) / 100, c = Math.round(confidence * 100) / 100;
  return { enough: true, days: n, strength: s, confidence: c, flagged: s >= THRESHOLD && c >= THRESHOLD, pattern, route, samePlace, newPlaces };
}

export const claim = (p: Pattern) => `${p.stopsDiffer ? p.stops.join(' → ') : p.kind === 'route' ? 'Same stops' : 'Same place'}, same window, ${p.matched} of ${plural(p.sampled, 'day')}`;

/** Stable per pattern, so a challenge stays attached to it. Far above the sample flag numbers. */
function flagId(id: string) {
  let h = 0;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return 1_000_000 + h;
}

export function toFlag(a: Autopilot): Flag | null {
  const p = a.pattern;
  if (!a.flagged || !p) return null;
  return {
    id: flagId(p.id), dim: 'F1', dimName: 'Autopilot', live: true, status: 'open', statusLabel: 'Open',
    claim: claim(p),
    summary: p.stopsDiffer ? `Left ${p.window} · short stops not compared` : p.kind === 'route' ? `Left ${p.window} · ${p.stops.join(' → ')}` : `Arrived ${p.window} · ${p.stops[0]}`,
    confidence: a.confidence, confidenceLabel: 'Confidence',
    sampleNote: `${plural(a.days, 'day')} of stays · strength ${a.strength.toFixed(2)}`,
    caveat: p.unnamedStops ? `${plural(p.unnamedStops, 'stop')} on this route ${p.unnamedStops === 1 ? 'has' : 'have'} no name, so it may not be the same place each day. Confidence is lowered by 0.10.`
      : p.stopsDiffer ? `Stops of ${SHORT_STOP} minutes or less on the way are left out, because they were not shown to be the same each day. +1 means one such stop that day.` : undefined,
    evidence: p.evidence,
  };
}

/** Only what was known at `at`: later stays are dropped, a running stay is still open. */
export const knownAt = (stays: Stay[], at: number) => stays.filter((s) => Date.parse(s.since) <= at).map((s) => (s.until && Date.parse(s.until) > at ? { ...s, until: null } : s));

/** F1's own line on the Self-model: the same reading, repeated for each past day. */
export function toTrajectory(stays: Stay[], now: number): Trajectory | null {
  const today = tokyoDay(now);
  const series: { day: string; a: Autopilot }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = addDays(today, -i);
    const at = Math.min(now, startOf(day) + DAY - 1);
    const a = analyse(knownAt(stays, at), at);
    if (a.enough) series.push({ day, a });
  }
  const last = series[series.length - 1];
  if (!last) return null;
  const band = (a: Autopilot) => (1 - a.confidence) / 2;
  return {
    dim: 'F1', name: 'Autopilot', meta: `${series.length} D · DAILY · your stays`, source: 'location', estimable: true,
    points: series.map(({ a }) => ({ v: a.strength, lo: Math.max(0, a.strength - band(a)), hi: Math.min(1, a.strength + band(a)) })),
    now: last.a.strength, band: `±${band(last.a).toFixed(2)}`,
    axis: [dayLabel(series[0].day), 'today'], axisNote: 'band = 1 − confidence',
  };
}

/** Optional ideas. Only shown when the user has switched them on. */
export function ideas(p: Pattern): string[] {
  const to = p.stops[p.stops.length - 1];
  if (p.kind === 'place') return [`Try somewhere other than ${to} once this week`, `Go to ${to} at a different time once this week`];
  return [
    p.toHome ? 'Try a different street home once this week' : `Try a different street to ${to} once this week`,
    'Leave half an hour earlier or later once this week',
    'Add one stop you have not been to before this week',
  ];
}
/** Monday of the current Tokyo week. A dismissed idea stays away until the next one. */
export const weekOf = (ms: number) => { const d = tokyoDay(ms); return addDays(d, -((weekday(d) + 6) % 7)); };
