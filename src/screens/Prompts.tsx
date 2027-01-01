import { useEffect, useRef, useState } from 'react';
import { OwnTag, Screen } from '../components/ui';
import { readAround, taste } from '../lib/around';
import { today as localDay } from '../lib/habits';
import { DAYS, MINUTES, PROMPTS_KEY, SUGGESTED, TEXT_MAX, addInterest, aroundPrompt, changePrompts, readPrompts, type Around, type Own, type Prompts as Saved } from '../lib/prompts';
import { SYNCED } from '../lib/sync';
import { listsLabel, listsText, useSyncState } from '../lib/useSync';

const field = 'h-11 w-full min-w-0 border border-line-2 bg-transparent px-3 text-base text-amber placeholder:text-ink-3';
const quiet = 'min-h-11 border border-line-2 px-4 text-[13px] text-ink-2';
const main = 'min-h-12 w-full bg-violet px-3.5 text-[15px] font-semibold text-bg disabled:opacity-40';

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

function Editor({ start, onSave, onCancel, onRemove }: { start: Own; onSave: (o: Own) => void; onCancel: () => void; onRemove?: () => void }) {
  const [title, setTitle] = useState(start.title);
  const [text, setText] = useState(start.text);
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-col gap-2.5 py-3">
      <input aria-label="Name of the prompt" placeholder="Name, such as Course deadlines" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      <textarea aria-label="Prompt text" placeholder="What should it ask?" maxLength={TEXT_MAX} rows={7} value={text} onChange={(e) => setText(e.target.value)} className={`${field} h-auto py-2.5 leading-[1.45]`} />
      <div className="flex gap-2.5">
        <button type="button" disabled={!text.trim()} onClick={() => onSave({ ...start, title: title.trim() || 'My prompt', text: text.trim() })} className="min-h-12 flex-1 bg-violet px-3.5 text-[15px] font-semibold text-bg disabled:opacity-40">Save prompt</button>
        <button type="button" onClick={onCancel} className={quiet}>Cancel</button>
      </div>
      {onRemove && <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className="min-h-11 self-start text-[13px] text-ink-2 underline underline-offset-2">{sure ? 'Tap again to remove it' : 'Remove this prompt'}</button>}
    </div>
  );
}

