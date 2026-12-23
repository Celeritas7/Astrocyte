import type { TodayData } from '../types';
import { whyNot, type Novelty as Reading } from '../lib/novelty';
import { NeuronMarker } from './Neural';

function Scale({ value, median }: { value: number; median: number | null }) {
  return (
    <>
      <div className="relative mt-[18px] h-3.5">
        <div className="absolute inset-x-0 top-1.5 h-px bg-line-2" />
        {median != null && <div className="absolute top-0.5 h-[9px] w-px bg-ink-4" style={{ left: `${median * 100}%` }} />}
        <NeuronMarker at={value} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] leading-none text-ink-3"><span>repetition</span><span>novel</span></div>
    </>
  );
}

/** One bar per day, today last. A day without a reading is a dashed box, never a low bar. */
function Bars({ values, label }: { values: (number | null)[]; label?: string }) {
  return (
    <>
      <div className="mt-3.5 flex h-[30px] items-end gap-1" role={label ? 'img' : undefined} aria-label={label}>
        {values.map((v, i) => (v == null
          ? <div key={i} className="h-full flex-1 border border-dashed border-line-2" />
          : <div key={i} className={`min-h-0.5 flex-1 ${i === values.length - 1 ? 'bg-violet' : 'bg-line-2'}`} style={{ height: `${v * 100}%` }} />))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] leading-none text-ink-3">
        <span>−{values.length} d</span>{values.includes(null) && <span>dashed = no reading</span>}<span>today</span>
      </div>
    </>
  );
}

/** From data/mock.ts, for the ?day and ?data previews. */
export function SampleNovelty({ d, showHistory }: { d: TodayData; showHistory: boolean }) {
  return (
    <div className="pt-4">
      <div className="label flex justify-between gap-3 text-ink-3"><span>Novelty · today</span><span>{d.sources}</span></div>
      <div className="mt-3.5 flex items-baseline gap-3.5">
        <span className="font-mono text-[44px] leading-none tracking-[-.02em]">{d.novelty.toFixed(2)}</span>
        <span className="font-mono text-xs leading-[1.3] text-ink-2">14-day median {d.median.toFixed(2)}<br />{d.note}</span>
      </div>
      <Scale value={d.novelty} median={d.median} />
      {showHistory && d.history && <Bars values={d.history} />}
    </div>
  );
}

/** From the user's own stays. */
export function Novelty({ n, loading, onLookBack }: { n: Reading | null; loading: boolean; onLookBack: () => void }) {
  const t = n?.today;
  return (
    <section aria-label="Novelty" className="mt-6 border-t border-line pt-3.5">
      <div className="label flex justify-between gap-3 text-ink-3"><span>Novelty · today</span><span>Location</span></div>
      {n && t && t.value != null ? (
        <>
          <div className="mt-3.5 flex items-baseline gap-3.5">
            <span className="font-mono text-[44px] leading-none tracking-[-.02em]">{t.value.toFixed(2)}</span>
            <span className="font-mono text-xs leading-[1.3] text-ink-2">{n.median != null && <>median {n.median.toFixed(2)}<br /></>}compared with {t.base} days</span>
          </div>
          <Scale value={t.value} median={n.median} />
        </>
      ) : (
        <>
          <p className="mt-3.5 font-mono text-[22px] leading-none text-ink-2">{!n && loading ? 'Reading…' : 'No reading'}</p>
          {t && <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">{whyNot(t)}</p>}
          {n?.last && <p className="mt-1 font-mono text-[11px] leading-[1.4] text-ink-3">Last reading {n.last.label} · {n.last.value!.toFixed(2)}</p>}
        </>
      )}
      {n && <Bars values={n.days.map((d) => d.value)} label={n.days.map((d) => `${d.label}: ${d.value == null ? 'no reading' : d.value.toFixed(2)}`).join(', ')} />}
      {t?.value != null && <p className="mt-3 text-[13px] leading-[1.45] text-ink-3">Share of your recorded time since 06:00 spent somewhere you usually weren't at that hour. All unnamed stops count as one place.</p>}
      <button type="button" onClick={onLookBack} className="mt-3 flex h-11 w-full items-center justify-between border border-line-2 px-4 text-[13px] font-medium">Look back by month<span aria-hidden="true" className="font-mono text-ink-3">›</span></button>
    </section>
  );
}
