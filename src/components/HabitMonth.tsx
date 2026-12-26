import { useState } from 'react';
import { markOf, today, type HabitStore, type Mark } from '../lib/habits';
import { calendarHabits, monthCells, tickAction, toggleTick, type SheetChoice } from '../lib/ideas';
import './habit-month.css';

const WORDS: Record<Mark, string> = { done: 'done', part: 'partial', neutral: 'rest or not applicable', lapse: 'gave in', missed: 'missed', logged: 'logged', none: '' };
const named = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', o);
const move = (month: string, by: number) => { const [y, m] = month.split('-').map(Number), t = y * 12 + m - 1 + by; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };

/** The month on screen: one box per habit in every day. Tap a day, then a habit, to tick it. */
export function HabitMonth({ store, choice, onOpen }: { store: HabitStore; choice: SheetChoice; onOpen: (habit: string, day: string) => void }) {
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const [day, setDay] = useState(now);
  const habits = calendarHabits(store.data.habits, choice);
  const go = (by: number) => { const m = move(month, by); setMonth(m); setDay(m === now.slice(0, 7) ? now : `${m}-01`); };
  const tap = (id: string) => {
    const h = habits.find((x) => x.id === id)!;
    if (tickAction(h, day) === 'open') { onOpen(id, day); return; }
    // An idea is saved as a habit with its first tick.
    store.setData((d) => ({ ...d, habits: d.habits.some((x) => x.id === id) ? d.habits.map((x) => (x.id === id ? toggleTick(x, day) : x)) : [...d.habits, toggleTick(h, day)] }));
  };

  return (
    <section className="habit-month" aria-label="Month calendar">
      <div className="hm-head">
        <button type="button" aria-label="Previous month" onClick={() => go(-1)}>‹</button>
        <h2>{named(`${month}-01`, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" aria-label="Next month" disabled={month >= now.slice(0, 7)} onClick={() => go(1)}>›</button>
      </div>
      {!habits.length ? <p className="hm-empty">Name a habit, or choose an idea below, to tick it here.</p> : <>
        <div className="hm-grid">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="hm-letter" aria-hidden="true">{d}</span>)}
          {monthCells(month).map((n, i) => {
            if (!n) return <span key={i} />;
            const d = `${month}-${String(n).padStart(2, '0')}`, marks = habits.map((h) => markOf(h, d));
            return (
              <button type="button" key={i} className="hm-day" disabled={d > now} aria-pressed={d === day} aria-current={d === now ? 'date' : undefined}
                aria-label={`${named(d, { day: 'numeric', month: 'long' })}, ${marks.filter((m) => m === 'done').length} of ${habits.length} done`} onClick={() => setDay(d)}>
                <b>{n}</b>
                {d <= now && <span className="hm-boxes">{marks.map((m, j) => <i key={habits[j].id} className={`hm-${m}`}>{m === 'done' ? '✓' : j + 1}</i>)}</span>}
              </button>
            );
          })}
        </div>
        <h3>{day === now ? 'Today' : named(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <ul className="hm-day-list">{habits.map((h, i) => {
          const m = markOf(h, day), act = tickAction(h, day);
          return <li key={h.id}><button type="button" disabled={store.blocked} aria-pressed={act === 'open' ? undefined : m === 'done'} onClick={() => tap(h.id)}>
            <i className={`hm-${m}`} aria-hidden="true">{m === 'done' ? '✓' : ''}</i>
            <span><b>{i + 1}</b> {h.name}</span>
            <small>{act === 'open' ? `${WORDS[m]} · open` : h.kind === 'breaking' && m === 'none' ? 'tick = held off' : m === 'logged' ? WORDS[m] : ''}</small>
          </button></li>;
        })}</ul>
      </>}
    </section>
  );
}
