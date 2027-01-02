// Personal habits: storage shape, one-tap events and what the record shows (astrocyte.habits.v1).
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Plan } from '../components/HabitPlan';

/** One tap. `craving` for a breaking habit, `done` for a making habit. `at` is an ISO time. */
export type HabitEvent = { id: string; at: string; kind: 'craving' | 'done'; outcome?: 'held' | 'gave'; note?: string; /** Who ticked it when it wasn't a tap here, e.g. "Japanese app". */ by?: string };
export type Entry = { status: string; early: string; note: string; events?: HabitEvent[] };
/** `group` is a path such as ["Study", "Languages", "Japanese"]. Missing = no group. Independent of kind, office and plan. */
/** The practice prompt a habit opens: plain text, for one AI tool. Kept here until Akatsuki shares each app's prompts. */
export type Prompt = { text: string; tool: 'chatgpt' | 'claude' | 'gemini' | 'meta' | 'other'; url?: string };
/** A done note from another app through Akatsuki ticks the day. `app` is the sender; `source`, when set, must match the note's source. */
export type AutoTick = { app: string; source?: string };
export type Habit = { plan?: Plan; group?: string[]; /** Phone = ticked in the app (default); paper = ticked on the printout. */ track?: 'phone' | 'paper'; prompt?: Prompt; auto?: AutoTick; id: string; name: string; alias: string; kind: 'making' | 'breaking'; issue: string; trigger: string; action: string; suggestion: string; office: boolean; entries: Record<string, Entry> };
export type Privacy = { app: boolean; team: boolean; realName: boolean; details: boolean; notes: boolean };
/** `groups` holds the user's own group list, so a group can exist before any habit is in it. */
export type Data = { habits: Habit[]; privacy: Privacy; labels: { app: string; team: string }; groups?: string[][] };
/** A group (folder) path: 1 to 4 names, each 1 to 60 characters, without the › used to show them. */
export const GROUP_DEPTH = 4;
export const validGroup = (g: unknown): g is string[] => Array.isArray(g) && g.length >= 1 && g.length <= GROUP_DEPTH
  && g.every((x) => typeof x === 'string' && x.trim() === x && x.length >= 1 && x.length <= 60 && !x.includes('›'));
export const KEY = 'astrocyte.habits.v1';
export const initial: Data = { labels: { app: 'Astrocyte', team: '' }, privacy: { app: false, team: false, realName: false, details: true, notes: false }, habits: [{
  id: 'starter', name: 'My first habit', alias: 'Routine A', kind: 'making', office: false,
  issue: '', trigger: '', action: '', suggestion: '', entries: {}
}] };
const text = (x: unknown): x is string => typeof x === 'string' && x.length <= 2000;
const validEvent = (e: HabitEvent) => !!e && text(e.id) && text(e.at) && !Number.isNaN(Date.parse(e.at)) && ['craving','done'].includes(e.kind)
  && (e.outcome === undefined || ['held','gave'].includes(e.outcome)) && (e.note === undefined || text(e.note)) && (e.by === undefined || (text(e.by) && e.by.length <= 60));
