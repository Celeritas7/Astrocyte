import { useEffect, useState } from 'react';
import { readAround, soon } from '../lib/around';
import { today } from '../lib/habits';
import { SYNCED } from '../lib/sync';

const away = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

/** The nearest deadlines and plans from Around you, on Today. Nothing when none is near. */
export function AroundSoon({ userId, onOpen }: { userId: string | null; onOpen: () => void }) {
  const [a, setA] = useState(readAround);
  useEffect(() => { const pulled = () => setA(readAround()); window.addEventListener(SYNCED, pulled); return () => window.removeEventListener(SYNCED, pulled); }, []);
  const near = userId && a.user && a.user !== userId ? [] : soon(a.list, today());
  if (!near.length) return null;
  return (
    <button type="button" aria-label={`Around you: ${near.length} soon`} onClick={onOpen} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 border border-line-2 px-4 py-2.5 text-left">
      <span className="min-w-0">{near.slice(0, 2).map(({ item, what, days }) => <span key={item.id} className="block text-[13px] leading-[1.5] [overflow-wrap:anywhere]"><span className="text-amber">{what === 'apply' ? `Apply ${days > 1 ? '' : 'by '}${away(days).replace('in ', 'within ')}` : `Going ${away(days)}`}</span> · {item.title}</span>)}
        {near.length > 2 && <span className="block text-[13px] leading-[1.5] text-ink-3">and {near.length - 2} more</span>}</span>
      <span aria-hidden="true" className="text-ink-3">›</span>
    </button>
  );
}
