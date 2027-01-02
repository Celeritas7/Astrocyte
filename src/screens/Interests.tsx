import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fromAkatsuki, taste } from '../lib/around';
import { COPY_FAILED, useCopy } from '../lib/copy';
import { DAYS, MINUTES, TOPICS, addInterest, aroundPrompt, changePrompts, dropInterest, hasInterest, type Around } from '../lib/prompts';
import { useFinds, usePrompts } from '../lib/useLists';
import { listsText, useSyncState } from '../lib/useSync';
import { PasteAnswer } from '../components/finds';
import { H2, List, NotSaving, Page, field, note, primary, second } from '../components/kit';

const bare = 'min-h-11 min-w-0 flex-1 rounded-lg bg-transparent text-right text-base placeholder:text-ink-3 [text-align-last:right]';
const Line = ({ name, children }: { name: string; children: ReactNode }) => <li><label className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-1.5 text-base"><span className="flex-none">{name}</span>{children}</label></li>;

/** What the user likes, where and when, and the search itself. Every change is saved at once. */
export function Interests({ userId = null, onBack, onPasted }: { userId?: string | null; onBack: () => void; /** After finds were added. */ onPasted: () => void }) {
  const { saved, other, lost, change } = usePrompts(userId), finds = useFinds(userId), sync = useSyncState();
  const [typed, setTyped] = useState('');
  const [hand, setHand] = useState(false);
  const [paste, setPaste] = useState(false);
  const [whole, setWhole] = useState(false);
  const { copied, failed, copy } = useCopy();
  /** Typed but not added yet: it is added when the page closes too, such as with the phone's Back. */
  const pending = useRef('');
  pending.current = typed;
  useEffect(() => () => {
    const t = pending.current;
    if (t.trim()) changePrompts((s) => ({ ...s, around: { ...s.around, interests: addInterest(s.around.interests, t) } }), userId);
  }, [userId]);

  if (other) return <Page title="My interests" back="Explore" onBack={onBack}><p className="mt-4 text-[15px] text-ink-2">The interests on this device belong to a different account, so they are not shown.</p></Page>;

  const a = saved.around, set = (p: Partial<Around>) => change((s) => ({ ...s, around: { ...s.around, ...p } }));
  const likes = (f: (l: string[]) => string[]) => change((s) => ({ ...s, around: { ...s.around, interests: f(s.around.interests) } }));
  const addTyped = () => { if (typed.trim()) likes((l) => addInterest(l, typed)); setTyped(''); };
  const chips = [...a.interests.filter((i) => !hasInterest(TOPICS, i)), ...TOPICS];
  const question = aroundPrompt(a, finds.today, finds.other ? undefined : taste(finds.list));
  const friday = finds.list.some(fromAkatsuki), show = whole || failed === 'question';

  return (
    <Page title="My interests" back="Explore" onBack={onBack} sub="Tap what you like. It saves by itself.">
      {lost && <NotSaving />}
      <form className="mb-3.5 mt-4 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
        {/* Added when the field is left. Switching to another app keeps the field active, so a half-typed word waits. */}
        <input aria-label="Add an interest" placeholder="Something else? Type it" maxLength={60} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={(e) => { if (document.activeElement !== e.target) addTyped(); }} className={field} />
        {typed.trim() && <button type="submit" className={primary}>Add</button>}
      </form>
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => { const on = hasInterest(a.interests, c); return (
          <button key={c} type="button" aria-pressed={on} onClick={() => likes((l) => (on ? dropInterest(l, c) : addInterest(l, c)))}
            className={`min-h-[46px] rounded-full border px-4 text-[15px] [overflow-wrap:anywhere] ${on ? 'border-violet bg-violet font-medium text-white' : 'border-line-2 bg-panel text-ink-2'}`}>{on && <span aria-hidden="true">✓ </span>}{c}</button>
        ); })}
      </div>

      <H2>Where and when</H2>
      <List>
        <Line name="Near"><input value={a.near} maxLength={100} placeholder="Station or city" onChange={(e) => set({ near: e.target.value })} className={bare} /></Line>
        <Line name="Travel up to"><select value={a.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className={bare}>{MINUTES.map((m) => <option key={m} value={m}>{m} min</option>)}</select></Line>
        <Line name="Look ahead"><select value={a.days} onChange={(e) => set({ days: Number(e.target.value) })} className={bare}>{DAYS.map((d) => <option key={d} value={d}>{d} days</option>)}</select></Line>
        <Line name="Free on"><input value={a.free} maxLength={100} placeholder="Any day" onChange={(e) => set({ free: e.target.value })} className={bare} /></Line>
        <Line name="Budget"><input value={a.budget} maxLength={60} placeholder="Any" onChange={(e) => set({ budget: e.target.value })} className={bare} /></Line>
      </List>

      <H2>Search</H2>
      <List>
        <li className="flex min-h-[60px] items-center justify-between gap-3.5 px-4 py-2.5"><span>Every Friday, by Akatsuki<span className="block text-sm text-ink-2">Finds appear in Explore</span></span><span className="text-right text-[15px] text-ink-2">{friday ? 'On' : 'Not connected yet'}</span></li>
        <li>
          <button type="button" aria-expanded={hand} onClick={() => setHand(!hand)} className="flex min-h-[60px] w-full items-center justify-between rounded-none px-4 text-left"><span>Search by hand now</span><span aria-hidden="true" className="text-xl text-ink-2">{hand ? '−' : '+'}</span></button>
          {hand && <div className="px-4 pb-4">
            <p className="text-[15px] leading-[1.45] text-ink-2">Copy the question, ask any AI app that can search the web, then paste its answer here.</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => copy('question', question)} className={`${primary} flex-1 whitespace-nowrap`}>{copied === 'question' ? 'Copied ✓' : '1. Copy question'}</button>
              <button type="button" aria-expanded={paste} onClick={() => setPaste(!paste)} className={`${second} flex-1 whitespace-nowrap`}>2. Paste answer</button>
            </div>
            <div role="status">{failed === 'question' ? <p className={`mt-2.5 ${note}`}>{COPY_FAILED}</p> : !a.near.trim() && <p className={`mt-2.5 ${note}`}>“Near” is empty, so the question has a gap for you to fill in.</p>}</div>
            {paste && <PasteAnswer list={finds.list} today={finds.today} onAdd={(n) => { finds.insert(n); onPasted(); }} onClose={() => setPaste(false)} />}
            <button type="button" aria-expanded={show} onClick={() => setWhole(!show)} className="mt-1 min-h-11 text-[15px] text-violet-ink">{show ? 'Hide the question' : 'See the question'}</button>
            {show && <p data-prompt className="whitespace-pre-line rounded-card bg-bg p-4 text-sm leading-[1.5] text-ink-2 select-text [overflow-wrap:anywhere]">{question}</p>}
          </div>}
        </li>
      </List>
      <p className={`mt-4 ${note}`}>{listsText(sync)} When you paste the question, the other app sees what is in it.</p>
    </Page>
  );
}
