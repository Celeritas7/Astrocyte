// The explore budget: how many unfamiliar things to try each month, and the ones tried. Pure apart from `changeBudget`.
import { load, save } from './store';

export const BUDGET_KEY = 'astrocyte.budget.v1';
export const MAX = 31;
/** One unfamiliar thing tried. `day` can be corrected later; `at` is when it was logged. */
export interface Tried { id: string; day: string; at: string; note?: string }
/** The number for a month, and for every later month until another one is set. `day` = when it was first set. */
export interface Target { id: string; month: string; n: number; day: string }
export type BudgetItem = Tried | Target;

const DAY = /^\d{4}-\d\d-\d\d$/, MONTH = /^\d{4}-\d\d$/;
export const isTarget = (x: BudgetItem): x is Target => 'month' in x;
export function isBudgetItem(x: unknown): x is BudgetItem {
  const i = x as (Partial<Tried> & Partial<Target>) | null;
  if (!i || typeof i !== 'object' || typeof i.id !== 'string' || !i.id || i.id.length > 200 || typeof i.day !== 'string' || !DAY.test(i.day)) return false;
  if ('month' in i) return typeof i.month === 'string' && MONTH.test(i.month) && i.id === `target|${i.month}` && Number.isInteger(i.n) && i.n! >= 1 && i.n! <= MAX;
  return typeof i.at === 'string' && !Number.isNaN(Date.parse(i.at)) && (i.note === undefined || (typeof i.note === 'string' && i.note.length <= 2000));
}
/** One fixed order, so the same items are always saved the same way. */
export const sorted = (l: BudgetItem[]) => [...l].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
export const readBudget = (): BudgetItem[] => { const l = load<unknown>(BUDGET_KEY, []); return Array.isArray(l) ? sorted(l.filter(isBudgetItem)) : []; };
/** Always from storage, so a sync, the Log screen or another tab is never overwritten. */
export function changeBudget(f: (l: BudgetItem[]) => BudgetItem[]): BudgetItem[] {
  const next = sorted(f(readBudget()));
  save(BUDGET_KEY, next);
  window.dispatchEvent(new Event('astrocyte:changed'));
  return next;
}

export const add = (l: BudgetItem[], t: Tried): BudgetItem[] => [...l.filter((x) => x.id !== t.id), t];
export const remove = (l: BudgetItem[], id: string) => l.filter((x) => x.id !== id);
export const edit = (l: BudgetItem[], id: string, p: Partial<Pick<Tried, 'day' | 'note'>>): BudgetItem[] =>
  l.map((x) => { if (x.id !== id || isTarget(x)) return x; const n = { ...x, ...p }; if (!n.note) delete n.note; return n; });
export function setTarget(l: BudgetItem[], month: string, n: number, today: string): BudgetItem[] {
  const id = `target|${month}`, old = l.find((x) => x.id === id);
  return [...remove(l, id), { id, month, n: Math.max(1, Math.min(MAX, Math.round(n))), day: old?.day ?? today }];
}

const targets = (l: BudgetItem[]) => l.filter(isTarget).sort((a, b) => (a.month < b.month ? -1 : 1));
export const targetFor = (l: BudgetItem[], month: string): number | null => targets(l).filter((t) => t.month <= month).pop()?.n ?? null;
/** Newest first. */
export const triedIn = (l: BudgetItem[], month: string): Tried[] =>
  l.filter((x): x is Tried => !isTarget(x) && x.day.startsWith(month)).sort((a, b) => (a.day + a.at < b.day + b.at ? 1 : -1));
export const daysIn = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(y, m, 0, 12).getDate(); };
export const shiftMonth = (month: string, by: number) => { const [y, m] = month.split('-').map(Number), t = y * 12 + m - 1 + by; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };

export interface MonthView {
  month: string; days: number; /** Day of the month today. */ today: number;
  /** null = no number set for this month. */ target: number | null; tried: Tried[]; left: number;
  /** The even pace starts here: day 1, or the day the budget began. */ from: number;
  /** What an even pace would have left after today. */ pace: number;
  note: string;
  /** A budget that starts in a later month. */ next: Target | null;
}
export function monthView(l: BudgetItem[], today: string): MonthView {
  const month = today.slice(0, 7), days = daysIn(month), d = Number(today.slice(8)), target = targetFor(l, month), tried = triedIn(l, month);
  const first = targets(l)[0];
  const from = first?.month === month && first.day.startsWith(month) ? Math.min(Number(first.day.slice(8)), d, ...tried.map((t) => Number(t.day.slice(8)))) : 1;
  const n = target ?? 0, left = Math.max(0, n - tried.length), pace = n * (1 - (d - from + 1) / (days - from + 1)), diff = left - pace;
  const rest = days - d, end = rest ? `${rest} ${rest === 1 ? 'day' : 'days'} to go` : 'last day';
  const note = tried.length > n ? `${tried.length - n} more than planned, ${end}.`
    : !left ? `All ${n} tried, ${end}.`
    : diff >= 1 ? `About ${Math.round(diff)} more left than an even pace, ${end}.`
    : diff <= -1 ? `About ${Math.round(-diff)} ahead of an even pace, ${end}.`
    : `On an even pace, ${end}.`;
  return { month, days, today: d, target, tried, left, from, pace, note, next: targets(l).find((t) => t.month > month) ?? null };
}
/** Finished months with a number or a record, newest first. */
export function pastMonths(l: BudgetItem[], today: string): { month: string; target: number | null; tried: Tried[] }[] {
  const now = today.slice(0, 7), first = l.map((x) => (isTarget(x) ? x.month : x.day.slice(0, 7))).sort()[0];
  const out = [];
  for (let m = shiftMonth(now, -1); first && m >= first; m = shiftMonth(m, -1)) {
    const target = targetFor(l, m), tried = triedIn(l, m);
    if (target != null || tried.length) out.push({ month: m, target, tried });
  }
  return out;
}
