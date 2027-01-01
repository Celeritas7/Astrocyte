// Around you: events and courses found with the prompt, with their dates and deadlines. Kept on this device, and synced.
import { load, save } from './store';

export const AROUND_KEY = 'astrocyte.around.v1';
export interface Found {
  id: string; title: string;
  /** First and last day, YYYY-MM-DD. */ date?: string; end?: string;
  /** Last day to apply. */ deadline?: string;
  place?: string; price?: string; /** http or https only. */ link?: string;
  /** When it was added. */ added: string;
  say?: 'going' | 'no'; applied?: boolean;
  /** The answer once it is over. */ went?: boolean;
}
export type New = Omit<Found, 'id' | 'added'>;
export interface Around { user?: string; list: Found[] }

const MAX = 300, KEEP = 180;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(time(x)) && iso(time(x)) === x;
export const daysTo = (today: string, day: string) => Math.round((time(day) - time(today)) / 86400000);
export function safeLink(x: unknown): string | undefined {
  if (typeof x !== 'string' || x.length > 600) return undefined;
  try { const u = new URL(x.trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined; } catch { return undefined; }
}
const words = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined);
/** Keeps only what is usable; null without a title. */
export function clean(x: Partial<New>): New | null {
  const title = words(x.title, 160); if (!title) return null;
  const date = isDay(x.date) ? x.date : undefined, out: New = {
    title, date, end: date && isDay(x.end) && x.end > date ? x.end : undefined, deadline: isDay(x.deadline) ? x.deadline : undefined,
    place: words(x.place, 120), price: words(x.price, 60), link: safeLink(x.link),
    say: x.say === 'going' || x.say === 'no' ? x.say : undefined, applied: x.applied === true || undefined, went: typeof x.went === 'boolean' ? x.went : undefined,
  };
  return JSON.parse(JSON.stringify(out)) as New; // drops the empty fields
}
/** Anything damaged is left out instead of an error. */
export function readAround(x: unknown = load<unknown>(AROUND_KEY, null)): Around {
  const a = (x && typeof x === 'object' ? x : {}) as Partial<Around>;
  const list = (Array.isArray(a.list) ? a.list : []).flatMap((i) => { const c = i && typeof i === 'object' && typeof i.id === 'string' && isDay(i.added) ? clean(i) : null; return c ? [{ id: i.id, added: i.added, ...c }] : []; });
  return { ...(typeof a.user === 'string' ? { user: a.user } : {}), list };
}
const last = (i: New) => i.end ?? i.date ?? i.deadline;
/** Always from storage, so another tab is not overwritten. null = this browser did not save it. */
export function changeAround(f: (l: Found[]) => Found[], user: string | null, today: string): Around | null {
  const from = iso(time(today) - KEEP * 86400000), list = f(readAround().list).filter((i) => (last(i) ?? i.added) >= from).slice(-MAX), next = user ? { user, list } : { list };
  try { localStorage.setItem(AROUND_KEY, JSON.stringify(next)); } catch { return null; }
  window.dispatchEvent(new Event('astrocyte:changed'));
  return next;
}

/** What the prompt asks the AI to write at the end, one line for each thing. */
export const FORMAT = 'Title | first day | last day | application deadline | place | price | link';
const DATE = /\d{4}-\d\d-\d\d/;
/** Finds those lines in a whole pasted answer, as plain lines or as a table. */
export function parse(text: string): New[] {
  const out: New[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const f = raw.replace(/^[\s>`*•-]+(?=[^\s|])/, '').replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((s) => s.replace(/[*`]/g, '').trim());
    if (f.length !== 7) continue;
    const day = (s: string) => s.match(DATE)?.[0], blank = (s: string) => (/^(-|–|—|n\/a|none|unknown|not stated)?$/i.test(s) ? undefined : s);
    if (!f.slice(1, 4).some(day) && !/https?:/.test(f[6])) continue; // the heading and the ruler of a table
    const item = clean({ title: f[0].replace(/^\d+[.)]\s+/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'), date: day(f[1]), end: day(f[2]), deadline: day(f[3]), place: blank(f[4]), price: blank(f[5]), link: f[6].match(/https?:\/\/[^\s)>\]]+/)?.[0] });
    if (item && !out.some((o) => same(o, item))) out.push(item);
  }
  return out;
}
export const same = (a: New, b: New) => a.title.toLowerCase() === b.title.toLowerCase() && a.date === b.date;

export const isPast = (i: New, today: string) => { const d = last(i); return !!d && d < today; };
/** Still possible to apply, and not done yet. */
export const openDeadline = (i: New, today: string) => (i.deadline && i.deadline >= today && !i.applied ? i.deadline : undefined);
const next = (i: New, today: string) => openDeadline(i, today) ?? (i.date && i.date < today ? today : i.date) ?? '9999';
export interface Groups { /** Over, and the user was going. */ ask: Found[]; open: Found[]; going: Found[]; /** Passed over, or finished. */ rest: Found[] }
/** The nearest date or deadline first. */
export function groups(l: Found[], today: string): Groups {
  const g: Groups = { ask: [], open: [], going: [], rest: [] };
  for (const i of [...l].sort((a, b) => { const x = next(a, today), y = next(b, today); return x < y ? -1 : x > y ? 1 : 0; }))
    (i.say === 'no' ? g.rest : isPast(i, today) ? (i.say === 'going' && i.went === undefined ? g.ask : g.rest) : i.say === 'going' ? g.going : g.open).push(i);
  g.rest.reverse();
  return g;
}
/** For Today: deadlines within a week, and what the user is going to today or tomorrow. */
export interface Soon { item: Found; what: 'apply' | 'go'; days: number }
export function soon(l: Found[], today: string): Soon[] {
  return l.filter((i) => i.say !== 'no' && !isPast(i, today)).flatMap<Soon>((item) => {
    const d = openDeadline(item, today), go = item.say === 'going' && item.date && item.date >= today ? daysTo(today, item.date) : 99;
    if (d && daysTo(today, d) <= 7) return [{ item, what: 'apply', days: daysTo(today, d) }];
    return go <= 1 ? [{ item, what: 'go', days: go }] : [];
  }).sort((a, b) => a.days - b.days);
}
/** The latest answers, so the next search fits better. */
export const taste = (l: Found[]) => { const of = (s: 'going' | 'no') => l.filter((i) => i.say === s).slice(-8).map((i) => i.title); return { liked: of('going'), not: of('no') }; };
/** The id of its line in the explore budget. */
export const budgetId = (id: string) => `around|${id}`;

/** Akatsuki adds its weekly finds straight to the synced table, with ids that start like this. */
export const fromAkatsuki = (i: Found) => i.id.startsWith('akatsuki|');
const SEEN_KEY = 'astrocyte.around-seen';
/** Akatsuki's finds that were not on the screen yet and still wait for an answer. Kept for each device. */
export function unseen(l: Found[], today: string): Found[] {
  const s = load<unknown>(SEEN_KEY, []), seen = new Set(Array.isArray(s) ? s : []);
  return l.filter((i) => fromAkatsuki(i) && !seen.has(i.id) && !i.say && !isPast(i, today));
}
export const markSeen = (l: Found[]) => save(SEEN_KEY, l.filter(fromAkatsuki).map((i) => i.id));
