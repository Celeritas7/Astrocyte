import { stats, type Habit, type Mark } from '../lib/habits';

const WORDS: Record<Mark, string> = { done: 'done', part: 'partly done', neutral: 'rest or not today', lapse: 'gave in', missed: 'missed', logged: 'craving logged', none: 'nothing recorded' };
const on = (m: Mark) => m === 'done' || m === 'part';
export const weekDone = (h: Habit, now: string) => stats(h, now).week.filter((w) => on(w.mark)).length;

/** The last 7 days, today on the right. */
export function WeekBars({ h, now }: { h: Habit; now: string }) {
  const week = stats(h, now).week;
  return (
    <span role="img" aria-label={`Last 7 days: ${week.map((w) => `${new Date(`${w.day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })} ${WORDS[w.mark]}`).join(', ')}`} className="mt-2 flex gap-1.5">
      {week.map((w) => <i key={w.day} className={`h-2.5 flex-1 rounded ${on(w.mark) ? 'bg-violet' : 'bg-line-2'}`} />)}
    </span>
  );
}
