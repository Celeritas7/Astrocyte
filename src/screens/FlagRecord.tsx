import { dayLabel } from '../lib/autopilot';
import { tally, type FlagItem } from '../lib/flags';
import { REASONS, sayClaim, saySummary } from '../lib/words';
import { Page, card, plain, second } from '../components/kit';

const month = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const date = (d: string) => `${dayLabel(d)} ${month(d)}`;

/** The two answers, or the one already given. */
export function AnswerRow({ item, onRight, onWrong, onUndo }: { item: FlagItem; onRight: () => void; onWrong: () => void; onUndo: () => void }) {
  if (item.said) return (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-[15px] font-medium ${item.said === 'right' ? 'text-violet-ink' : 'text-amber'}`}>You said: {item.said === 'right' ? 'that is right' : 'not right'}</span>
      <button type="button" onClick={onUndo} className={`${plain} flex-none`}>Change</button>
    </div>
  );
  return (
    <div className="flex gap-2.5">
      <button type="button" onClick={onRight} className={`${second} flex-1`}>That is right</button>
      <button type="button" onClick={onWrong} className={`${second} flex-1`}>Not right</button>
    </div>
  );
}

export function FlagRecord({ list, onBack, onRight, onWrong, onUndo }: {
  list: FlagItem[]; onBack: () => void; onRight: (f: FlagItem) => void; onWrong: (f: FlagItem) => void; onUndo: (f: FlagItem) => void;
}) {
  const t = tally(list), answered = t.right + t.wrong;
  const sub = answered ? `You said ${t.right} of ${answered} ${answered === 1 ? 'was' : 'were'} right.${t.open ? ` ${t.open} without your answer.` : ''}` : list.length ? 'Right means it matches what happened. It does not mean good or bad.' : 'Nothing yet. Something is added on the day it first shows on Mirror.';
  return (
    <Page title="What Astrocyte noticed" back="Mirror" onBack={onBack} sub={sub}>
      <ul className="mt-4 flex flex-col gap-3">
        {list.map((f) => (
          <li key={f.id} className={`${card} px-4 pt-3.5 ${f.said ? 'pb-1.5' : 'pb-4'}`}>
            <p className="text-sm text-ink-2">{date(f.first)}{f.last !== f.first ? ` – ${date(f.last)}` : ''}</p>
            <p className="mt-1 text-[17px] font-medium leading-[1.4] text-pretty">{sayClaim(f.claim, f.summary)}</p>
            {saySummary(f.summary).map((s) => <p key={s} className="text-[15px] leading-[1.45] text-ink-2">{s}</p>)}
            {f.said === 'wrong' && (f.ground || f.text) && <p className="mt-2 text-[15px] leading-[1.45] text-ink-2 [overflow-wrap:anywhere]">{[f.ground && (REASONS[f.ground] ?? f.ground), f.text && `“${f.text}”`].filter(Boolean).join(' · ')}</p>}
            <div className={f.said ? 'mt-1' : 'mt-3.5'}><AnswerRow item={f} onRight={() => onRight(f)} onWrong={() => onWrong(f)} onUndo={() => onUndo(f)} /></div>
          </li>
        ))}
      </ul>
    </Page>
  );
}
