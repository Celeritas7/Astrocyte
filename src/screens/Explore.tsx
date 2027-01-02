import { useEffect, useState } from 'react';
import { budgetId, fromAkatsuki, groups, markSeen, openDeadline, unseen, type Found } from '../lib/around';
import { add, changeBudget, monthView, remove } from '../lib/budget';
import { budgetIsMine, useBudget, useFinds, usePrompts } from '../lib/useLists';
import { listsText, useSyncState } from '../lib/useSync';
import { Facts, FindEditor } from '../components/finds';
import { Go, H2, List, NotSaving, Page, card, note, plain, primary, second } from '../components/kit';

/** How many new things this month. The bar fills; details are one tap away. */
function NewThings({ userId, today, onOpen, onTried }: { userId: string | null; today: string; onOpen: () => void; onTried: () => void }) {
  const v = monthView(useBudget(userId), today), n = v.tried.length, month = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { month: 'long' });
  return (
    <section aria-label="New things" className={`${card} mt-4 p-[18px] pb-2`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{v.target != null ? `${n} of ${v.target}` : n} new {(v.target ?? n) === 1 ? 'thing' : 'things'} in {month}</h2>
        {budgetIsMine(userId) && <button type="button" aria-label="Count one new thing" onClick={onTried} className={second}>+1</button>}
      </div>
      {v.target != null && <>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-line-2" aria-hidden="true"><div className="h-full rounded-full bg-violet" style={{ width: `${Math.min(100, (n / v.target) * 100)}%` }} /></div>
        <p className={`mt-2 ${note}`}>{v.note}</p>
      </>}
      <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center justify-between text-left text-[15px] text-violet-ink"><span>{v.target != null || v.next ? 'See what they were' : 'Choose a number for the month'}</span><span aria-hidden="true">›</span></button>
    </section>
  );
}