const TOOLS = ['chatgpt', 'claude', 'gemini', 'meta', 'other'];
const validPrompt = (p: Prompt) => !!p && typeof p === 'object' && typeof p.text === 'string' && p.text.length <= 8000 && TOOLS.includes(p.tool) && (p.url === undefined || (text(p.url) && /^https:\/\//.test(p.url)));
const validAuto = (a: AutoTick) => !!a && typeof a === 'object' && /^[a-z][a-z0-9_-]{0,39}$/.test(a.app) && (a.source === undefined || (text(a.source) && a.source.length <= 100));
export function parseHabits(value: unknown): Data {
  const v = value as Data;
  if (!v || !Array.isArray(v.habits) || !v.habits.length || v.habits.length > 500) throw Error('Invalid habit file.');
  const habits = v.habits.map(h => {
    if (!h || !['making','breaking'].includes(h.kind) || ![h.id,h.name,h.alias,h.issue,h.trigger,h.action,h.suggestion].every(text) || !h.id || !h.entries || typeof h.entries !== 'object' || Array.isArray(h.entries)) throw Error('Invalid habit fields.');
    for (const [date,e] of Object.entries(h.entries)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !e || ![e.status,e.early,e.note].every(text)) throw Error('Invalid check-in.');
      if (e.events !== undefined && (!Array.isArray(e.events) || !e.events.every(validEvent))) throw Error('Invalid logged event.');
    }
    const plan = h.plan;
    if (plan && (!/^\d{4}-\d{2}-\d{2}$/.test(plan.start) && plan.start !== '' || ![7,14,21,28].includes(plan.duration) || typeof plan.weekdaysOnly !== 'boolean')) throw Error('Invalid plan.');
    if (h.group !== undefined && !validGroup(h.group)) throw Error('Invalid group.');
    if (h.track !== undefined && !['phone','paper'].includes(h.track)) throw Error('Invalid track.');
    if (h.prompt !== undefined && !validPrompt(h.prompt)) throw Error('Invalid prompt.');
    if (h.auto !== undefined && !validAuto(h.auto)) throw Error('Invalid auto tick.');
    return { ...h, office: h.office === true };
  });
  if (new Set(habits.map(h => h.id)).size !== habits.length) throw Error('Duplicate habit IDs.');
  const privacy = {...initial.privacy};
  for (const k of Object.keys(privacy) as (keyof Privacy)[]) if (typeof v.privacy?.[k] === 'boolean') privacy[k] = v.privacy[k];
  const out: Data = { habits, privacy, labels: { app: text(v.labels?.app) ? v.labels.app : initial.labels.app, team: text(v.labels?.team) ? v.labels.team : '' } };
  // Old files have no group list; they load exactly as before. A bad entry in the list is dropped, never the file.
  if (Array.isArray(v.groups)) out.groups = v.groups.filter(validGroup).slice(0, 200);
  return out;
}
export function dayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export const today = () => dayKey();
function read(): Data { const raw = localStorage.getItem(KEY); return raw ? parseHabits(JSON.parse(raw)) : initial; }

export interface HabitStore { data: Data; setData: Dispatch<SetStateAction<Data>>; blocked: boolean; error: string }
/** The saved habits, written back on every change. Unreadable storage is never overwritten. */
export function useHabits(): HabitStore {
  const [loaded] = useState(() => { try { return { data: read(), blocked: false }; } catch { return { data: initial, blocked: true }; } });
  const [data, setData] = useState<Data>(loaded.data);
  const [error, setError] = useState('');
  useEffect(() => {
    if (loaded.blocked) { setError('Saved habits could not be read. Existing storage has been preserved. Export your original data before continuing.'); return; }
    if (data === loaded.data) return; // nothing changed yet
    try {
      const raw = JSON.stringify(data);
      if (raw !== localStorage.getItem(KEY)) { localStorage.setItem(KEY, raw); window.dispatchEvent(new Event('astrocyte:changed')); }
      setError('');
    } catch { setError('Changes could not be saved on this device. Keep this page open and export a backup.'); }
  }, [data, loaded]);
  // A tap in another open tab must not be overwritten by this one.
  useEffect(() => {
    if (loaded.blocked) return;
    const sync = (e: StorageEvent) => { if (e.key === KEY && e.newValue) try { setData(parseHabits(JSON.parse(e.newValue))); } catch { /* keep what is on screen */ } };
    // This tab's own sync brought something in.
    const pulled = () => { try { setData(read()); } catch { /* keep what is on screen */ } };
    window.addEventListener('storage', sync);
    window.addEventListener('astrocyte:synced', pulled);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('astrocyte:synced', pulled); };
  }, [loaded.blocked]);
  return { data, setData, blocked: loaded.blocked, error };
}

