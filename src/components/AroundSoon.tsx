import { useEffect, useState } from 'react';
import { readAround, soon, unseen } from '../lib/around';
import { today } from '../lib/habits';
import { SYNCED } from '../lib/sync';

const away = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

/** New finds from Akatsuki, and the nearest deadlines and plans from Around you, on Today. Nothing when there are none. */
export function AroundSoon({ userId, onOpen }: { userId: string | null; onOpen: () => void }) {
  const [a, setA] = useState(readAround);
  useEffect(() => { const pulled = () => setA(readAround()); window.addEventListener(SYNCED, pulled); return () => window.removeEventListener(SYNCED, pulled); }, []);
  const list = userId && a.user && a.user !== userId ? [] : a.list, near = soon(list, today()), fresh = unseen(list, today()).length;
  if (!near.length && !fresh) return null;
  const line = 'block text-[13px] leading-[1.5] [overflow-wrap:anywhere]';
  return (
    <button type="button" aria-label={`Around you: ${[fresh && `${fresh} new`, near.length && `${near.length} soon`].filter(Boolean).join(', ')}`} onClick={onOpen} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 border border-line-2 px-4 py-2.5 text-left">
      <span className="min-w-0">
        {fresh > 0 && <span className={line}><span className="text-violet-ink">{fresh} new</span> · Around you, from Akatsuki</span>}
        {near.slice(0, 2).map(({ item, what, days }) => <span key={item.id} className={line}><span className="text-amber">{what === 'apply' ? `Apply ${days > 1 ? '' : 'by '}${away(days).replace('in ', 'within ')}` : `Going ${away(days)}`}</span> · {item.title}</span>)}
        {near.length > 2 && <span className={`${line} text-ink-3`}>and {near.length - 2} more</span>}</span>
      <span aria-hidden="true" className="text-ink-3">›</span>
    </button>
  );
}
