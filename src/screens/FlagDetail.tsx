import type { FlagItem } from '../lib/flags';
import { REASONS, sayClaim, sayDay, saySummary } from '../lib/words';
import type { Flag } from '../types';
import { H2, List, Page, card, note } from '../components/kit';
import { AnswerRow } from './FlagRecord';

/** The days behind what repeats. */
export function FlagDetail({ flag, home, item, onBack, onWrong, onRight, onUndo }: { flag: Flag; /** The way ends at home. */ home: boolean; /** Its place in the record. */ item: FlagItem | null; onBack: () => void; onWrong: () => void; onRight: () => void; onUndo: () => void }) {
  const [time, ...rest] = saySummary(flag.summary), e = flag.evidence;
  return (
    <Page title={sayClaim(flag.claim, flag.summary, home)} back="Mirror" onBack={onBack} sub={[time, ...rest].map((t) => <span key={t} className="block">{t}</span>)}>
      <H2>The days</H2>
      <List>
        {e.days.map((d) => (
          <li key={d.day} className="flex min-h-[52px] items-center gap-3.5 px-4 py-2 text-base">
            <span aria-hidden="true" className={`size-3 flex-none rounded-full ${d.time ? 'bg-violet' : 'border-2 border-ink-4'}`} />
            <span className="w-[62px] flex-none">{d.day}</span>
            <span className={`min-w-0 flex-1 ${d.time ? 'tabular-nums' : 'text-ink-2'}`}>{d.time ?? sayDay(d.note)}{!!d.short && <span className="text-sm text-ink-2"> · {d.short} short stop{d.short === 1 ? '' : 's'}</span>}</span>
          </li>
        ))}
      </List>
      {flag.caveat && <p className={`mt-3 ${note}`}>{flag.caveat}</p>}

      {item && <>
        <H2>Is this right?</H2>
        <section className={`${card} p-4`}>
          <p className={`mb-3 ${note}`}>Right means it matches what happened. It does not mean good or bad.</p>
          <AnswerRow item={item} onRight={onRight} onWrong={onWrong} onUndo={onUndo} />
          {item.said === 'wrong' && (item.ground || item.text) && <p className="mt-1 text-[15px] leading-[1.45] text-ink-2 [overflow-wrap:anywhere]">{[item.ground && (REASONS[item.ground] ?? item.ground), item.text && `“${item.text}”`].filter(Boolean).join(' · ')}</p>}
        </section>
      </>}

      <details className="mt-5 text-[15px]">
        <summary className="flex min-h-11 cursor-pointer items-center text-ink-2">How this is worked out</summary>
        <p className={note}>{flag.sampleNote}. Confidence {flag.confidence.toFixed(2)}; it grows with the number of days recorded. It shows here when both strength and confidence reach 0.60.</p>
      </details>
    </Page>
  );
}
