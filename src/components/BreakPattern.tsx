import { useEffect, useState } from 'react';
import type { Pattern } from '../lib/autopilot';
import { BREAKS, BREAKS_KEY, another, answer, budgetId, changeBreaks, pick, readBreaks, undo, type Break, type Breaks } from '../lib/breaks';
import { add, changeBudget, remove } from '../lib/budget';
import { today as localDay } from '../lib/habits';
import { load } from '../lib/store';
import { META, SYNCED } from '../lib/sync';
import { listsText, useSyncState } from '../lib/useSync';

const quiet = 'min-h-11 flex-1 border border-line-2 px-2 text-[13px] font-medium text-ink-2';

/** One small suggestion a day. Passing on it has no effect; doing it counts as one new thing in the budget. */
export function BreakPattern({ pattern, userId }: { /** The user's own repeated route or place, when there is one. */ pattern: Pattern | null; userId: string | null }) {
  const [b, setB] = useState<Breaks>(readBreaks);
  const [day, setDay] = useState(localDay);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [lost, setLost] = useState(false);
  const sync = useSyncState();
  useEffect(() => {
    const front = () => setDay(localDay());
    const stored = (e: StorageEvent) => { if (e.key === BREAKS_KEY) setB(readBreaks()); };
    const pulled = () => setB(readBreaks());
    document.addEventListener('visibilitychange', front); window.addEventListener('storage', stored); window.addEventListener(SYNCED, pulled);
    return () => { window.removeEventListener(SYNCED, pulled); document.removeEventListener('visibilitychange', front); window.removeEventListener('storage', stored); };
  }, []);
  if (userId && b.user && b.user !== userId) return null; // another account's answers

  const change = (f: (x: Breaks) => Breaks) => { const next = changeBreaks(f, userId, day); setLost(!next); setB(next ?? f); };
  // Like the Budget tab: a budget synced with another account is left alone.
  const owner = load<{ user?: string } | null>(META, null)?.user, mine = !userId || !owner || owner === userId;
  const now = pick(b, day, pattern), state = b.days[day]?.state;
  const done = (i: Break) => { change((x) => answer(x, day, i, 'done')); if (mine) changeBudget((l) => add(l, { id: budgetId(day, i.id), day, at: new Date().toISOString(), note: i.text })); };
  const back = (i: Break) => { if (state === 'done' && mine) changeBudget((l) => remove(l, budgetId(day, i.id))); change((x) => undo(x, day)); };
  const flip = (id: string) => change((x) => ({ ...x, off: x.off.includes(id) ? x.off.filter((o) => o !== id) : [...x.off, id] }));
  const text = typed.trim();

  return (
    <section aria-label="Break the pattern" className="mt-5 border border-line-2 bg-panel p-4 pb-1.5">
      <div className="label flex justify-between gap-3"><h2 className="text-violet-ink">Break the pattern</h2><span className="text-ink-3">{b.on ? 'Today' : 'Off'}</span></div>
      {b.on && (now ? <>
        <p className={`mt-3 text-[17px] font-medium leading-[1.35] text-pretty [overflow-wrap:anywhere] ${state === 'skip' ? 'text-ink-3' : ''}`}>{now.text}</p>
        {state ? (
          <div className="mt-1.5 flex items-center justify-between gap-3 text-[13px] text-ink-2">
            <p role="status">{state === 'done' ? (mine ? 'Done. Counted in Budget.' : 'Done.') : 'Not today. A new one comes tomorrow.'}</p>
            <button type="button" onClick={() => back(now)} className="min-h-11 flex-none px-2 font-medium text-amber">Undo</button>
          </div>
        ) : (
          <div className="mt-3.5 flex gap-2">
            <button type="button" onClick={() => done(now)} className="min-h-11 flex-1 border border-violet px-2 text-[13px] font-medium text-violet-ink">Done</button>
            <button type="button" onClick={() => change((x) => another(x, day, now))} className={quiet}>Another one</button>
            <button type="button" onClick={() => change((x) => answer(x, day, now, 'skip'))} className={quiet}>Not today</button>
          </div>
        )}
      </> : <p className="mt-3 text-[13px] leading-[1.45] text-ink-2">Every suggestion is switched off.</p>)}
      {lost && <p role="alert" className="mt-2 text-[13px] leading-[1.45] text-amber">This browser is not saving changes here.</p>}

      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 flex min-h-11 w-full items-center justify-between text-left text-[13px] text-ink-3"><span>Choose suggestions</span><span aria-hidden="true">{open ? '−' : '+'}</span></button>
      {open && (
        <div className="border-t border-line pb-3">
          <label className="flex min-h-11 items-center justify-between gap-3 text-[13px]">Show one each day<input type="checkbox" checked={b.on} onChange={() => change((x) => ({ ...x, on: !x.on }))} className="size-5 flex-none accent-violet" /></label>
          <form className="my-1.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text) change((x) => ({ ...x, own: [...x.own, { id: crypto.randomUUID(), text }] })); setTyped(''); }}>
            <input aria-label="Your own suggestion" placeholder="Add your own" maxLength={160} value={typed} onChange={(e) => setTyped(e.target.value)} className="h-11 w-full min-w-0 border border-line-2 bg-transparent px-3 text-base text-amber placeholder:text-ink-3" />
            <button type="submit" disabled={!text} className="min-h-11 border border-line-2 px-4 text-[13px] text-ink-2 disabled:opacity-40">Add</button>
          </form>
          <ul>
            {b.own.map((i) => <li key={i.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-line text-[13px] text-amber"><span className="py-2 [overflow-wrap:anywhere]">{i.text}</span><button type="button" aria-label={`Remove ${i.text}`} onClick={() => change((x) => ({ ...x, own: x.own.filter((o) => o.id !== i.id) }))} className="min-h-11 flex-none pl-3 text-ink-2">Remove</button></li>)}
            {BREAKS.map((i) => <li key={i.id} className="border-b border-line"><label className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-[13px] text-ink-2"><span>{i.text}{i.weekday && <span className="text-ink-3"> · Mon to Fri</span>}</span><input type="checkbox" checked={!b.off.includes(i.id)} onChange={() => flip(i.id)} className="size-5 flex-none accent-violet" /></label></li>)}
          </ul>
          <p className="mt-2.5 text-xs leading-[1.5] text-ink-3">When your location shows a repeated route or place, a change to it comes first. What you mark Done goes to Budget. {listsText(sync)}</p>
        </div>
      )}
    </section>
  );
}
