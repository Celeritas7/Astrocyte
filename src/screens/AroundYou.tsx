import { useEffect, useState } from 'react';
import { OwnTag, Screen } from '../components/ui';
import { AROUND_KEY, budgetId, changeAround, clean, daysTo, fromAkatsuki, groups, markSeen, openDeadline, parse, readAround, same, unseen, type Around, type Found, type New } from '../lib/around';
import { add, changeBudget, remove } from '../lib/budget';
import { today as localDay } from '../lib/habits';
import { load } from '../lib/store';
import { META, SYNCED } from '../lib/sync';
import { listsLabel, listsText, useSyncState } from '../lib/useSync';

const field = 'h-11 w-full min-w-0 border border-line-2 bg-transparent px-3 text-base text-amber placeholder:text-ink-3';
const quiet = 'min-h-11 border border-line-2 px-3.5 text-[13px] font-medium text-ink-2';
const main = 'min-h-12 flex-1 bg-violet px-3.5 text-[15px] font-semibold text-bg disabled:opacity-40';
const link = 'min-h-11 text-[13px] text-ink-2 underline underline-offset-2';
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const away = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const when = (i: New) => (i.date ? (i.end ? `${short(i.date)} to ${short(i.end)}` : short(i.date)) : 'No date given');

function Editor({ start, onSave, onCancel, onRemove }: { start: Partial<New>; onSave: (n: New) => void; onCancel: () => void; onRemove?: () => void }) {
  const [v, setV] = useState<Partial<New>>(start);
  const [sure, setSure] = useState(false);
  const text = (k: 'title' | 'place' | 'price' | 'link', label: string, hint: string) => <label className="block"><span className="label mb-2 block text-ink-3">{label}</span><input value={v[k] ?? ''} placeholder={hint} maxLength={k === 'link' ? 600 : 160} inputMode={k === 'link' ? 'url' : undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={field} /></label>;
  const day = (k: 'date' | 'end' | 'deadline', label: string) => <label className="block min-w-0"><span className="label mb-2 block text-ink-3">{label}</span><input type="date" value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value || undefined })} className={`${field} [color-scheme:dark]`} /></label>;
  const ready = clean(v), badLink = !!v.link?.trim() && !ready?.link;
  return (
    <div className="flex flex-col gap-3.5 py-3">
      {text('title', 'What', 'Name of the event or course')}
      <div className="grid grid-cols-2 gap-2.5">{day('date', 'First day')}{day('end', 'Last day')}</div>
      {day('deadline', 'Apply by')}
      {text('place', 'Where', 'Optional')}{text('price', 'Price', 'Optional')}{text('link', 'Link', 'https://…')}
      {badLink && <p className="text-[13px] text-ink-2">A link starts with https:// or http://. This one will be left out.</p>}
      <div className="flex gap-2.5"><button type="button" disabled={!ready} onClick={() => ready && onSave(ready)} className={main}>Save</button><button type="button" onClick={onCancel} className={quiet}>Cancel</button></div>
      {onRemove && <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className={`${link} self-start`}>{sure ? 'Tap again to remove it' : 'Remove from the list'}</button>}
    </div>
  );
}

function Facts({ i, today }: { i: New; today: string }) {
  const open = openDeadline(i, today);
  return (
    <div className="mt-1 text-[13px] leading-[1.5] text-ink-2 [overflow-wrap:anywhere]">
      <p>{[when(i), i.place, i.price].filter(Boolean).join(' · ')}</p>
      {i.deadline && <p className={open ? 'text-amber' : 'text-ink-3'}>{i.applied ? 'Applied' : open ? `Apply by ${short(open)} · ${away(daysTo(today, open))}` : `Applications closed ${short(i.deadline)}`}</p>}
    </div>
  );
}

