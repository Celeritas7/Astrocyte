import { useState } from 'react';
import { clean, daysTo, openDeadline, parse, same, type Found, type New } from '../lib/around';
import { card, field, note, plain, primary, second } from './kit';

const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const when = (i: New) => (i.date ? (i.end ? `${short(i.date)} to ${short(i.end)}` : short(i.date)) : 'No date given');

/** The fields of one event or course, by hand. */
export function FindEditor({ start, onSave, onCancel, onRemove }: { start: Partial<New>; onSave: (n: New) => void; onCancel: () => void; onRemove?: () => void }) {
  const [v, setV] = useState<Partial<New>>(start);
  const [sure, setSure] = useState(false);
  const name = 'mb-1.5 block text-sm text-ink-2';
  const text = (k: 'title' | 'place' | 'price' | 'link', label: string, hint: string) => <label className="block"><span className={name}>{label}</span><input value={v[k] ?? ''} placeholder={hint} maxLength={k === 'link' ? 600 : 160} inputMode={k === 'link' ? 'url' : undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={field} /></label>;
  const day = (k: 'date' | 'end' | 'deadline', label: string) => <label className="block min-w-0"><span className={name}>{label}</span><input type="date" value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value || undefined })} className={`${field} !px-2.5`} /></label>;
  const ready = clean(v), badLink = !!v.link?.trim() && !ready?.link;
  return (
    <div className="flex flex-col gap-3.5">
      {text('title', 'What', 'Name of the event or course')}
      <div className="grid grid-cols-2 gap-2.5">{day('date', 'First day')}{day('end', 'Last day')}</div>
      {day('deadline', 'Apply by')}
      {text('place', 'Where', 'Optional')}{text('price', 'Price', 'Optional')}{text('link', 'Link', 'https://…')}
      {badLink && <p className={note}>A link starts with https:// or http://. This one will be left out.</p>}
      <div className="flex gap-2.5"><button type="button" disabled={!ready} onClick={() => ready && onSave(ready)} className={`${primary} flex-1`}>Save</button><button type="button" onClick={onCancel} className={second}>Cancel</button></div>
      {onRemove && <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className={`${plain} self-start`}>{sure ? 'Tap again to remove it' : 'Remove from the list'}</button>}
    </div>
  );
}

export function Facts({ i, today }: { i: New; today: string }) {
  const open = openDeadline(i, today), n = open ? daysTo(today, open) : 0;
  return (
    <div className="text-[15px] leading-[1.45] text-ink-2 [overflow-wrap:anywhere]">
      <p>{[when(i), i.place, i.price].filter(Boolean).join(' · ')}</p>
      {i.deadline && <p className={open && !i.applied ? 'text-amber' : ''}>{i.applied ? 'Applied' : open ? `Apply by ${short(open)} · ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `${n} days left`}` : `Applications closed ${short(i.deadline)}`}</p>}
    </div>
  );
}

/** Paste a whole answer, look at what was found, then add it. */
export function PasteAnswer({ list, today, onAdd, onClose }: { list: Found[]; today: string; onAdd: (n: New[]) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<New[] | null>(null);
  const [off, setOff] = useState<number[]>([]);
  const chosen = found?.filter((_, n) => !off.includes(n)) ?? [];
  const look = () => { setFound(parse(text).filter((n) => !list.some((i) => same(i, n)))); setOff([]); };
  return (
    <section aria-label="Paste an answer" className={`${card} mt-3 p-4`}>
      {found?.length ? <>
        <h3 className="text-[17px] font-semibold">Found {found.length}</h3>
        <p className={`mt-1 ${note}`}>Nothing is added yet. An AI can get dates wrong, so check the official page before you pay or travel.</p>
        <ul className="mt-1.5 divide-y divide-line-2">{found.map((n, k) => <li key={k}><label className="flex min-h-12 items-start gap-3 py-3"><input type="checkbox" checked={!off.includes(k)} onChange={() => setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k])} className="mt-0.5 size-6 flex-none accent-violet" /><span className="min-w-0"><span className="block font-medium [overflow-wrap:anywhere]">{n.title}</span><Facts i={n} today={today} /></span></label></li>)}</ul>
        <div className="mt-3 flex gap-2.5"><button type="button" disabled={!chosen.length} onClick={() => onAdd(chosen)} className={`${primary} flex-1`}>Add {chosen.length}</button><button type="button" onClick={onClose} className={second}>Cancel</button></div>
      </> : <>
        <label className="block"><span className="mb-2 block text-[15px] text-ink-2">Paste the whole answer. The list at its end is read.</span>
          <textarea aria-label="The answer" rows={6} value={text} onChange={(e) => { setText(e.target.value); setFound(null); }} className={`${field} py-3.5 leading-[1.45]`} /></label>
        {found && <p role="status" className={`mt-2.5 ${note}`}>{parse(text).length ? 'Everything in it is already on your list.' : 'No list found in it. Copy the question again, because it now asks for one. Or add things by hand in Explore.'}</p>}
        <div className="mt-3 flex gap-2.5"><button type="button" disabled={!text.trim()} onClick={look} className={`${primary} flex-1`}>Read it</button><button type="button" onClick={onClose} className={second}>Cancel</button></div>
      </>}
    </section>
  );
}
