import { useEffect, useRef, useState } from 'react';
import { markOf, say, today, type HabitStore, type Mark } from '../lib/habits';
import { dayState, inUse, monthCells, tapHabit } from '../lib/ideas';
import { card } from './kit';
import { sheetMonth } from './HabitSheet';

const WORDS: Partial<Record<Mark, string>> = { part: 'Partly done', neutral: 'Rest or not today', lapse: 'Gave in', missed: 'Missed', logged: 'Craving logged' };
const LOOK = { all: 'bg-violet text-white', some: 'bg-violet-soft text-violet-ink', none: 'bg-bg text-ink-2' };
const named = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', o);
const arrow = 'size-11 flex-none text-2xl leading-none text-ink-2 disabled:opacity-30';

/** The month: one square per day. Tap a day to tick its habits. `onOpen` is for days that hold more than a plain tick. */
export function HabitMonth({ store, onOpen }: { store: HabitStore; onOpen: (habit: string, day: string) => void }) {
  const now = today(), habits = inUse(store.data.habits);
  const [month, setMonth] = useState(now.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (day) list.current?.scrollIntoView({ block: 'nearest' }); }, [day]);
  const go = (by: number) => { setMonth(sheetMonth(month, by)); setDay(null); };
  const tap = (id: string) => {
    if (!day) return;
    if (!tapHabit(habits.find((h) => h.id === id)!, day, new Date())) return onOpen(id, day);
    store.setData((d) => ({ ...d, habits: d.habits.map((x) => (x.id === id ? tapHabit(x, day, new Date()) ?? x : x)) }));
  };
  return (
    <section aria-label="Month calendar" className={`${card} mt-4 overflow-hidden p-1`}>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => go(-1)} className={arrow}>‹</button>
        <h2 className="text-[17px] font-semibold">{named(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" aria-label="Next month" disabled={month >= now.slice(0, 7)} onClick={() => go(1)} className={arrow}>›</button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} aria-hidden="true" className="py-1 text-sm text-ink-3">{d}</span>)}
        {monthCells(month).map((n, i) => {
          if (!n) return <span key={i} />;
          const d = `${month}-${String(n).padStart(2, '0')}`, state = d > now ? 'none' : dayState(habits, d, now);
          const done = habits.filter((h) => ['done', 'part'].includes(markOf(h, d))).length;
          return (
            <button key={i} type="button" disabled={d > now || !habits.length} aria-pressed={d === day} aria-current={d === now ? 'date' : undefined}
              aria-label={`${named(d, { day: 'numeric', month: 'long' })}, ${done} of ${habits.length} done`} onClick={() => setDay(d === day ? null : d)} className="h-[46px] min-w-0 p-[3px]">
              <span data-state={state} className={`grid size-full place-items-center rounded-[10px] text-[15px] ${LOOK[state]} ${d > now ? 'opacity-50' : ''} ${d === now ? 'outline-2 -outline-offset-2 outline-amber' : ''} ${d === day ? 'ring-2 ring-ink-1' : ''}`}>{n}</span>
            </button>
          );
        })}
      </div>
      <p className="px-3 pb-2.5 pt-2 text-sm leading-[1.45] text-ink-2">{habits.length ? 'Filled = all habits done. Tap a day to change it.' : 'Add a habit below to start filling the days.'}</p>
      {day && (
        <div ref={list} className="-mx-1 -mb-1 scroll-mb-24 border-t border-line-2">
          <h3 className="px-4 pb-1 pt-3 text-base font-semibold">{day === now ? 'Today' : named(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <ul className="divide-y divide-line-2">{habits.map((h) => {
            const m = markOf(h, day), on = m === 'done' || m === 'part', word = m === 'done' && h.kind === 'breaking' ? say(h.entries[day].status) : WORDS[m];
            return (
              <li key={h.id}>
                <button type="button" disabled={store.blocked} aria-pressed={on} onClick={() => tap(h.id)} className="flex min-h-[56px] w-full items-center gap-3.5 rounded-none px-4 py-2 text-left text-base">
                  <span aria-hidden="true" className={`grid size-[28px] flex-none place-items-center rounded-full border-2 text-base leading-none ${on ? 'border-violet bg-violet text-white' : m === 'none' ? 'border-ink-3' : 'border-amber text-amber'}`}>{on ? '✓' : m === 'none' ? '' : '·'}</span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{h.name}{(word || (h.kind === 'breaking' && m === 'none')) && <span className="block text-sm text-ink-2">{word ?? 'A tick means you held off'}</span>}</span>
                </button>
              </li>
            );
          })}</ul>
        </div>
      )}
    </section>
  );
}
