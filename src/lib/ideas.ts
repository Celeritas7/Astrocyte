// The month calendars, on screen and on paper: general habit ideas, what is shown, and how the days divide. Pure.
import { addEvent, dayKey, editEvent, firstRecord, isUnnamed, markOf, newEvent, removeEvent, type Habit, type Mark } from './habits';
import { inFilter, readFilter, type Filter } from './groups';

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
  // Standing up: the same drawing, 190 mm wide, with the spare height given to the boxes.
  if (s && c.tall && s.id !== 'a5x2') { const [w, h] = s.page.split(' '); return { page: `${h} ${w}`, paper: `${s.label} portrait`, scale: s.scale, wide: 190, extra: 87, two: false }; }
  if (s) return { page: s.page, paper: s.paper, scale: s.scale, wide: 277, extra: 0, two: s.id === 'a5x2' };
  const w = Math.max(...c.custom), h = Math.min(...c.custom), scale = Math.floor(Math.min(w / 297, h / 210) * 1000) / 1000;
  return { page: `${w}mm ${h}mm`, paper: `${w} × ${h} mm`, scale, wide: Math.floor(w / scale - 20), extra: Math.max(0, Math.floor(h / scale - 210)), two: false };
}

export const SHEET_KEY = 'astrocyte.sheet.v1';
export interface SheetChoice { /** Idea ids on the page. */ ideas: string[]; /** Own habits left off it. */ off: string[]; notes: boolean; layout: 'rows' | 'calendar'; theme: Theme; size: Size; /** mm */ custom: [number, number]; weekends: Weekends;
  /** Only this group's habits (null = all). With a group chosen, no ideas and no other habit is printed. */ group: Filter; /** Print what is recorded instead of empty boxes. */ marks: boolean; /** A4 standing up (portrait). */ tall: boolean;
  /** The habits ticked for the sheet, from any folder. null = the older group choice above. */ pick: string[] | null;
  /** Saved sheets: next month is one tap. */ sets: SheetSet[] }