/** Paste a whole answer, look at what was found, then add it. */
function Paste({ list, today, onAdd, onClose }: { list: Found[]; today: string; onAdd: (n: New[]) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<New[] | null>(null);
  const [off, setOff] = useState<number[]>([]);
  const chosen = found?.filter((_, n) => !off.includes(n)) ?? [];
  const look = () => { const all = parse(text), fresh = all.filter((n) => !list.some((i) => same(i, n))); setFound(fresh); setOff([]); };
  return (
    <section aria-label="Paste an answer" className="mt-4 border border-line-2 bg-panel p-4">
      {found?.length ? <>
        <h2 className="label text-violet-ink">Found {found.length}</h2>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">Nothing is added yet. An AI can get dates wrong, so check the official page before you pay or travel.</p>
        <ul className="mt-2">{found.map((n, k) => <li key={k} className="border-b border-line"><label className="flex min-h-11 items-start gap-3 py-2.5"><input type="checkbox" checked={!off.includes(k)} onChange={() => setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k])} className="mt-0.5 size-5 flex-none accent-violet" /><span className="min-w-0"><span className="block text-[15px] leading-[1.35] [overflow-wrap:anywhere]">{n.title}</span><Facts i={n} today={today} /></span></label></li>)}</ul>
        <div className="mt-3.5 flex gap-2.5"><button type="button" disabled={!chosen.length} onClick={() => onAdd(chosen)} className={main}>Add {chosen.length}</button><button type="button" onClick={onClose} className={quiet}>Cancel</button></div>
      </> : <>
        <h2 className="label text-violet-ink">Paste an answer</h2>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">Paste the whole answer to “Find things around me”. The list at its end is read.</p>
        <textarea aria-label="The answer" rows={6} value={text} onChange={(e) => { setText(e.target.value); setFound(null); }} className={`${field} mt-3 h-auto py-2.5 leading-[1.45]`} />
        {found && <p role="status" className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">{parse(text).length ? 'Everything in it is already on your list.' : 'No list found in it. Copy the prompt from Prompts again, because it now asks for one. Or add things by hand.'}</p>}
        <div className="mt-3 flex gap-2.5"><button type="button" disabled={!text.trim()} onClick={look} className={main}>Read it</button><button type="button" onClick={onClose} className={quiet}>Cancel</button></div>
      </>}
    </section>
  );
}

