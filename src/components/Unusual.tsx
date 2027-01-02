import type { Novelty } from '../lib/novelty';
import { percent, unusual } from '../lib/words';
import { H2, card } from './kit';

/** How different each of the last 14 days was from the days before it: bars, and one sentence. */
export function Unusual({ n, loading, firsts, onDays }: { n: Novelty | null; loading: boolean; /** Places visited for the first time in these days. */ firsts: string[]; onDays: () => void }) {
  const said = n && unusual(n.days), any = !!n?.days.some((d) => d.value != null);
  return (
    <section aria-label="Out of the usual">
      <H2 side="Last 14 days">Out of the usual</H2>
      <div className={`${card} overflow-hidden pt-4`}>
        <div className="px-4">
          {n && said ? <>
            {any && <><div role="img" aria-label={n.days.map((d) => `${d.label}: ${d.value == null ? 'not enough recorded' : percent(d.value)}`).join(', ')} className="flex h-[70px] items-end gap-1.5">
              {n.days.map((d) => <i key={d.day} className={`flex-1 rounded-[3px] ${d.value == null ? 'border-b-2 border-dashed border-ink-4' : said.top.includes(d.day) ? 'bg-violet' : 'bg-line-2'}`} style={d.value == null ? undefined : { height: `${Math.max(5, d.value * 100)}%` }} />)}
            </div>
            <div className="mt-1.5 flex justify-between text-sm text-ink-3"><span>{n.days[0].label}</span><span>Today</span></div></>}
            <p className={`${any ? 'mt-2.5 ' : ''} text-[17px] leading-[1.4] text-pretty`}>{said.text}</p>
            {firsts.length > 0 && <p className="mt-1 text-[15px] leading-[1.45] text-ink-2">First visits: {firsts.slice(0, 3).join(', ')}{firsts.length > 3 ? ` and ${firsts.length - 3} more` : ''}.</p>}
            {any && <p className="mt-1.5 text-sm leading-[1.45] text-ink-2">A tall bar is a day spent where you usually are not at that hour.{n.days.some((d) => d.value == null) ? ' Dashed = too little recorded.' : ''}</p>}
          </> : <p className="text-[15px] text-ink-2">{loading ? 'Reading…' : 'No location yet.'}</p>}
        </div>
        <button type="button" onClick={onDays} className="mt-2.5 flex min-h-[52px] w-full items-center justify-between rounded-none border-t border-line-2 px-4 text-left text-base"><span>See every day</span><span aria-hidden="true" className="text-ink-2">›</span></button>
      </div>
    </section>
  );
}