/** New things this month, interests, and the events and courses found, the nearest date or deadline first. */
export function Explore({ userId = null, onBudget, onTried, onInterests, onPrompts }: { userId?: string | null; onBudget: () => void; onTried: () => void; onInterests: () => void; onPrompts: () => void }) {
  const { list, other, lost, today, change, insert } = useFinds(userId);
  const prompts = usePrompts(userId), sync = useSyncState();
  /** 'new', or the id being edited. */
  const [open, setOpen] = useState<string | null>(null);
  const [rest, setRest] = useState(false);
  /** Marked as new for as long as this screen stays open. */
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (other) return;
    const ids = unseen(list, today).map((i) => i.id);
    if (ids.length) setFresh((f) => [...f, ...ids]);
    markSeen(list);
  }, [list, today, other]);

  const set = (id: string, p: Partial<Found>) => change((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const mine = budgetIsMine(userId);
  const went = (i: Found, yes: boolean) => { set(i.id, { went: yes }); if (yes && mine) changeBudget((l) => add(l, { id: budgetId(i.id), day: i.date && i.date <= today ? i.date : today, at: new Date().toISOString(), note: i.title })); };
  const reopen = (i: Found) => { if (i.went && mine) changeBudget((l) => remove(l, budgetId(i.id))); set(i.id, i.went !== undefined ? { went: undefined } : { say: undefined }); };
  const g = groups(list, today), likes = prompts.other ? [] : prompts.saved.around.interests, own = prompts.other ? 0 : prompts.saved.own.length;

  const item = (i: Found, kind: 'ask' | 'open' | 'going' | 'rest') => {
    const apply = (kind === 'open' || kind === 'going') && openDeadline(i, today) && !i.applied;
    const said = kind === 'going' ? 'You are going' : i.went ? 'You went' : i.went === false ? 'Did not go' : i.say === 'no' ? 'Not for you' : '';
    return (
      <li key={i.id} className={`${card} p-[18px] pb-2`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[17px] font-semibold leading-[1.35] [overflow-wrap:anywhere]">{i.title}</h3>
          {fresh.includes(i.id) && <span className="flex-none rounded-full bg-violet-soft px-2.5 py-0.5 text-[13px] font-medium text-violet-ink">New</span>}
        </div>
        <Facts i={i} today={today} />
        {open === i.id ? <div className="mt-3 pb-2"><FindEditor start={i} onCancel={() => setOpen(null)} onSave={(n) => { change((l) => l.map((x) => (x.id === i.id ? { ...x, ...Object.fromEntries(['date', 'end', 'deadline', 'place', 'price', 'link'].map((k) => [k, undefined])), ...n } : x))); setOpen(null); }} onRemove={() => { change((l) => l.filter((x) => x.id !== i.id)); setOpen(null); }} /></div> : <>
          {(kind === 'open' || kind === 'ask') && <div className="mt-3.5 flex gap-2.5">
            {kind === 'open' ? <><button type="button" onClick={() => set(i.id, { say: 'going' })} className={`${primary} flex-1`}>Going</button><button type="button" onClick={() => set(i.id, { say: 'no' })} className={`${second} flex-1`}>Not for me</button></>
              : <><button type="button" onClick={() => went(i, true)} className={`${primary} flex-1`}>I went</button><button type="button" onClick={() => went(i, false)} className={`${second} flex-1`}>Did not go</button></>}
          </div>}
          <div className="mt-1 flex min-h-11 flex-wrap items-center gap-x-2 text-[15px]">
            {said && <span className="mr-1">{said}</span>}
            {said && <button type="button" onClick={() => (kind === 'going' ? set(i.id, { say: undefined, applied: undefined }) : reopen(i))} className={plain}>Undo</button>}
            {apply && <button type="button" onClick={() => set(i.id, { applied: true, say: 'going' })} className={`${plain} ${said ? '' : '-ml-1.5'}`}>Applied</button>}
            <button type="button" aria-label={`Edit ${i.title}`} onClick={() => setOpen(i.id)} className={`${plain} min-w-11 ${said || apply ? '' : '-ml-1.5 text-left'}`}>Edit</button>
            {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="ml-auto flex min-h-11 items-center font-medium text-violet-ink">Open page ↗</a>}
          </div>
        </>}
      </li>
    );
  };
  const part = (name: string, l: Found[], kind: 'ask' | 'open' | 'going', side?: string) => l.length > 0 && <section aria-label={name}><H2 side={side}>{name}</H2><ul className="flex flex-col gap-3">{l.map((i) => item(i, kind))}</ul></section>;
  const friday = list.some(fromAkatsuki);

  return (
    <Page title="Explore">
      <NewThings userId={userId} today={today} onOpen={onBudget} onTried={onTried} />
      <List className="mt-3"><Go onClick={onInterests} side="Change" sub={likes.length ? `${likes.slice(0, 4).join(', ')}${likes.length > 4 ? ` and ${likes.length - 4} more` : ''}` : 'Nothing chosen yet'}>My interests</Go></List>
      {lost && <NotSaving />}

      {other ? <p className="mt-6 text-[15px] text-ink-2">The finds on this device belong to a different account, so they are not shown.</p> : <>
        {part('Over. Did you go?', g.ask, 'ask')}
        {part('Going', g.going, 'going')}
        {part('Found for you', g.open, 'open', friday ? 'new every Friday' : undefined)}
        {!g.ask.length && !g.going.length && !g.open.length && <><H2>Found for you</H2><p className={`${card} p-[18px] text-[15px] leading-[1.5] text-ink-2`}>Nothing here yet. Open My interests, choose what you like, and search by hand. Or add something you found yourself.</p></>}
        {open === 'new' && <section aria-label="Add one" className={`${card} mt-3 p-[18px]`}><FindEditor start={{}} onSave={(n) => { insert([n]); setOpen(null); }} onCancel={() => setOpen(null)} /></section>}
      </>}
      <List className="mt-3">
        {!other && open !== 'new' && <Go onClick={() => setOpen('new')} label="Add one yourself"><span className="text-violet-ink">+ Add one yourself</span></Go>}
        <Go onClick={onPrompts} side={own || undefined}>Saved prompts</Go>
      </List>
      {g.rest.length > 0 && <section aria-label="Earlier and not for me" className="mt-3">
        <button type="button" aria-expanded={rest} onClick={() => setRest(!rest)} className="flex min-h-12 w-full items-center justify-between px-1 text-left text-[15px] text-ink-2"><span>Earlier and not for me · {g.rest.length}</span><span aria-hidden="true" className="text-lg">{rest ? '−' : '+'}</span></button>
        {rest && <ul className="mt-1 flex flex-col gap-3">{g.rest.map((i) => item(i, 'rest'))}</ul>}
      </section>}
      {!other && <p className={`mt-4 ${note}`}>{listsText(sync)}</p>}
    </Page>
  );
}
