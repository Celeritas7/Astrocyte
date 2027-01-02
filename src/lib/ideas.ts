// The month calendars, on screen and on paper: general habit ideas, what is shown, and how the days divide. Pure.
import { addEvent, dayKey, editEvent, firstRecord, isUnnamed, markOf, newEvent, removeEvent, type Habit } from './habits';

export interface Idea { id: string; text: string; /** One box per week instead of one per day. */ weekly?: boolean }
/** Ids are saved, so keep them when the wording changes. */
export const IDEAS: Idea[] = [
  { id: 'water', text: 'Drink water before coffee' },
  { id: 'bed', text: 'Make the bed' },
  { id: 'stretch', text: 'Stretch for 5 minutes after waking up' },
  { id: 'first30', text: 'Guard the first 30 minutes of the morning' },
  { id: 'intentions', text: 'Write 3 intentions before touching the phone' },
  { id: 'read', text: 'Read 10 pages before opening an app' },
  { id: 'outside', text: 'Step outside before the day starts' },
  { id: 'hardest', text: 'Do the hardest thing first' },
  { id: 'move', text: 'Do something physical, even a 10-minute walk' },
  { id: 'meal', text: 'Eat one meal sitting down, no screen' },
  { id: 'focus', text: 'Rest attention on one spot for 5 minutes' },
  { id: 'textone', text: 'Text one person I meant to reach out to' },
  { id: 'win', text: 'Celebrate one small win' },
  { id: 'done3', text: 'Write 3 things I got done, before bed' },
  { id: 'midnight', text: 'Sleep before midnight' },
  { id: 'phone', text: 'Leave the phone in another room at night' },
  { id: 'offline', text: 'One night fully offline', weekly: true },
  { id: 'checkin', text: 'Check in on myself', weekly: true },
];
export const NOTES = [
  'Stop waiting to feel ready',
  'Say no to one thing a week that you only agreed to out of guilt',
  'Stop explaining your goals to people who didn’t ask',
  'Change your environment, change your life',
  'Finish one thing before starting another',
  'Eat food that doesn’t leave you feeling heavy',
  'Watch what you feed your mind: follow people who help you grow',
];

/** Looks of the printed page; the colours and shapes are in month-sheet.css. */
export const THEMES = [['plain', 'Plain'], ['violet', 'Violet'], ['garden', 'Garden'], ['sunrise', 'Sunrise'], ['sea', 'Sea']] as const;
/** `scale` is against A4. All sizes have the same shape, so the same page fits each of them. */
export const SIZES = [
  { id: 'a3', label: 'A3', paper: 'A3 landscape', page: '420mm 297mm', scale: 1.414 },
  { id: 'a4', label: 'A4', paper: 'A4 landscape', page: '297mm 210mm', scale: 1 },
  { id: 'b5', label: 'B5', paper: 'B5 (JIS) landscape', page: '257mm 182mm', scale: 0.865 },
  { id: 'a5', label: 'A5', paper: 'A5 landscape', page: '210mm 148mm', scale: 0.704 },
  { id: 'a5x2', label: '2 on A4', paper: 'A4 portrait', page: '210mm 297mm', scale: 0.704 },
] as const;
export type Theme = (typeof THEMES)[number][0];
export type Size = (typeof SIZES)[number]['id'] | 'custom';
/** Smallest and largest side of a paper size typed in by hand, in mm. */
export const SIDE = [90, 1200] as const;
export const WEEKENDS = [['show', 'Show'], ['light', 'Light'], ['hide', 'Hide']] as const;
export type Weekends = (typeof WEEKENDS)[number][0];

export interface Paper { page: string; paper: string; scale: number; /** Width of the drawing in mm before scaling. */ wide: number; /** Spare height in mm before scaling. */ extra: number; two: boolean }
/** The page is drawn for A4 and scaled. A custom size is always used lying down, and its spare room goes to the boxes. */
export function paperOf(c: SheetChoice): Paper {
  const s = SIZES.find((x) => x.id === c.size);
  if (s) return { page: s.page, paper: s.paper, scale: s.scale, wide: 277, extra: 0, two: s.id === 'a5x2' };
  const w = Math.max(...c.custom), h = Math.min(...c.custom), scale = Math.floor(Math.min(w / 297, h / 210) * 1000) / 1000;
  return { page: `${w}mm ${h}mm`, paper: `${w} × ${h} mm`, scale, wide: Math.floor(w / scale - 20), extra: Math.max(0, Math.floor(h / scale - 210)), two: false };
}

