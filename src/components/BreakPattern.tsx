import { useEffect, useState } from 'react';
import type { Pattern } from '../lib/autopilot';
import { BREAKS, BREAKS_KEY, another, answer, budgetId, changeBreaks, pick, readBreaks, undo, type Break, type Breaks } from '../lib/breaks';
import { add, changeBudget, monthView, readBudget, remove } from '../lib/budget';
import { SYNCED } from '../lib/sync';
import { budgetIsMine, useDay } from '../lib/useLists';
import { listsText, useSyncState } from '../lib/useSync';
import { field, note, plain, primary, second } from './kit';

/** One small suggestion a day. Passing on it has no effect; doing it counts as one new thing this month. */
export function BreakPattern({ pattern, userId }: { /** The user's own repeated route or place, when there is one. */ pattern: Pattern | null; userId: string | null }) {
  const [b, setB] = useState<Breaks>(readBreaks);
  const day = useDay();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [lost, setLost] = useState(false);
  const sync = useSyncState();
  useEffect(() => {
    const stored = (e: StorageEvent) => { if (e.key === BREAKS_KEY) setB(readBreaks()); };
    const pulled = () => setB(readBreaks());
    window.addEventListener('storage', stored); window.addEventListener(SYNCED, pulled);
    return () => { window.removeEventListener(SYNCED, pulled); window.removeEventListener('storage', stored); };
  }, []);
  if (userId && b.user && b.user !== userId) return null; // another account's answers

  const change = (f: (x: Breaks) => Breaks) => { const next = changeBreaks(f, userId, day); setLost(!next); setB(next ?? f); };
  const mine = budgetIsMine(userId);
  const now = pick(b, day, pattern), state = b.days[day]?.state;
  const done = (i: Break) => { change((x) => answer(x, day, i, 'done')); if (mine) changeBudget((l) => add(l, { id: budgetId(day, i.id), day, at: new Date().toISOString(), note: i.text })); };
  const back = (i: Break) => { if (state === 'done' && mine) changeBudget((l) => remove(l, budgetId(day, i.id))); change((x) => undo(x, day)); };
  const flip = (id: string) => change((x) => ({ ...x, off: x.off.includes(id) ? x.off.filter((o) => o !== id) : [...x.off, id] }));
  const text = typed.trim(), count = state === 'done' && mine ? monthView(readBudget(), day).tried.length : 0;
  const row = 'flex min-h-12 items-center justify-between gap-3 py-1.5 text-[15px] leading-[1.4]';

  return (
    <section aria-label="One small change today" className="mt-4 rounded-card bg-violet-soft p-[18px] pb-2">
      <div className="flex items-baseline justify-between gap-3 text-sm"><h2 className="font-medium text-violet-ink">One small change today</h2>{!b.on && <span className="text-ink-2">Off</span>}</div>
      {b.on && (now ? <>
        <p className={`mt-1.5 text-[22px] font-medium leading-[1.3] text-pretty [overflow-wrap:anywhere] ${state === 'skip' ? 'text-ink-2' : ''}`}>{now.text}</p>
        {state ? (
          <div className="mt-2.5 flex min-h-12 items-center justify-between gap-3">
            <p role="status">{state === 'done' ? `Done.${count ? ` That is ${count} new ${count === 1 ? 'thing' : 'things'} this month.` : ''}` : 'Not today. A new one comes tomorrow.'}</p>
            <button type="button" onClick={() => back(now)} className={`${plain} flex-none`}>Undo</button>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2.5">
            <button type="button" onClick={() => done(now)} className={`${primary} flex-1`}>Done</button>
            <button type="button" onClick={() => change((x) => another(x, day, now))} className={second}>Another</button>
            <button type="button" onClick={() => change((x) => answer(x, day, now, 'skip'))} className={plain}>Not today</button>
          </div>
        )}
      </> : <p className="mt-2 text-[15px] text-ink-2">Every suggestion is switched off.</p>)}
      {lost && <p role="alert" className="mt-2 text-[15px] text-amber">This browser is not saving changes here.</p>}

      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 flex min-h-11 w-full items-center justify-between text-left text-sm text-ink-2"><span>Choose suggestions</span><span aria-hidden="true" className="text-base">{open ? '−' : '+'}</span></button>
      {open && (
        <div className="border-t border-line-2 pb-3">
          <label className={`${row} font-medium`}>Show one each day<input type="checkbox" checked={b.on} onChange={() => change((x) => ({ ...x, on: !x.on }))} className="size-6 flex-none accent-violet" /></label>
          <form className="my-1.5 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); if (text) change((x) => ({ ...x, own: [...x.own, { id: crypto.randomUUID(), text }] })); setTyped(''); }}>
            <input aria-label="Your own suggestion" placeholder="Add your own" maxLength={160} value={typed} onChange={(e) => setTyped(e.target.value)} className={field} />
            <button type="submit" disabled={!text} className={second}>Add</button>
          </form>
          <ul className="divide-y divide-line-2">
            {b.own.map((i) => <li key={i.id} className={`${row} text-amber`}><span className="[overflow-wrap:anywhere]">{i.text}</span><button type="button" aria-label={`Remove ${i.text}`} onClick={() => change((x) => ({ ...x, own: x.own.filter((o) => o.id !== i.id) }))} className="min-h-11 min-w-11 flex-none text-lg text-ink-2">×</button></li>)}
            {BREAKS.map((i) => <li key={i.id}><label className={row}><span>{i.text}{i.weekday && <span className="text-ink-2"> · weekdays</span>}</span><input type="checkbox" checked={!b.off.includes(i.id)} onChange={() => flip(i.id)} className="size-6 flex-none accent-violet" /></label></li>)}
          </ul>
          <p className={`mt-2.5 ${note}`}>When your location shows a repeated route or place, a change to it comes first. What you mark Done counts as a new thing in Explore. {listsText(sync)}</p>
        </div>
      )}
    </section>
  );
}
