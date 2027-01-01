// Sync for habits, Log entries, the flag record, the explore budget, and the three lists in extras.ts. localStorage stays the working copy; the server holds one row per item.
// No React and no Supabase here: the caller passes in `pull` and `push`.
import { KEY, initial, isUnnamed, parseHabits, type Data, type Entry, type Habit, type HabitEvent } from './habits';
import { FLAGS_KEY, isFlagItem, mergeFlag, tidy, type FlagItem } from './flags';
import { BUDGET_KEY, isBudgetItem, sorted, type BudgetItem } from './budget';
import { EXTRA_KINDS, belongsToOther, buildExtras, extraItems, extrasMissing, readExtras, writeExtras } from './extras';
import { LOG_KEY, LOG_MAX, type LogEntry } from './log';

export interface Row { kind: string; id: string; data: unknown; deleted: boolean; updated_at?: string }
export interface Remote {
  /** Every row changed at or after `since` (all rows when null), deleted ones included. */
  pull: (since: string | null) => Promise<Row[]>;
  push: (rows: Row[]) => Promise<void>;
}
/** What the server held at the last sync, as item key → hash. Anything different here is still to be sent. */
interface Meta { user: string; cursor: string | null; base: Record<string, string>; /** KINDS when it was saved. */ kinds?: number }
/** Raise this when a new kind of row is added: an older version may have skipped such rows, so everything is read once more. */
const KINDS = 4;

export const META = 'astrocyte.sync.v1';
export const BEFORE = 'astrocyte.before-sync';
/** Fired after a local save, and after a sync has changed the local copy. */
export const CHANGED = 'astrocyte:changed';
export const SYNCED = 'astrocyte:synced';
const OVERLAP = 10 * 60_000; // re-read a little, in case another device's write was still landing
const CHUNK = 400;

/** Key order and undefined fields don't count: Postgres reorders JSON. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
export function hash(v: unknown) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of stable(v)) { const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}

type Items = Map<string, unknown>;
const key = (kind: string, id: string) => `${kind}/${id}`;
const split = (k: string) => ({ kind: k.slice(0, k.indexOf('/')), id: k.slice(k.indexOf('/') + 1) });

/** Habits, logs, flags and budget items as separate items. Unnamed habits stay on the device until they are named. */
export function flatten(data: Data, log: LogEntry[], known: Record<string, string> = {}, flags: FlagItem[] = [], budget: BudgetItem[] = []): Items {
  const out: Items = new Map();
  for (const { entries, ...h } of data.habits) {
    if (isUnnamed({ ...h, entries }) && !(key('habit', h.id) in known)) continue;
    out.set(key('habit', h.id), h);
    for (const [date, { events, ...e }] of Object.entries(entries)) {
      if (e.status || e.early || e.note) out.set(key('entry', `${h.id}|${date}`), { habit: h.id, date, ...e });
      for (const ev of events ?? []) out.set(key('event', ev.id), { habit: h.id, date, ...ev });
    }
  }
  for (const l of log) if (l.id) out.set(key('log', l.id), l);
  for (const f of flags) out.set(key('flag', f.id), f);
  for (const b of budget) out.set(key('budget', b.id), b);
  return out;
}

