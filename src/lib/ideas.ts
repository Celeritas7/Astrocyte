// The one-page month calendar: general habit ideas, what is on the page, and how its days divide. Pure.
import { isUnnamed, type Habit } from './habits';

export interface Idea { id: string; text: string; /** One box per week instead of one per day. */ weekly?: boolean }
/** Ids are saved, so keep them when the wording changes. */
export const IDEAS: Idea[] = [
  { id: 'water', text: 'Drink water before coffee' },
  { id: 'stretch', text: 'Stretch for 5 minutes after waking up' },
  { id: 'first30', text: 'Guard the first 30 minutes of the morning' },
  { id: 'read', text: 'Read 10 pages before opening an app' },
  { id: 'outside', text: 'Step outside before the day starts' },
  { id: 'move', text: 'Do something physical, even a 10-minute walk' },
  { id: 'meal', text: 'Eat one meal sitting down, no screen' },
  { id: 'textone', text: 'Text one person I meant to reach out to' },
  { id: 'win', text: 'Celebrate one small win' },
  { id: 'midnight', text: 'Sleep before midnight' },
  { id: 'phone', text: 'Leave the phone in another room at night' },
  { id: 'offline', text: 'One night fully offline', weekly: true },
];
export const NOTES = [
  'Stop waiting to feel ready',
  'Say no to one thing a week that you only agreed to out of guilt',
  'Stop explaining your goals to people who didn’t ask',
  'Change your environment, change your life',
];

export const SHEET_KEY = 'astrocyte.sheet.v1';
export interface SheetChoice { /** Idea ids on the page. */ ideas: string[]; /** Own habits left off it. */ off: string[]; notes: boolean }
export function readChoice(x: unknown): SheetChoice {
  const v = (x && typeof x === 'object' ? x : {}) as Partial<SheetChoice>;
  const list = (l: unknown) => (Array.isArray(l) ? l.filter((s): s is string => typeof s === 'string') : []);
  return { ideas: list(v.ideas), off: list(v.off), notes: v.notes !== false };
}
export const named = (habits: Habit[]) => habits.filter((h) => !isUnnamed(h));

export interface SheetRow { key: string; text: string; weekly: boolean; breaking: boolean }
/** Own habits first, then the ideas in their listed order. Own names are printed only when asked for. */
export function sheetRows(habits: Habit[], c: SheetChoice, realNames: boolean): SheetRow[] {
  return [
    ...named(habits).filter((h) => !c.off.includes(h.id)).map((h) => ({ key: h.id, text: (realNames ? h.name : h.alias).trim() || 'Routine', weekly: false, breaking: h.kind === 'breaking' })),
    ...IDEAS.filter((i) => c.ideas.includes(i.id)).map((i) => ({ key: i.id, text: i.text, weekly: !!i.weekly, breaking: false })),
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
/** This month, or the next one when a week or less is left. */
export function sheetStart(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(y, m, 0, 12).getDate() - d <= 7 ? nextMonth(today) : today.slice(0, 7);
}
export function nextMonth(day: string): string {
  const [y, m] = day.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
