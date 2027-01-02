// How the readings are said on screen. The saved claims, grounds and notes keep their old wording. Pure.
import { addDays, type Stay } from './autopilot';
import type { DayNovelty } from './novelty';

const to = (name: string, home = false) => (home || name.toLowerCase() === 'home' ? ' home' : ` to ${name}`);
/** "Same stops, same window, 4 of 5 days" → "Same way home, 4 of 5 days". The summary says where; without it, only "Same way". */
export function sayClaim(claim: string, summary = '', home = false): string {
  const m = /^(.*), same window, (\d+ of \d+ days?)$/.exec(claim);
  if (!m) return claim;
  const where = summary.slice(summary.indexOf(' · ') + 3), end = summary.includes(' · ') ? where.split(' → ').pop()! : '';
  const what = m[1] === 'Same stops' ? `Same way${end || home ? to(end, home) : ''}` : m[1] === 'Same place' ? end || m[1] : m[1].split(' → ').join(' to ');
  return `${what}, ${m[2]}`;
}
const between = (t: string) => t.replace(/^(\d\d:\d\d)–(\d\d:\d\d)$/, 'between $1 and $2').replace(/^(\d\d:\d\d)$/, 'at $1');
/** "Left 18:10–18:25 · A → B" → ["Left between 18:10 and 18:25", "A → B"]. One place is already in the claim. */
export function saySummary(summary = ''): string[] {
  const [first, ...rest] = summary.split(' · ');
  const m = /^(Left|Arrived) (\S+)$/.exec(first);
  return [m ? `${m[1]} ${between(m[2])}` : first, ...(m?.[1] === 'Arrived' ? [] : rest).map((r) => (r === 'short stops not compared' ? 'Short stops on the way are not compared' : r))].filter(Boolean);
}
/** What a day of the evidence says when the time did not match. */
export const sayDay = (note = '') => ({ 'other stops': 'Another way', 'no data': 'Nothing recorded', 'not in this window': 'Not at that time' }[note] ?? note.replace(/^(same stops, )?left (\S+)$/, 'The same, but left at $2'));
/** Reasons for "Not right". The keys are what is saved. */
export const REASONS: Record<string, string> = { 'Plan predates it': 'I had planned it', 'Data gap': 'Something was not recorded', 'Different cause': 'There was another reason', 'Reading is wrong': 'The app read it wrong' };

export const percent = (v: number) => `${Math.round(v * 100)}%`;
const date = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

const LOW = 0.25, MOST = 0.5;
/** One sentence about the last days, and the days it is about. Today is left out because it isn't over. */
export function unusual(days: DayNovelty[]): { text: string; top: string[] } {
  const read = days.slice(0, -1).flatMap((d) => (d.value == null ? [] : [{ day: d.day, v: d.value }])).reverse();
  if (read.length < 3) return { text: 'Too few days recorded to compare yet.', top: [] };
  const sorted = [...read].sort((a, b) => b.v - a.v), [a, b] = sorted;
  if (a.v < LOW) return { text: 'Every day looked much like the days before it.', top: [] };
  const most = read.filter((d) => d.v >= MOST);
  if (most.length > 3) return { text: `${most.length} of ${read.length} days were mostly out of the usual.`, top: most.map((d) => d.day) };
  const [x, y] = [a.day, b.day].sort();
  if (dow(x) === 6 && y === addDays(x, 1) && b.v >= LOW) return { text: `The weekend of ${date(x, { day: 'numeric', month: 'long' })} was the least like your usual days.`, top: [x, y] };
  return { text: `${date(a.day, { weekday: 'long', day: 'numeric', month: 'long' })} was the least like your usual days.`, top: [a.day] };
}

/** Whether the phone is still sending its location, judged from the last read. */
export function recording(stays: Stay[], at: number | null): string {
  if (at == null || !stays.length) return 'Nothing yet';
  if (stays.some((s) => !s.until)) return 'Recording';
  const last = Math.max(...stays.map((s) => Date.parse(s.until!)));
  return at - last < 12 * 3_600_000 ? 'Recording' : `Last on ${new Date(last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Tokyo' })}`;
}