export const SHEET_KEY = 'astrocyte.sheet.v1';
export interface SheetChoice { /** Idea ids on the page. */ ideas: string[]; /** Own habits left off it. */ off: string[]; notes: boolean; layout: 'rows' | 'calendar'; theme: Theme; size: Size; /** mm */ custom: [number, number]; weekends: Weekends }
export function readChoice(x: unknown): SheetChoice {
  const v = (x && typeof x === 'object' ? x : {}) as Partial<SheetChoice>;
  const list = (l: unknown) => (Array.isArray(l) ? l.filter((s): s is string => typeof s === 'string') : []);
  const side = (n: unknown) => typeof n === 'number' && n >= SIDE[0] && n <= SIDE[1];
  const custom: [number, number] = Array.isArray(v.custom) && v.custom.length === 2 && v.custom.every(side) ? v.custom : [297, 210];
  return { ideas: list(v.ideas), off: list(v.off), notes: v.notes !== false, layout: v.layout === 'calendar' ? 'calendar' : 'rows',
    theme: THEMES.find(([t]) => t === v.theme)?.[0] ?? 'plain', size: v.size === 'custom' ? 'custom' : SIZES.find((s) => s.id === v.size)?.id ?? 'a4',
    custom, weekends: WEEKENDS.find(([k]) => k === v.weekends)?.[0] ?? 'show' };
}
/** A picked idea becomes a habit. A fixed id, so two devices make the same one. */
export const ideaHabitId = (id: string) => `idea-${id}`;
export const ideaHabit = (i: Idea): Habit => ({ id: ideaHabitId(i.id), name: i.text, alias: i.text, kind: 'making', office: false, issue: '', trigger: '', action: '', suggestion: '', entries: {} });
export const isWeekly = (h: Habit) => IDEAS.some((i) => i.weekly && ideaHabitId(i.id) === h.id);
/** Every habit with a name or a record. */
export const inUse = (habits: Habit[]) => habits.filter((h) => !isUnnamed(h));

/** One square of the month. A habit counts from its first record, and today from the start; rest days, planned days off and weekly habits are not waited for. */
export function dayState(habits: Habit[], day: string, now: string): 'all' | 'some' | 'none' {
  const weekend = new Date(`${day}T12:00:00`).getDay() % 6 === 0;
  let done = 0, open = 0;
  for (const h of inUse(habits)) {
    const m = markOf(h, day);
    if (m === 'done' || m === 'part') { done++; continue; }
    const first = firstRecord(h);
    if (isWeekly(h) || m === 'neutral' || (m === 'none' && weekend && h.plan?.weekdaysOnly) || (day !== now && !(first && first <= day))) continue;
    open++;
  }
  return !done ? 'none' : open ? 'some' : 'all';
}

