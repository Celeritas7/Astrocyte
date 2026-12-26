// The month review: what the habits, taps and budget already hold, put together for one month. Reads only; nothing is saved here.
import { daysIn, shiftMonth, targetFor, triedIn, type BudgetItem, type Tried } from './budget';
import { dayKey, eventTime, markOf, type Habit, type Mark } from './habits';
import { IDEAS } from './ideas';

export interface Part { done: number; of: number }
export interface HabitReview {
  habit: Habit;
  /** Every day of the month that is over or today, and in the record. `mark` null = outside it. */
  days: { day: string; mark: Mark | null; weekend: boolean }[];
  /** Making: days done or partly done, out of the days that could have counted. Breaking: days held off, out of the days with an outcome. */
  all: Part; weekday: Part; weekend: Part;
  partial: number; missed: number; rest: number; lapse: number;
  /** Making: days with nothing logged. Breaking: days with no outcome. Not the same as "not done". */
  blank: number;
  cravings: number;
  /** Meant to be done about once a week, so it has no "out of". */
  weekly: boolean;
}
export const isWeekend = (day: string) => new Date(`${day}T12:00:00`).getDay() % 6 === 0;
export const daysOf = (month: string) => Array.from({ length: daysIn(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
const firstRecord = (h: Habit) => Object.keys(h.entries).filter((d) => markOf(h, d) !== 'none').sort()[0];

/** `upTo` = only the first so many days, to compare an unfinished month with the same part of another. */
export function reviewHabit(h: Habit, month: string, now: string, upTo = 31): HabitReview {
  const first = firstRecord(h), breaking = h.kind === 'breaking', part = (): Part => ({ done: 0, of: 0 });
  const r: HabitReview = { habit: h, days: [], all: part(), weekday: part(), weekend: part(), partial: 0, missed: 0, rest: 0, lapse: 0, blank: 0, cravings: 0, weekly: IDEAS.some((i) => i.weekly && h.id === `idea-${i.id}`) };
  for (const day of daysOf(month).slice(0, upTo)) {
    const weekend = isWeekend(day), inside = !!first && day >= first && day <= now, mark = inside ? markOf(h, day) : null;
    r.days.push({ day, mark, weekend });
    if (!mark) continue;
    if (breaking) r.cravings += h.entries[day]?.events?.length ?? 0;
    if (mark === 'neutral') { r.rest++; continue; }
    const open = mark === 'none' || (breaking && mark === 'logged');
    if (open) {
      // An unfinished today, and weekends of a weekdays-only plan, are not waiting for anything.
      if (day === now || (h.plan?.weekdaysOnly && weekend && mark === 'none')) continue;
      r.blank++;
      if (breaking) continue;
    }
    if (mark === 'part') r.partial++;
    if (mark === 'missed') r.missed++;
    if (mark === 'lapse') r.lapse++;
    const done = mark === 'done' || mark === 'part' || (!breaking && mark === 'logged');
    for (const p of [r.all, weekend ? r.weekend : r.weekday]) { p.of++; if (done) p.done++; }
  }
  return r;
}

export interface Note { day: string; habit: string; time?: string; text: string }
export interface MonthReview {
  month: string; previous: string;
  /** Set while the month is still running: the month before is then counted for the same first days. */
  upTo: number | null;
  /** Days with anything recorded, out of the days so far. */
  recorded: number; days: number;
  habits: { now: HabitReview; before: HabitReview | null }[];
  budget: { tried: Tried[]; target: number | null; before: number; beforeTarget: number | null };
  notes: Note[];
}
const any = (h: Habit, month: string, now: string) => Object.keys(h.entries).some((d) => d.startsWith(month) && d <= now && markOf(h, d) !== 'none');

export function monthReview(habits: Habit[], budget: BudgetItem[], month: string, now: string): MonthReview {
  const previous = shiftMonth(month, -1), running = month === now.slice(0, 7), upTo = running ? Number(now.slice(8)) : null;
  const inside = (d: string) => d.startsWith(month) && d <= now, tried = triedIn(budget, month);
  const notes: Note[] = habits.flatMap((h) => Object.entries(h.entries).filter(([d]) => inside(d)).flatMap<Note>(([day, e]) => [
    ...(e.note.trim() ? [{ day, habit: h.name, text: e.note.trim() }] : []),
    ...(e.events ?? []).filter((x) => x.note?.trim()).map((x) => ({ day, habit: h.name, time: eventTime(x), text: x.note!.trim() })),
  ])).sort((a, b) => (a.day + (a.time ?? '') < b.day + (b.time ?? '') ? -1 : 1));
  const recorded = new Set([...habits.flatMap((h) => Object.keys(h.entries).filter((d) => inside(d) && (markOf(h, d) !== 'none' || h.entries[d].note.trim()))), ...tried.map((t) => t.day)]);
  return {
    month, previous, upTo, recorded: recorded.size, days: running ? upTo! : daysIn(month), notes,
    // A habit without a record in either month is left out.
    habits: habits.filter((h) => any(h, month, now) || any(h, previous, now)).map((h) => ({ now: reviewHabit(h, month, now), before: any(h, previous, now) ? reviewHabit(h, previous, now, upTo ?? 31) : null })),
    budget: { tried, target: targetFor(budget, month), before: triedIn(budget, previous).filter((t) => !upTo || Number(t.day.slice(8)) <= upTo).length, beforeTarget: targetFor(budget, previous) },
  };
}

/** The first month with a habit record or something tried. */
export function firstMonth(habits: Habit[], budget: BudgetItem[], now = dayKey()): string {
  const days = [...habits.flatMap((h) => Object.keys(h.entries)), ...budget.flatMap((b) => ('month' in b ? [] : [b.day]))].filter((d) => d <= now).sort();
  return (days[0] ?? now).slice(0, 7);
}
/** In the first three days of a month the one that just ended is the one to look at. */
export const openingMonth = (first: string, now: string) => { const m = now.slice(0, 7), p = shiftMonth(m, -1); return Number(now.slice(8)) <= 3 && first <= p ? p : m; };