/* ---------- Events ---------- */
const doneStatus = (h: Habit) => (h.office ? 'Screen off confirmed' : 'Full');
/** The outcome a day's taps suggest. Only used while the day has no outcome chosen by hand. */
function suggested(h: Habit, events: HabitEvent[]) {
  if (h.kind === 'making') return events.length ? doneStatus(h) : '';
  return events.some(e => e.outcome === 'gave') ? 'Lapse' : events.some(e => e.outcome === 'held') ? 'Resisted' : '';
}
const withEvents = (h: Habit, date: string, change: (events: HabitEvent[]) => HabitEvent[], force?: string): Habit => {
  const entry = h.entries[date] ?? { status: '', early: '', note: '' };
  const before = entry.events ?? [];
  const events = change(before);
  const auto = entry.status === '' || entry.status === suggested(h, before);
  const next: Entry = { ...entry, status: force ?? (auto ? suggested(h, events) : entry.status), events };
  if (!events.length) delete next.events;
  const entries = { ...h.entries, [date]: next };
  if (!next.events && !next.status && !next.early && !next.note) delete entries[date];
  return { ...h, entries };
};
export const newEvent = (h: Habit, now: Date, outcome?: HabitEvent['outcome']): HabitEvent =>
  ({ id: crypto.randomUUID(), at: now.toISOString(), kind: h.kind === 'breaking' ? 'craving' : 'done', ...(outcome ? { outcome } : {}) });
export const addEvent = (h: Habit, date: string, e: HabitEvent) => withEvents(h, date, l => [...l, e], e.outcome === 'gave' ? 'Lapse' : undefined);
/** "Gave in" is said out loud, so it also replaces an outcome chosen earlier that day. */
export const editEvent = (h: Habit, date: string, id: string, patch: Partial<HabitEvent>) =>
  withEvents(h, date, l => l.map(e => (e.id === id ? { ...e, ...patch } : e)), patch.outcome === 'gave' ? 'Lapse' : undefined);
export const removeEvent = (h: Habit, date: string, id: string) => withEvents(h, date, l => l.filter(e => e.id !== id));

/* ---------- What the record shows ---------- */
const shift = (day: string, n: number) => { const [y,m,d] = day.split('-').map(Number); return dayKey(new Date(y, m-1, d+n, 12)); };
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const HELD = ['Resisted', 'Replacement used'];
const DONE = ['Full', 'Partial', 'Screen off confirmed'];
const NEUTRAL = ['Rest', 'Not at office', 'Not applicable'];

export type Mark = 'done' | 'part' | 'neutral' | 'lapse' | 'missed' | 'logged' | 'none';
/** One day, for the strip. The day's chosen outcome wins over its taps. */
export function markOf(h: Habit, day: string): Mark {
  const e = h.entries[day];
  if (!e) return 'none';
  if (NEUTRAL.includes(e.status)) return 'neutral';
  if (e.status === 'Partial') return 'part';
  if (e.status === 'Lapse') return 'lapse';
  if (e.status === 'Missed') return 'missed';
  if (HELD.includes(e.status) || DONE.includes(e.status)) return 'done';
  return e.events?.length ? 'logged' : 'none';
}
/** The first day with an outcome or a tap. */
export const firstRecord = (h: Habit) => Object.keys(h.entries).filter(d => markOf(h, d) !== 'none').sort()[0];
const logged = (h: Habit, day: string) => {
  const e = h.entries[day];
  return !!e && (!!e.events?.length || [...HELD, ...DONE, 'Lapse'].includes(e.status));
};

export interface Stats {
  /** Making: days in a row. Breaking: days since the last lapse, or since the first record. null = no record yet. */
  current: number | null;
  best: number | null;
  /** Breaking only: is there a lapse to count from? */
  sinceLapse: boolean;
  heldOff: number;
  week: { day: string; mark: Mark }[];
}
export function stats(h: Habit, now: string): Stats {
  const days = Object.keys(h.entries).filter(d => d <= now && markOf(h, d) !== 'none').sort();
  const week = Array.from({ length: 7 }, (_, i) => { const day = shift(now, i - 6); return { day, mark: markOf(h, day) }; });
  if (!days.length) return { current: null, best: null, sinceLapse: false, heldOff: 0, week };

  if (h.kind === 'breaking') {
    const heldOff = days.reduce((n, d) => n + (h.entries[d].events?.filter(e => e.outcome === 'held').length || (HELD.includes(h.entries[d].status) ? 1 : 0)), 0);
    const lapses = days.filter(d => markOf(h, d) === 'lapse');
    const points = [...(lapses[0] === days[0] ? [] : [days[0]]), ...lapses];
    const gaps = points.map((d, i) => between(d, points[i + 1] ?? now));
    return { current: gaps[gaps.length - 1], best: Math.max(...gaps), sinceLapse: lapses.length > 0, heldOff, week };
  }
  let run = 0, best = 0;
  for (let d = days[0]; d <= now; d = shift(d, 1)) {
    const m = markOf(h, d);
    const [y,mo,da] = d.split('-').map(Number);
    const dow = new Date(y, mo-1, da, 12).getDay();
    if (m === 'done' || m === 'part' || m === 'logged') best = Math.max(best, ++run);
    // Rest days, planned days off and an unfinished today neither add nor break.
    else if (m === 'neutral' || (m === 'none' && (d === now || (h.plan?.weekdaysOnly && dow % 6 === 0)))) continue;
    else run = 0;
  }
  return { current: run, best, sinceLapse: false, heldOff: 0, week };
}