export interface SheetSet { name: string; pick: string[]; layout: 'rows' | 'calendar'; tall: boolean; range: 'week' | 'month' | 'days21' }
const readSet = (x: unknown): SheetSet | null => {
  const v = (x && typeof x === 'object' ? x : {}) as Partial<SheetSet>;
  if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > 60 || !Array.isArray(v.pick)) return null;
  return { name: v.name.trim(), pick: v.pick.filter((s): s is string => typeof s === 'string').slice(0, 200), layout: v.layout === 'rows' ? 'rows' : 'calendar', tall: v.tall !== false,
    range: v.range === 'week' || v.range === 'days21' ? v.range : 'month' };
};
export function readChoice(x: unknown): SheetChoice {
  const v = (x && typeof x === 'object' ? x : {}) as Partial<SheetChoice>;
  const list = (l: unknown) => (Array.isArray(l) ? l.filter((s): s is string => typeof s === 'string') : []);
  const side = (n: unknown) => typeof n === 'number' && n >= SIDE[0] && n <= SIDE[1];
  const custom: [number, number] = Array.isArray(v.custom) && v.custom.length === 2 && v.custom.every(side) ? v.custom : [297, 210];
  return { ideas: list(v.ideas), off: list(v.off), notes: v.notes !== false, layout: v.layout === 'calendar' ? 'calendar' : 'rows',
    theme: THEMES.find(([t]) => t === v.theme)?.[0] ?? 'plain', size: v.size === 'custom' ? 'custom' : SIZES.find((s) => s.id === v.size)?.id ?? 'a4',
    custom, weekends: WEEKENDS.find(([k]) => k === v.weekends)?.[0] ?? 'show', group: readFilter(v.group), marks: v.marks === true, tall: v.tall === true,
    pick: Array.isArray(v.pick) ? list(v.pick) : null, sets: Array.isArray(v.sets) ? v.sets.map(readSet).filter((x): x is SheetSet => !!x).slice(0, 20) : [] };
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

export interface SheetRow { key: string; text: string; weekly: boolean; breaking: boolean; /** The habit itself, for its marks. Ideas have none. */ habit?: Habit }
/** Habits first, then the chosen ideas that are not habits yet. Own names are printed only when asked for. A chosen group prints its own habits and nothing else. */
export function sheetRows(habits: Habit[], c: SheetChoice, realNames: boolean): SheetRow[] {
  if (Array.isArray(c.pick)) {
    // Picked habits, one folder after another, so a parent folder's sheet reads in order.
    const key = (h: Habit) => (h.group?.length ? h.group.join('\u0000') : '\uffff');
    const picked = inUse(habits).filter((h) => c.pick!.includes(h.id)).map((h, i) => ({ h, i })).sort((a, b) => key(a.h).localeCompare(key(b.h)) || a.i - b.i).map((x) => x.h);
    return [
      ...picked.map((h) => ({ key: h.id, text: (realNames ? h.name : h.alias).trim() || 'Routine', weekly: isWeekly(h), breaking: h.kind === 'breaking', habit: h })),
      ...ideasLeft(habits).filter((i) => c.ideas.includes(i.id)).map((i) => ({ key: i.id, text: i.text, weekly: !!i.weekly, breaking: false })),
    ];
  }
  const group = c.group ?? null;
  return [
    ...inUse(habits).filter((h) => inFilter(h, group) && !c.off.includes(h.id)).map((h) => ({ key: h.id, text: (realNames ? h.name : h.alias).trim() || 'Routine', weekly: isWeekly(h), breaking: h.kind === 'breaking', habit: h })),
    ...(group === null ? ideasLeft(habits).filter((i) => c.ideas.includes(i.id)).map((i) => ({ key: i.id, text: i.text, weekly: !!i.weekly, breaking: false })) : []),
  ];
}

/* ---------- Date ranges: a week, a month, 21 days or any span ---------- */
export type RangeKind = 'week' | 'month' | 'days21' | 'custom';
export interface RangeDay extends SheetDay { date: string }
/** One printed sheet: a title and its days in order. */
export interface Segment { title: string; days: RangeDay[]; /** The whole calendar month. */ month?: string }
const at = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (day: string, n: number) => { const d = at(day); d.setDate(d.getDate() + n); return dayKey(d); };
/** This Monday on a weekday, the next Monday at the weekend. */
export const weekStart = (today: string) => { const w = at(today).getDay(); return addDays(today, w === 0 ? 1 : w === 6 ? 2 : 1 - w); };
/** Last day of a range. Custom ranges are kept to a year. */
export function rangeEnd(kind: RangeKind, from: string, to?: string): string {
  if (kind === 'week') return addDays(from, 6);
  if (kind === 'days21') return addDays(from, 20);
  if (kind === 'month') { const [y, m] = from.split('-').map(Number); return dayKey(new Date(y, m, 0, 12)); }
  const end = to && to >= from ? to : from, cap = addDays(from, 365);
  return end > cap ? cap : end;
}
export function rangeDays(from: string, to: string): RangeDay[] {
  const out: RangeDay[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) { const w = at(d).getDay(); out.push({ date: d, n: Number(d.slice(8)), letter: 'SMTWTFS'[w], monday: w === 1, weekend: w % 6 === 0 }); }
  return out;
}
const fmt = (day: string, o: Intl.DateTimeFormatOptions) => at(day).toLocaleDateString('en-GB', o);
export function spanTitle(from: string, to: string): string {
  if (from.slice(0, 7) === to.slice(0, 7)) {
    const whole = from.endsWith('-01') && to === rangeEnd('month', from);
    return whole ? fmt(from, { month: 'long', year: 'numeric' }) : `${Number(from.slice(8))}–${Number(to.slice(8))} ${fmt(from, { month: 'long', year: 'numeric' })}`;
  }
  return `${fmt(from, { day: 'numeric', month: 'short', ...(from.slice(0, 4) !== to.slice(0, 4) ? { year: 'numeric' } : {}) })} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}
/** Up to 31 days fit one sheet. Longer ranges get one sheet per calendar month. */
export function segments(from: string, to: string): Segment[] {
  const days = rangeDays(from, to);
  const parts = days.length <= 31 ? [days] : days.reduce<RangeDay[][]>((l, d) => { const last = l[l.length - 1]; if (last && last[0].date.slice(0, 7) === d.date.slice(0, 7)) last.push(d); else l.push([d]); return l; }, []);
  return parts.map((p) => {
    const a = p[0].date, b = p[p.length - 1].date, whole = a.endsWith('-01') && b === rangeEnd('month', a);
    return { title: spanTitle(a, b), days: p, ...(whole ? { month: a.slice(0, 7) } : {}) };
  });
}
/** Weekly boxes for any run of days: one per Monday-started week, a piece under 4 days joining the week next to it. */
export function spansOf(days: SheetDay[]): number[] {
  const out: number[] = [];
  for (const d of days) if (d.monday || !out.length) out.push(1); else out[out.length - 1]++;
  if (out.length > 1 && out[0] < 4) out.splice(0, 2, out[0] + out[1]);
  const last = out.length - 1;
  if (last > 0 && out[last] < 4) out.splice(last - 1, 2, out[last - 1] + out[last]);
  return out;
}
/** The same boxes counted in weekdays only. */
export function weekdaySpansOf(days: SheetDay[]): number[] {
  let i = 0;
  return spansOf(days).map((n) => days.slice(i, (i += n)).filter((d) => !d.weekend).length).filter((n) => n > 0);
}
/** Monday-first weeks of the range, 5 days wide without weekends. Days outside the range are null; empty weeks are left out. */
export function rangeWeeks(days: RangeDay[], weekends: boolean): (RangeDay | null)[][] {
  if (!days.length) return [];
  const before = (at(days[0].date).getDay() + 6) % 7, cells: (RangeDay | null)[] = [...Array(before).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + (weekends ? 7 : 5))).filter((w) => w.some(Boolean));
}
/** How a recorded day is printed. Blank = nothing recorded. */
export const SIGN: Record<Mark, string> = { done: '✓', part: '½', neutral: '–', lapse: '✗', missed: '✗', logged: '·', none: '' };
export const SIGN_KEY = '✓ done · ½ partly · – rest or not today · ✗ missed or gave in · blank = not recorded';
export const signOf = (h: Habit | undefined, day: string) => (h ? SIGN[markOf(h, day)] : '');
/** A weekly box shows a tick when any day in it is done. */
export const weekSign = (h: Habit | undefined, days: RangeDay[]) => (h && days.some((d) => ['done', 'part'].includes(markOf(h, d.date))) ? '✓' : '');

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