const tickStatus = (h: Habit) => (h.kind === 'breaking' ? 'Resisted' : h.office ? 'Screen off confirmed' : 'Full');
/** What a tap on a day may do. 'open' = something else is recorded there, so a tap must not replace it. */
export function tickAction(h: Habit, day: string): 'tick' | 'untick' | 'open' {
  const e = h.entries[day], m = markOf(h, day);
  if (m === 'none' || m === 'logged') return 'tick';
  return e.status === tickStatus(h) && !(h.kind === 'making' ? e.events?.length : e.events?.some((x) => x.outcome)) ? 'untick' : 'open';
}
/** Tick or untick one day. Notes, taps and outcomes chosen elsewhere are never removed. */
export function toggleTick(h: Habit, day: string): Habit {
  const act = tickAction(h, day);
  if (act === 'open') return h;
  const next = { ...(h.entries[day] ?? { early: '', note: '' }), status: act === 'tick' ? tickStatus(h) : '' };
  const entries = { ...h.entries, [day]: next };
  if (!next.status && !next.early && !next.note && !next.events?.length) delete entries[day];
  return { ...h, entries };
}
/** A tap on a habit's round tick. Ticks for today keep the time. null = the day holds more than a plain tick, so it has to be opened. */
export function tapHabit(h: Habit, day: string, now: Date): Habit | null {
  const act = tickAction(h, day), events = h.entries[day]?.events ?? [], last = events[events.length - 1], breaking = h.kind === 'breaking';
  if (act === 'tick') {
    if (!breaking) return day === dayKey(now) ? addEvent(h, day, newEvent(h, now)) : toggleTick(h, day);
    // Held off: an open craving gets that answer. Without one the day is ticked, and no craving is made up.
    return last && !last.outcome ? editEvent(h, day, last.id, { outcome: 'held' }) : toggleTick(h, day);
  }
  if (act === 'untick') return toggleTick(h, day);
  // One plain tap can go again.
  if (markOf(h, day) === 'done' && events.length === 1 && !last.note) return breaking ? editEvent(h, day, last.id, { outcome: undefined }) : removeEvent(h, day, last.id);
  return null;
}
/** Monday-first cells: a day number, or null for the blanks around the month. */
export function monthCells(month: string): (number | null)[] {
  const [y, m] = month.split('-').map(Number);
  const before = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7, n = sheetDays(month).length;
  return Array.from({ length: Math.ceil((before + n) / 7) * 7 }, (_, i) => (i < before || i >= before + n ? null : i - before + 1));
}

/** Ideas that are not habits yet. */
export const ideasLeft = (habits: Habit[]) => IDEAS.filter((i) => !habits.some((h) => h.id === ideaHabitId(i.id)));

export interface SheetRow { key: string; text: string; weekly: boolean; breaking: boolean }
/** Habits first, then the chosen ideas that are not habits yet. Own names are printed only when asked for. */
export function sheetRows(habits: Habit[], c: SheetChoice, realNames: boolean): SheetRow[] {
  return [
    ...inUse(habits).filter((h) => !c.off.includes(h.id)).map((h) => ({ key: h.id, text: (realNames ? h.name : h.alias).trim() || 'Routine', weekly: isWeekly(h), breaking: h.kind === 'breaking' })),
    ...ideasLeft(habits).filter((i) => c.ideas.includes(i.id)).map((i) => ({ key: i.id, text: i.text, weekly: !!i.weekly, breaking: false })),
  ];
}

export interface SheetDay { n: number; letter: string; monday: boolean; weekend: boolean }
export function sheetDays(month: string): SheetDay[] {
  const [y, m] = month.split('-').map(Number);
  return Array.from({ length: new Date(y, m, 0, 12).getDate() }, (_, i) => {
    const d = new Date(y, m - 1, i + 1, 12).getDay();
    return { n: i + 1, letter: 'SMTWTFS'[d], monday: d === 1, weekend: d % 6 === 0 };
  });
}
/** How many days each weekly box covers. A piece of a week under 4 days joins the week next to it. */
export function weekSpans(month: string): number[] {
  const out: number[] = [];
  for (const d of sheetDays(month)) if (d.monday || !out.length) out.push(1); else out[out.length - 1]++;
  if (out[0] < 4) out.splice(0, 2, out[0] + out[1]);
  const last = out.length - 1;
  if (out[last] < 4) out.splice(last - 1, 2, out[last - 1] + out[last]);
  return out;
}
/** The same boxes counted in weekdays only, for a page without weekends. */
export function weekdaySpans(month: string): number[] {
  const days = sheetDays(month); let at = 0;
  return weekSpans(month).map((n) => days.slice(at, (at += n)).filter((d) => !d.weekend).length);
}
/** The month as weeks of 7 days, or 5 without weekends. A week that would be empty is left out. */
export function monthWeeks(month: string, weekends: boolean): (number | null)[][] {
  const cells = monthCells(month);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + (weekends ? 7 : 5))).filter((w) => w.some(Boolean));
}
/** This month, or the next one when a week or less is left. */
export function sheetStart(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(y, m, 0, 12).getDate() - d <= 7 ? nextMonth(today) : today.slice(0, 7);
}
export function nextMonth(day: string): string {
  const [y, m] = day.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