/** Events and courses the user found, the nearest date or deadline first. */
export function AroundYou({ userId = null, onBack, onPrompts }: { userId?: string | null; onBack: () => void; onPrompts: () => void }) {
  const [saved, setSaved] = useState<Around>(readAround);
  const [today, setToday] = useState(localDay);
  const [lost, setLost] = useState(false);
  /** 'paste', 'new', or the id being edited. */
  const [open, setOpen] = useState<string | null>(null);
  const [rest, setRest] = useState(false);
  const sync = useSyncState();
  useEffect(() => {
    const front = () => setToday(localDay());
    const stored = (e: StorageEvent) => { if (e.key === AROUND_KEY) setSaved(readAround()); };
    const pulled = () => setSaved(readAround());
    document.addEventListener('visibilitychange', front); window.addEventListener('storage', stored); window.addEventListener(SYNCED, pulled);
    return () => { window.removeEventListener(SYNCED, pulled); document.removeEventListener('visibilitychange', front); window.removeEventListener('storage', stored); };
  }, []);

  const other = !!(userId && saved.user && saved.user !== userId);
  /** Marked as new for as long as this page stays open. */
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (other) return;
    const ids = unseen(saved.list, today).map((i) => i.id);
    if (ids.length) setFresh((f) => [...f, ...ids]);
    markSeen(saved.list);
  }, [saved.list, today, other]);

  const back = <button type="button" onClick={onBack} className="-ml-1 flex min-h-11 items-center self-start px-1 font-mono text-xs text-ink-2">‹ Back</button>;
  const title = <h1 className="mt-2 text-[22px] font-medium leading-tight">Around you</h1>;
  if (other) return <Screen>{back}{title}<p className="pt-4 text-[13px] leading-[1.5] text-ink-2">The list on this device belongs to a different account, so it is not shown.</p></Screen>;

  const change = (f: (l: Found[]) => Found[]) => { const next = changeAround(f, userId, today); setLost(!next); setSaved(next ?? ((s) => ({ ...s, list: f(s.list) }))); };
  const set = (id: string, p: Partial<Found>) => change((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const insert = (n: New[]) => { change((l) => [...l, ...n.map((x) => ({ ...x, id: crypto.randomUUID(), added: today }))]); setOpen(null); };
  // Like the Budget tab: a budget synced with another account is left alone.
  const owner = load<{ user?: string } | null>(META, null)?.user, mine = !userId || !owner || owner === userId;
  const went = (i: Found, yes: boolean) => { set(i.id, { went: yes }); if (yes && mine) changeBudget((l) => add(l, { id: budgetId(i.id), day: i.date && i.date <= today ? i.date : today, at: new Date().toISOString(), note: i.title })); };
  const reopen = (i: Found) => { if (i.went && mine) changeBudget((l) => remove(l, budgetId(i.id))); set(i.id, i.went !== undefined ? { went: undefined } : { say: undefined }); };
  const g = groups(saved.list, today);

  const card = (i: Found, kind: 'ask' | 'open' | 'going' | 'rest') => (
    <li key={i.id} className="border-b border-line py-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className={`text-[15px] font-medium leading-[1.35] [overflow-wrap:anywhere] ${kind === 'rest' ? 'text-ink-2' : ''}`}>{i.title}</h3>
        <button type="button" aria-label={`Edit ${i.title}`} aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)} className="-my-2.5 min-h-11 flex-none pl-2 text-[13px] text-ink-3">Edit</button>
      </div>
      {fromAkatsuki(i) && <p className="label mt-1.5 text-ink-3">{fresh.includes(i.id) && <span className="text-violet-ink">New · </span>}From Akatsuki</p>}
      <Facts i={i} today={today} />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {kind === 'open' && <><button type="button" onClick={() => set(i.id, { say: 'going' })} className="min-h-11 border border-violet px-3.5 text-[13px] font-medium text-violet-ink">Going</button><button type="button" onClick={() => set(i.id, { say: 'no' })} className={quiet}>Not for me</button></>}
        {kind !== 'rest' && kind !== 'ask' && openDeadline(i, today) && <button type="button" onClick={() => set(i.id, { applied: true, say: 'going' })} className={quiet}>Applied</button>}
        {kind === 'ask' && <><button type="button" onClick={() => went(i, true)} className="min-h-11 border border-violet px-3.5 text-[13px] font-medium text-violet-ink">I went</button><button type="button" onClick={() => went(i, false)} className={quiet}>Did not go</button></>}
        {kind === 'going' && <button type="button" onClick={() => set(i.id, { say: undefined, applied: undefined })} className={`${link} px-1`}>Undo</button>}
        {kind === 'rest' && (i.say || i.went !== undefined) && <><span className="text-[13px] text-ink-3">{i.went ? 'You went' : i.went === false ? 'Did not go' : 'Not for me'}</span><button type="button" onClick={() => reopen(i)} className={`${link} px-1`}>Undo</button></>}
        {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="ml-auto flex min-h-11 items-center text-[13px] font-medium text-violet-ink">Open page ↗</a>}
      </div>
      {open === i.id && <Editor start={i} onCancel={() => setOpen(null)} onSave={(n) => { change((l) => l.map((x) => (x.id === i.id ? { ...n, id: x.id, added: x.added } : x))); setOpen(null); }} onRemove={() => { change((l) => l.filter((x) => x.id !== i.id)); setOpen(null); }} />}
    </li>
  );
  const part = (name: string, l: Found[], kind: 'ask' | 'open' | 'going') => l.length > 0 && <section aria-label={name} className="mt-6"><h2 className="label flex justify-between border-b border-line pb-2.5 text-ink-3"><span>{name}</span><span>{l.length}</span></h2><ul>{l.map((i) => card(i, kind))}</ul></section>;

  return (
    <Screen className="pb-8">
      {back}{title}
      <div className="mt-2.5"><OwnTag>{listsLabel(sync)}</OwnTag></div>
      {!saved.list.length && <p className="mt-3 text-[13px] leading-[1.5] text-ink-2">Events and courses you find, with their dates and deadlines. Copy the prompt, search with it in an AI app, then paste the answer here.</p>}
      {lost && <p role="alert" className="mt-3 text-[13px] leading-[1.45] text-amber">This browser is not saving changes. They will be gone when you leave this page.</p>}

      {open === 'paste' ? <Paste list={saved.list} today={today} onAdd={insert} onClose={() => setOpen(null)} /> : open === 'new' ? <section aria-label="Add one" className="mt-4 border border-line-2 bg-panel px-4"><Editor start={{}} onSave={(n) => insert([n])} onCancel={() => setOpen(null)} /></section> : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen('paste')} className="min-h-11 flex-1 border border-violet px-3 text-[13px] font-medium whitespace-nowrap text-violet-ink">Paste an answer</button>
          <button type="button" onClick={() => setOpen('new')} className={`${quiet} whitespace-nowrap`}>Add one</button>
          <button type="button" onClick={onPrompts} className={`${quiet} whitespace-nowrap`}>Prompt ›</button>
        </div>
      )}

      {part('Over · did you go?', g.ask, 'ask')}
      {part('Going', g.going, 'going')}
      {part('To decide', g.open, 'open')}
      {g.rest.length > 0 && <section aria-label="Earlier and not for me" className="mt-6">
        <button type="button" aria-expanded={rest} onClick={() => setRest(!rest)} className="flex min-h-11 w-full items-center justify-between border-b border-line text-left text-[13px] text-ink-3"><span>Earlier and not for me · {g.rest.length}</span><span aria-hidden="true">{rest ? '−' : '+'}</span></button>
        {rest && <ul>{g.rest.map((i) => card(i, 'rest'))}</ul>}
      </section>}
      <p className="mt-5 text-xs leading-[1.5] text-ink-3">{listsText(sync)} Kept for about 6 months after the date. “I went” counts as one new thing in Budget. Your latest Going and Not for me answers are added to the prompt, so the next search fits better.</p>
    </Screen>
  );
}
