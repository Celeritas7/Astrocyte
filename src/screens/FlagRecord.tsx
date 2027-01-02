import { Screen, OwnTag } from '../components/ui';
import { dayLabel } from '../lib/autopilot';
import { tally, type FlagItem } from '../lib/flags';

const month = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const date = (d: string) => `${dayLabel(d)} ${month(d)}`;

/** Right and Wrong, or the answer already given. */
export function AnswerRow({ item, onRight, onWrong, onUndo }: { item: FlagItem; onRight: () => void; onWrong: () => void; onUndo: () => void }) {
  if (item.said) return (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-[13px] font-medium ${item.said === 'right' ? 'text-violet-ink' : 'text-amber'}`}>You said {item.said}</span>
      <button type="button" onClick={onUndo} className="-mr-3 min-h-11 px-3 text-[13px] text-ink-2">Change answer</button>
    </div>
  );
  return (
    <div className="flex gap-2.5">
      <button type="button" onClick={onRight} className="h-11 flex-1 border border-violet text-[13px] font-medium text-violet-ink">Right</button>
      <button type="button" onClick={onWrong} className="h-11 flex-1 border border-amber text-[13px] font-medium text-amber">Wrong</button>
    </div>
  );
}

export function FlagRecord({ list, onBack, onRight, onWrong, onUndo }: {
  list: FlagItem[]; onBack: () => void; onRight: (f: FlagItem) => void; onWrong: (f: FlagItem) => void; onUndo: (f: FlagItem) => void;
}) {
  const t = tally(list), answered = t.right + t.wrong;
  return (
    <Screen className="pb-8">
      <button type="button" onClick={onBack} className="-ml-1 -mt-2 min-h-11 min-w-11 self-start px-1 text-left text-base text-ink-2">‹ Back</button>
      <div className="mt-2 flex items-center justify-between gap-3"><h1 className="text-[22px] font-medium leading-tight">Flag record</h1><OwnTag>Your answers</OwnTag></div>
      <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">
        {answered ? `${t.right} of ${answered} answered ${answered === 1 ? 'flag was' : 'flags were'} right.` : list.length ? 'No flag answered yet.' : 'No flag yet. Each one is added here on the day it first shows.'}{t.open ? ` ${t.open} open.` : ''}
      </p>
      <p className="mt-1.5 text-[13px] leading-[1.45] text-ink-3">Right means it matches what happened, not that the pattern is good or bad. Only F1 can raise flags so far.</p>

      <ul className="mt-5 flex flex-col gap-3">
        {list.map((f) => (
          <li key={f.id} className={`rounded-card border border-line-2 bg-panel px-4 pt-3.5 ${f.said ? 'pb-1.5' : 'pb-3.5'}`}>
            <div className="label flex justify-between gap-3 text-ink-3"><span>{f.dim} · {date(f.first)}{f.last !== f.first ? ` – ${date(f.last)}` : ''}</span><span>{f.confidence.toFixed(2)}</span></div>
            <p className="mt-2.5 text-[15px] font-medium leading-[1.4] text-pretty">{f.claim}</p>
            {f.summary && <p className="mt-1 text-[13px] leading-[1.45] text-ink-2">{f.summary}</p>}
            {f.said === 'wrong' && (f.ground || f.text) && <p className="mt-2 text-[13px] leading-[1.45] text-ink-2">{[f.ground, f.text && `“${f.text}”`].filter(Boolean).join(' · ')}</p>}
            <div className={f.said ? 'mt-1' : 'mt-3'}><AnswerRow item={f} onRight={() => onRight(f)} onWrong={() => onWrong(f)} onUndo={() => onUndo(f)} /></div>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