/** Prompts for an AI app that can search the web: one that fills itself in, and the user's own. */
export function Prompts({ userId = null, onBack }: { userId?: string | null; onBack: () => void }) {
  const [saved, setSaved] = useState<Saved>(readPrompts);
  const [lost, setLost] = useState(false);
  const [typed, setTyped] = useState('');
  const [whole, setWhole] = useState(false);
  const sync = useSyncState();
  /** Which prompt was copied last, and whether it worked. */
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null);
  /** The own prompt being edited; 'new' = one that is not saved yet. */
  const [editing, setEditing] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  /** Typed but not added yet: it is added when the screen closes too, such as with the phone's Back. */
  const pending = useRef('');
  pending.current = typed;
  useEffect(() => () => {
    const t = pending.current;
    if (t.trim()) changePrompts((s) => ({ ...s, around: { ...s.around, interests: addInterest(s.around.interests, t) } }), userId);
  }, [userId]);
  useEffect(() => {
    const stored = (e: StorageEvent) => { if (e.key === PROMPTS_KEY) setSaved(readPrompts()); };
    const pulled = () => setSaved(readPrompts());
    window.addEventListener('storage', stored); window.addEventListener(SYNCED, pulled);
    return () => { window.removeEventListener(SYNCED, pulled); window.removeEventListener('storage', stored); window.clearTimeout(timer.current); };
  }, []);

  const back = <button type="button" onClick={onBack} className="-ml-1 flex min-h-11 items-center self-start px-1 font-mono text-xs text-ink-2">‹ Back</button>;
  if (userId && saved.user && saved.user !== userId) return <Screen>{back}<h1 className="mt-2 text-[22px] font-medium leading-tight">Prompts</h1><p className="pt-4 text-[13px] leading-[1.5] text-ink-2">The prompts on this device belong to a different account, so they are not shown.</p></Screen>;

  const change = (f: (p: Saved) => Saved) => { const next = changePrompts(f, userId); setLost(!next); setSaved(next ?? f); };
  const a = saved.around, set = (p: Partial<Around>) => change((s) => ({ ...s, around: { ...s.around, ...p } }));
  const addOne = (t: string) => change((s) => ({ ...s, around: { ...s.around, interests: addInterest(s.around.interests, t) } }));
  const addTyped = () => { if (typed.trim()) addOne(typed); setTyped(''); };
  const around = readAround(), text = aroundPrompt(a, localDay(), !userId || !around.user || around.user === userId ? taste(around.list) : undefined);
  const take = async (id: string, t: string) => {
    const ok = await copy(t);
    setCopied({ id, ok }); window.clearTimeout(timer.current);
    if (ok) timer.current = window.setTimeout(() => setCopied(null), 4000); else if (id === 'around') setWhole(true);
  };
  const store = (o: Own) => { change((s) => ({ ...s, own: s.own.some((x) => x.id === o.id) ? s.own.map((x) => (x.id === o.id ? o : x)) : [...s.own, o] })); setEditing(null); };
  const suggested = SUGGESTED.filter((s) => addInterest(a.interests, s) !== a.interests);
  const failed = 'Copying did not work here. Press and hold the text to select it.';
  const chip = 'flex min-h-11 items-center gap-2 border px-3 text-[13px]';

  return (
    <Screen className="pb-8">
      {back}
      <h1 className="mt-2 text-[22px] font-medium leading-tight">Prompts</h1>
      <div className="mt-2.5"><OwnTag>{listsLabel(sync)}</OwnTag></div>
      <p className="mt-3 text-[13px] leading-[1.45] text-ink-2">Fill in once, copy, and paste into any AI app that can search the web. Then paste its answer into Around you.</p>
      {lost && <p role="alert" className="mt-3 text-[13px] leading-[1.45] text-amber">This browser is not saving changes. They will be gone when you leave this page.</p>}

      <section aria-label="Find things around me" className="mt-6 border border-line-2 bg-panel p-4">
        <h2 className="label text-violet-ink">Find things around me</h2>
        <label className="mt-4 block"><span className="label mb-2 block text-ink-3">Near</span>
          <input value={a.near} maxLength={100} placeholder="Station or city" onChange={(e) => set({ near: e.target.value })} className={field} /></label>

        <div className="label mt-4 mb-2 text-ink-3">Interests</div>
        <div className="flex flex-wrap gap-2">
          {a.interests.map((i) => <button key={i} type="button" aria-label={`Remove ${i}`} onClick={() => set({ interests: a.interests.filter((x) => x !== i) })} className={`${chip} border-amber/60 text-amber [overflow-wrap:anywhere]`}>{i}<span aria-hidden="true" className="text-ink-3">×</span></button>)}
          {suggested.map((i) => <button key={i} type="button" aria-label={`Add ${i}`} onClick={() => addOne(i)} className={`${chip} border-dashed border-line-2 text-ink-2`}>+ {i}</button>)}
        </div>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
          {/* Added when the field is left. Switching to another app keeps the field active, so a half-typed word waits. */}
          <input aria-label="Another interest" placeholder="Another interest" maxLength={60} value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={(e) => { if (document.activeElement !== e.target) addTyped(); }} className={field} />
          <button type="submit" disabled={!typed.trim()} className={`${quiet} disabled:opacity-40`}>Add</button>
        </form>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <label className="block"><span className="label mb-2 block text-ink-3">Next</span>
            <select value={a.days} onChange={(e) => set({ days: Number(e.target.value) })} className={`${field} bg-panel [color-scheme:dark]`}>{DAYS.map((d) => <option key={d} value={d}>{d} days</option>)}</select></label>
          <label className="block"><span className="label mb-2 block text-ink-3">Travel up to</span>
            <select value={a.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className={`${field} bg-panel [color-scheme:dark]`}>{MINUTES.map((m) => <option key={m} value={m}>{m} min</option>)}</select></label>
        </div>
        <label className="mt-4 block"><span className="label mb-2 block text-ink-3">Free on · optional</span>
          <input value={a.free} maxLength={100} placeholder="Weekends, weekday evenings" onChange={(e) => set({ free: e.target.value })} className={field} /></label>
        <label className="mt-4 block"><span className="label mb-2 block text-ink-3">Budget per event · optional</span>
          <input value={a.budget} maxLength={60} placeholder="¥3,000" onChange={(e) => set({ budget: e.target.value })} className={field} /></label>

        <div className="label mt-5 text-ink-3">Your prompt</div>
        <p data-prompt className={`mt-2 whitespace-pre-line border-l-2 border-violet pl-3 text-[13px] leading-[1.5] text-ink-2 select-text [overflow-wrap:anywhere] ${whole ? '' : 'line-clamp-5'}`}>{text}</p>
        <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="min-h-11 text-[13px] text-ink-2 underline underline-offset-2">{whole ? 'Show less' : 'Show all of it'}</button>
        <button type="button" onClick={() => take('around', text)} className={`${main} mt-1.5`}>{copied?.id === 'around' && copied.ok ? 'Copied' : 'Copy prompt'}</button>
        <p role="status" className="text-[13px] leading-[1.45] text-ink-2">{copied?.id === 'around' && !copied.ok ? <span className="mt-2.5 block">{failed}</span> : !a.near.trim() && <span className="mt-2.5 block">Without a station or city, the prompt has a gap for you to fill in.</span>}</p>
      </section>

      <section aria-label="Your own prompts" className="mt-7">
        <h2 className="label border-b border-line pb-2.5 text-ink-3">Your own prompts</h2>
        <ul>{saved.own.map((o) => (
          <li key={o.id} className="border-b border-line">
            <div className="flex items-center gap-2">
              <button type="button" aria-expanded={editing === o.id} onClick={() => setEditing(editing === o.id ? null : o.id)} className="min-h-12 min-w-0 flex-1 text-left text-[15px] [overflow-wrap:anywhere]">{o.title}</button>
              <button type="button" aria-label={`Copy ${o.title}`} onClick={() => take(o.id, o.text)} className="min-h-12 min-w-16 text-right text-[13px] font-medium text-violet-ink">{copied?.id === o.id && copied.ok ? 'Copied' : 'Copy'}</button>
            </div>
            {copied?.id === o.id && !copied.ok && <p role="status" className="pb-3 text-[13px] leading-[1.45] text-ink-2">{failed}<span className="mt-2 block whitespace-pre-line text-ink-1 select-text [overflow-wrap:anywhere]">{o.text}</span></p>}
            {editing === o.id && <Editor start={o} onSave={store} onCancel={() => setEditing(null)} onRemove={() => { change((s) => ({ ...s, own: s.own.filter((x) => x.id !== o.id) })); setEditing(null); }} />}
          </li>
        ))}</ul>
        {editing === 'new' ? <Editor start={{ id: crypto.randomUUID(), title: '', text: '' }} onSave={store} onCancel={() => setEditing(null)} />
          : <button type="button" onClick={() => setEditing('new')} className="mt-3 min-h-12 w-full border border-dashed border-line-2 text-[13px] font-medium text-violet-ink">+ New prompt</button>}
        <p className="mt-3 text-xs leading-[1.5] text-ink-3">{listsText(sync)} When you paste a prompt, the other app sees what is in it.</p>
      </section>
    </Screen>
  );
}