export interface Run { from: string; to: string; days: number }
/** Unbroken calendar runs of 5 or more logged days, newest first. */
export function runs(h: Habit, now: string, min = 5): Run[] {
  const out: Run[] = [];
  for (const d of Object.keys(h.entries).filter(d => d <= now && logged(h, d)).sort()) {
    const last = out[out.length - 1];
    if (last && shift(last.to, 1) === d) { last.to = d; last.days++; } else out.push({ from: d, to: d, days: 1 });
  }
  return out.filter(r => r.days >= min).reverse();
}
/** Still going: it reaches today, or yesterday when today has nothing yet. */
export const isCurrent = (r: Run, now: string) => r.to >= shift(now, -1);
const short = (day: string, month = true) => { const [y,m,d] = day.split('-').map(Number); return new Date(y, m-1, d, 12).toLocaleDateString('en-GB', month ? { day: 'numeric', month: 'short' } : { day: 'numeric' }); };
export const runLine = (h: Habit, r: Run) => `${h.name} logged ${r.days} days in a row · ${short(r.from, r.from.slice(0,7) !== r.to.slice(0,7))}–${short(r.to)}`;
// The last two are what "+ Make" and "+ Break" used to save before a name was typed.
const PLACEHOLDERS = [initial.habits[0].name, 'New habit to build', 'New habit to break', ''];
/** Never named and never logged: left out of Today and the calendar. */
export const isUnnamed = (h: Habit) => PLACEHOLDERS.includes(h.name.trim()) && !Object.values(h.entries).some(e => e.status || e.early || e.note || e.events?.length);
/** The blank starter nobody has touched. Nothing is lost by not showing it. */
export const isBlank = (h: Habit) => isUnnamed(h) && [initial.habits[0].name, ''].includes(h.name.trim()) && !h.issue && !h.trigger && !h.action && !h.suggestion && !h.plan?.start;
/** The outcomes a day can have, and how the app says them. The saved words stay as they are. */
export const statuses = (h: Habit) => h.kind === 'breaking' ? ['Resisted', 'Replacement used', 'Lapse', 'Not applicable'] : h.office ? ['Screen off confirmed', 'Missed', 'Not at office'] : ['Full', 'Partial', 'Rest', 'Missed'];
const SAID: Record<string, string> = { Full: 'Done', Partial: 'Partly done', Rest: 'Rest day', Resisted: 'Held off', 'Replacement used': 'Did something else instead', Lapse: 'Gave in', 'Not applicable': 'Not today', 'Screen off confirmed': 'Screen off' };
export const say = (status: string) => SAID[status] ?? status;
/** The streak in words. */
export function streak(h: Habit, now: string): string {
  const s = stats(h, now), d = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
  if (s.current == null) return 'Nothing recorded yet';
  if (h.kind === 'making') return `${d(s.current)} in a row · best ${s.best}`;
  return [`${d(s.current)} since ${s.sinceLapse ? 'you gave in' : 'the first record'}`, `best ${s.best}`, s.heldOff && `held off ${s.heldOff} time${s.heldOff === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
}
export const eventTime = (e: HabitEvent) => new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const eventText = (e: HabitEvent) => [eventTime(e), e.kind === 'craving' ? 'craving' : 'did it', e.outcome && (e.outcome === 'held' ? 'held off' : 'gave in'), e.note].filter(Boolean).join(' · ');