const text = (x: unknown): x is string => typeof x === 'string' && x.length <= 2000;
/** Rebuild the local shape. Items that don't parse, or whose habit is gone, are left out. */
export function assemble(items: Items, local: Data): { data: Data; log: LogEntry[]; flags: FlagItem[]; budget: BudgetItem[] } {
  const habits = new Map<string, Habit>();
  const keep = (h: Habit) => { try { habits.set(h.id, parseHabits({ habits: [h] }).habits[0]); } catch { /* not a habit this version can read */ } };
  // Keep the order on this device; habits from elsewhere follow.
  for (const { entries, ...h } of local.habits) {
    const item = items.get(key('habit', h.id));
    if (item) keep({ ...(item as Habit), id: h.id, entries: {} });
    else if (isUnnamed({ ...h, entries })) habits.set(h.id, { ...h, entries: {} });
  }
  const log: LogEntry[] = [], flags: FlagItem[] = [], budget: BudgetItem[] = [];
  for (const [k, item] of items) {
    const { kind, id } = split(k);
    if (!item || typeof item !== 'object') continue;
    if (kind === 'habit' && !habits.has(id)) keep({ ...(item as Habit), id, entries: {} });
    if (kind === 'flag' && isFlagItem(item)) flags.push({ ...item, id });
    if (kind === 'budget' && isBudgetItem(item) && item.id === id) budget.push(item);
    if (kind === 'log') { const l = item as LogEntry; if ([l.kind, l.a, l.b, l.about, l.at].every(text) && typeof l.ms === 'number') log.push({ ...l, id }); }
  }
  const days = new Map<string, Entry & { events?: HabitEvent[] }>();
  for (const [k, item] of items) {
    const { kind, id } = split(k);
    if ((kind !== 'entry' && kind !== 'event') || !item) continue;
    const { habit, date, ...rest } = item as { habit: string; date: string };
    if (!habits.has(habit)) continue;
    const day = `${habit}|${date}`;
    const at = days.get(day) ?? { status: '', early: '', note: '' };
    const next = kind === 'entry' ? { ...at, ...rest } : { ...at, events: [...(at.events ?? []), { ...(rest as HabitEvent), id }] };
    try { parseHabits({ habits: [{ ...habits.get(habit)!, entries: { [date]: next } }] }); } catch { continue; }
    days.set(day, next);
  }
  for (const [day, e] of [...days].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const at = day.lastIndexOf('|');
    e.events?.sort((a, b) => (a.at < b.at ? -1 : 1));
    habits.get(day.slice(0, at))!.entries[day.slice(at + 1)] = e;
  }
  const list = [...habits.values()];
  log.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  return { data: { ...local, habits: list.length ? list : [{ ...initial.habits[0], id: crypto.randomUUID(), entries: {} }] }, log: log.slice(0, LOG_MAX), flags: tidy(flags), budget: sorted(budget) };
}

const readJson = <T,>(k: string, fallback: T): T => { const raw = localStorage.getItem(k); return raw ? (JSON.parse(raw) as T) : fallback; };
export class OtherAccount extends Error {}
/** Everything but the flags was saved: the table does not accept them until R3 has been run. */
export class FlagsNotSetUp extends Error {}
/** The same for the explore budget and R4. */
export class BudgetNotSetUp extends Error {}
/** The same for Around you, Prompts and daily suggestions, and R5. */
export class ExtrasNotSetUp extends Error {}
const isExtra = (k: string) => EXTRA_KINDS.includes(split(k).kind);

