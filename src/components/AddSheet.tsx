import { useEffect, useRef, useState } from 'react';
import { add, changeBudget, edit, monthView, readBudget, remove } from '../lib/budget';
import { today } from '../lib/habits';
import type { LogKind } from '../lib/log';
import { budgetIsMine } from '../lib/useLists';
import { Go, List, field, plain, second } from './kit';

const LOGS: [LogKind, string][] = [['Decision', 'A decision I made'], ['Claim accepted', 'Something I was told and believed'], ['Adopted', 'Something I picked up from others']];

/** Behind the + in the menu: what can be written down from anywhere. */
export function AddSheet({ userId, start = false, onLog, onClose }: { userId: string | null; /** Open with one new thing already counted, for the +1 in Explore. */ start?: boolean; onLog: (k: LogKind) => void; onClose: () => void }) {
  const [id, setId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const mine = budgetIsMine(userId), panel = useRef<HTMLDivElement>(null), began = useRef(false);
  const count = () => {
    const now = today(), key = crypto.randomUUID();
    changeBudget((l) => add(l, { id: key, day: now, at: new Date().toISOString() })); setId(key); setText('');
  };
  useEffect(() => { panel.current?.focus(); if (start && mine && !began.current) { began.current = true; count(); } }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const n = monthView(readBudget(), today()).tried.length;
  return (
    <div role="dialog" aria-modal="true" aria-label="Add" onClick={onClose} className="fixed inset-0 z-50 flex flex-col justify-end bg-ink-1/50">
      <div ref={panel} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[20px] bg-bg px-5 pt-[22px] outline-none pb-[max(env(safe-area-inset-bottom),20px)]">
        {id ? <>
          <h2 className="text-[22px] font-semibold leading-tight">Counted</h2>
          <p role="status" className="mt-1 text-[15px] text-ink-2">{n} new {n === 1 ? 'thing' : 'things'} this month.</p>
          <input aria-label="What was it? Optional" placeholder="What was it? (optional)" maxLength={200} value={text} onChange={(e) => { setText(e.target.value); changeBudget((l) => edit(l, id, { note: e.target.value })); }} className={`${field} mt-4`} />
          <div className="mt-3 flex gap-2.5"><button type="button" onClick={onClose} className={`${second} flex-1`}>Close</button><button type="button" onClick={() => { changeBudget((l) => remove(l, id)); onClose(); }} className={`${plain} px-4`}>Undo</button></div>
        </> : <>
          <h2 className="mb-3.5 text-[22px] font-semibold leading-tight">Add</h2>
          <List>
            {mine && <Go onClick={count}>I tried something new</Go>}
            {LOGS.map(([k, label]) => <Go key={k} onClick={() => onLog(k)}>{label}</Go>)}
          </List>
          <button type="button" onClick={onClose} className={`${second} mt-3 w-full`}>Close</button>
        </>}
      </div>
    </div>
  );
}
