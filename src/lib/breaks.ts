// Break the pattern: one small suggestion a day. Kept on this device, and synced. What was done also goes to the explore budget.
import { UNNAMED, type Pattern } from './autopilot';
import { load } from './store';

export const BREAKS_KEY = 'astrocyte.breaks.v1';
export interface Break { id: string; text: string; /** Monday to Friday only. */ weekday?: boolean }
/** Ids are saved, so keep them when the wording changes. */
export const BREAKS: Break[] = [
  { id: 'train', text: 'Take a different train or bus than usual', weekday: true },
  { id: 'early', text: 'Leave an hour earlier and sit in a cafe on the way', weekday: true },
  { id: 'stop', text: 'Get off one stop early and walk the rest', weekday: true },
  { id: 'lunch', text: 'Eat lunch somewhere you have not been', weekday: true },
  { id: 'seat', text: 'Sit in a different place than you usually do' },
  { id: 'street', text: 'Walk down a street you have never used' },
  { id: 'hand', text: 'Brush your teeth with the other hand' },
  { id: 'eathand', text: 'Eat one meal with the other hand' },
  { id: 'write', text: 'Write three lines with the other hand' },
  { id: 'touch', text: 'Find something in your bag by touch alone' },
  { id: 'dark', text: 'Cross a room you know slowly with the lights off' },
  { id: 'order', text: 'Do your morning steps in a different order' },
  { id: 'dish', text: 'Order something you have never tried' },
  { id: 'cook', text: 'Cook with one ingredient you have never used' },
  { id: 'music', text: 'Listen to music from a country you know little about' },
  { id: 'quiet', text: 'Make one trip without headphones or phone' },
  { id: 'talk', text: 'Ask someone a question you have never asked them' },
  { id: 'shelf', text: 'Read two pages from a shelf you never visit' },
  { id: 'map', text: 'Find your way somewhere without the map' },
  { id: 'game', text: 'Play a game you have not played before' },
  { id: 'look', text: 'Notice five things on a familiar way that you never noticed' },
  { id: 'photo', text: 'Take a photo of something ordinary from a strange angle' },
  { id: 'word', text: 'Learn one new word and use it today' },
  { id: 'floor', text: 'Work or read somewhere other than your usual spot' },
];
export const ROUTE = 'route-';
/** The repeated route or place, turned into something for today. */
export function routeBreaks(p: Pattern | null): Break[] {
  if (!p) return [];
  const last = p.stops[p.stops.length - 1], to = last === UNNAMED ? 'the usual place' : last;
  if (p.kind === 'place') return [{ id: `${ROUTE}place`, text: `Go somewhere other than ${to} today` }, { id: `${ROUTE}time`, text: `Go to ${to} at a different time today` }];
  return [{ id: `${ROUTE}street`, text: p.toHome ? 'Take a different way home today' : `Take a different way to ${to} today` }, { id: `${ROUTE}new`, text: `Stop somewhere new on the way ${p.toHome ? 'home' : `to ${to}`}` }];
}

export interface Day { /** Passed over with "Another one". */ turned: string[]; /** What was answered, and the words it had then. */ id?: string; text?: string; state?: 'done' | 'skip' }
export interface Breaks { user?: string; on: boolean; own: Break[]; /** Suggestions switched off. */ off: string[]; days: Record<string, Day> }

const KEEP = 60, REST = 14, ROUTE_REST = 3;
const DAY = /^\d{4}-\d\d-\d\d$/;
const before = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); };
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
/** Anything damaged becomes a default instead of an error. */
export function readBreaks(x: unknown = load<unknown>(BREAKS_KEY, null)): Breaks {
  const b = (x && typeof x === 'object' ? x : {}) as Partial<Breaks>, days: Record<string, Day> = {};
  for (const [k, v] of Object.entries(b.days && typeof b.days === 'object' ? b.days : {})) {
    if (!DAY.test(k) || !v || typeof v !== 'object') continue;
    const said = (v.state === 'done' || v.state === 'skip') && typeof v.id === 'string' && typeof v.text === 'string';
    days[k] = { turned: strings(v.turned), ...(said ? { id: v.id, text: v.text, state: v.state } : {}) };
  }
  return {
    ...(typeof b.user === 'string' ? { user: b.user } : {}), on: b.on !== false, off: strings(b.off), days,
    own: Array.isArray(b.own) ? b.own.filter((o) => !!o && typeof o.id === 'string' && typeof o.text === 'string').map((o) => ({ id: o.id, text: o.text })) : [],
  };
}
/** Always from storage, so another tab is not overwritten. null = this browser did not save it. */
export function changeBreaks(f: (b: Breaks) => Breaks, user: string | null, today: string): Breaks | null {
  const next = f(readBreaks()), from = before(today, KEEP);
  next.days = Object.fromEntries(Object.entries(next.days).filter(([d]) => d >= from));
  try { localStorage.setItem(BREAKS_KEY, JSON.stringify(user ? { ...next, user } : next)); } catch { return null; }
  window.dispatchEvent(new Event('astrocyte:changed'));
  return next;
}

/** A fixed shuffle for each day, so the suggestion stays the same until it is answered. */
function rank(day: string, id: string) { let h = 2166136261; for (const c of `${day}|${id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; }
/** Today's suggestion, or null when every one is switched off. */
export function pick(b: Breaks, day: string, pattern: Pattern | null): Break | null {
  const d = b.days[day], turned = d?.turned ?? [];
  if (d?.state) return { id: d.id!, text: d.text! };
  const since = (n: number) => Object.entries(b.days).filter(([k, v]) => k < day && k >= before(day, n) && v.state).map(([, v]) => v.id!);
  // A repeated route comes first, but not every day.
  if (![...turned, ...since(ROUTE_REST)].some((id) => id.startsWith(ROUTE))) {
    const route = routeBreaks(pattern).sort((x, y) => rank(day, x.id) - rank(day, y.id))[0];
    if (route) return route;
  }
  const weekend = [0, 6].includes(new Date(`${day}T12:00:00`).getDay());
  const all = [...b.own, ...BREAKS].filter((i) => !b.off.includes(i.id) && !(weekend && i.weekday)).sort((x, y) => rank(day, x.id) - rank(day, y.id));
  const recent = since(REST), fresh = all.filter((i) => !turned.includes(i.id));
  // Once all were passed over, start again with the one passed over longest ago.
  return fresh.find((i) => !recent.includes(i.id)) ?? fresh[0] ?? [...all].sort((x, y) => turned.lastIndexOf(x.id) - turned.lastIndexOf(y.id))[0] ?? null;
}
const put = (b: Breaks, day: string, d: Day): Breaks => ({ ...b, days: { ...b.days, [day]: d } });
const turnedOn = (b: Breaks, day: string) => b.days[day]?.turned ?? [];
export const another = (b: Breaks, day: string, i: Break) => put(b, day, { turned: [...turnedOn(b, day).filter((x) => x !== i.id), i.id] });
export const answer = (b: Breaks, day: string, i: Break, state: 'done' | 'skip') => put(b, day, { turned: turnedOn(b, day), id: i.id, text: i.text, state });
export const undo = (b: Breaks, day: string) => put(b, day, { turned: turnedOn(b, day) });
/** The id of its line in the explore budget. */
export const budgetId = (day: string, id: string) => `break|${day}|${id}`;