/** One round: fetch, merge, save here, send. Throws on failure; whatever was not sent goes with the next round. */
export async function syncOnce(remote: Remote, user: string): Promise<void> {
  const before = readJson<Meta | null>(META, null);
  // Habits on this device already belong to someone: never mix two accounts.
  if (before && before.user !== user) throw new OtherAccount();
  // Every sync writes all three lists. One that is gone since was lost, not emptied: fetch everything and bring it back.
  const lost = before?.kinds === KINDS && extrasMissing();
  const since = before?.cursor && before.kinds === KINDS && !lost ? new Date(Date.parse(before.cursor) - OVERLAP).toISOString() : null;
  const rows = await remote.pull(since);

  // From here to the last setItem nothing waits, so a tap can't fall in between.
  const meta: Meta = before ?? { user, cursor: null, base: {} };
  const base = { ...meta.base };
  const extras = readExtras(), skip = belongsToOther(extras, user);
  if (lost) for (const k of Object.keys(base)) if (isExtra(k)) delete base[k];
  const rawHabits = localStorage.getItem(KEY), rawLog = localStorage.getItem(LOG_KEY), rawFlags = localStorage.getItem(FLAGS_KEY), rawBudget = localStorage.getItem(BUDGET_KEY);
  let data = rawHabits ? parseHabits(JSON.parse(rawHabits)) : initial;
  const oldLog = readJson<LogEntry[]>(LOG_KEY, []);
  const log = oldLog.map((l, i) => (l.id ? l : { ...l, id: crypto.randomUUID(), ts: l.ts ?? oldLog.length - i }));

  if (!before) {
    // First time on this device: keep a copy of what was here.
    if (rawHabits || rawLog) localStorage.setItem(BEFORE, JSON.stringify({ at: new Date().toISOString(), habits: rawHabits, log: rawLog }));
    const live = rows.filter((r) => r.kind === 'habit' && !r.deleted);
    const starter = live.find((r) => r.id === 'starter')?.data as Habit | undefined;
    data = { ...data, habits: data.habits
      // The untouched starter only gets in the way once real habits arrive.
      .filter((h) => !(live.length && isUnnamed(h) && !h.plan?.start))
      // Every device begins with id "starter", so the same id can mean two different habits.
      .map((h) => (h.id === 'starter' && starter && starter.name !== h.name ? { ...h, id: crypto.randomUUID() } : h)) };
  }

  const items = flatten(data, log, base, readJson<unknown[]>(FLAGS_KEY, []).filter(isFlagItem), readJson<unknown[]>(BUDGET_KEY, []).filter(isBudgetItem));
  if (!skip) for (const [k, item] of extraItems(extras)) items.set(k, item);
  const applied: string[] = [];
  let cursor = meta.cursor;
  for (const r of rows) {
    if (r.updated_at && (!cursor || Date.parse(r.updated_at) > Date.parse(cursor))) cursor = r.updated_at;
    const k = key(r.kind, r.id);
    if (skip && isExtra(k)) continue;
    const theirs = r.deleted ? undefined : hash(r.data);
    const mine = items.has(k) ? hash(items.get(k)) : undefined;
    if (theirs === base[k]) continue; // nothing new from there
    const changedHere = mine !== base[k];
    if (r.deleted) delete base[k]; else base[k] = theirs!;
    if (mine === theirs) continue;
    if (r.deleted) {
      // Deleting a habit wins over edits to it. Anything else changed here stays.
      if (changedHere && !(before && r.kind === 'habit')) continue;
      items.delete(k);
    } else if (r.kind === 'flag' && items.has(k) && isFlagItem(r.data)) {
      items.set(k, mergeFlag(items.get(k) as FlagItem, r.data)); applied.push(k);
    } else {
      // Both sides changed it: the last device to sync wins. On a device's first sync the server wins.
      if (changedHere && before) continue;
      items.set(k, r.data); applied.push(k);
    }
  }

  const next = assemble(items, data);
  const now = flatten(next.data, next.log, base, next.flags, next.budget);
  const nextExtras = buildExtras(items, extras);
  if (!skip) for (const [k, item] of extraItems(nextExtras)) now.set(k, item);
  // Something this version couldn't read must not look like a deletion.
  for (const k of applied) if (!now.has(k)) delete base[k];

  const newHabits = JSON.stringify(next.data), newLog = JSON.stringify(next.log), newFlags = JSON.stringify(next.flags), newBudget = JSON.stringify(next.budget);
  const changed = hash(data) !== hash(next.data) || (rawHabits != null && newHabits !== rawHabits && !before) || newLog !== (rawLog ?? '[]') || newFlags !== (rawFlags ?? '[]') || newBudget !== (rawBudget ?? '[]');
  if (changed) { localStorage.setItem(KEY, newHabits); localStorage.setItem(LOG_KEY, newLog); localStorage.setItem(FLAGS_KEY, newFlags); localStorage.setItem(BUDGET_KEY, newBudget); }
  const extrasChanged = !skip && (extrasMissing() || hash(extras) !== hash({ around: { ...nextExtras.around, user }, prompts: { ...nextExtras.prompts, user }, breaks: { ...nextExtras.breaks, user } }));
  if (extrasChanged) writeExtras(nextExtras, user);
  const save = () => localStorage.setItem(META, JSON.stringify({ user, cursor, base, kinds: KINDS }));
  save();
  if (changed || extrasChanged) window.dispatchEvent(new Event(SYNCED));

  const out: Row[] = [];
  for (const [k, item] of now) if (hash(item) !== base[k]) out.push({ ...split(k), data: item, deleted: false });
  for (const k of Object.keys(base)) {
    // The Log list is capped, so an old entry missing from a full list wasn't deleted.
    if (!now.has(k) && !(skip && isExtra(k)) && !(k.startsWith('log/') && next.log.length >= LOG_MAX)) out.push({ ...split(k), data: null, deleted: true });
  }
  const send = async (rows: Row[]) => {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const part = rows.slice(i, i + CHUNK);
      await remote.push(part);
      for (const r of part) { const k = key(r.kind, r.id); if (r.deleted) delete base[k]; else base[k] = hash(r.data); }
      save();
    }
  };
  // Newer kinds go last and on their own, so a table that doesn't accept them yet can't hold up the habits.
  const newer = [['flag', FlagsNotSetUp], ['budget', BudgetNotSetUp], ...EXTRA_KINDS.map((k) => [k, ExtrasNotSetUp] as const)] as const;
  await send(out.filter((r) => !newer.some(([k]) => k === r.kind)));
  let missing: Error | null = null;
  for (const [kind, NotSetUp] of newer) {
    try { await send(out.filter((r) => r.kind === kind)); } catch (e) {
      if ((e as { code?: string }).code !== '23514') throw e;
      missing ??= new NotSetUp();
    }
  }
  if (missing) throw missing;
}
