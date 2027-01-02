import { useState } from 'react';
import { addEvent, editEvent, eventText, eventTime, markOf, newEvent, removeEvent, type Habit, type HabitStore, type Mark } from '../lib/habits';
import { inUse, tapHabit } from '../lib/ideas';
import { useDay } from '../lib/useLists';
import { inFilter } from '../lib/groups';
import { FolderSwitcher, useFilter } from './GroupChips';
import { Practice } from './Practice';
import { usePracticeDone } from '../lib/practiceDone';
import { H2, List, card, field, plain, second } from './kit';

const WORDS: Partial<Record<Mark, string>> = { part: 'Partly done', neutral: 'Not today', lapse: 'Gave in', missed: 'Missed', logged: 'Craving logged' };

/** One habit: tap to tick it, tap again to take that back. The dots open the time, a note and the other answers. */
function Row({ h, day, store }: { h: Habit; day: string; store: HabitStore }) {
  const [open, setOpen] = useState(false);
  const mark = markOf(h, day), on = mark === 'done' || mark === 'part', breaking = h.kind === 'breaking';
  const events = h.entries[day]?.events ?? [], last = events[events.length - 1];
  const auto = events.find((e) => e.by), byLine = auto ? `Ticked by ${auto.by} · ${eventTime(auto)}` : '';
  const change = (f: (x: Habit) => Habit) => store.setData((d) => ({ ...d, habits: d.habits.map((x) => (x.id === h.id ? f(x) : x)) }));
  const log = (outcome?: 'held' | 'gave') => change((x) => addEvent(x, day, newEvent(h, new Date(), outcome)));
  const tap = () => { const next = tapHabit(h, day, new Date()); if (next) change((x) => tapHabit(x, day, new Date()) ?? x); else setOpen(true); };
  const answer = (o: 'held' | 'gave') => (last ? change((x) => editEvent(x, day, last.id, { outcome: o })) : log(o));
  return (
    <li>
      <div className="flex items-stretch">
        <button type="button" aria-pressed={on} disabled={store.blocked} onClick={tap} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3.5 rounded-none py-2.5 pl-4 text-left text-base">
          <span aria-hidden="true" className={`grid size-[30px] flex-none place-items-center rounded-full border-2 text-[17px] leading-none ${on ? 'border-violet bg-violet text-white' : mark === 'none' ? 'border-ink-3' : 'border-amber text-amber'}`}>{on ? '✓' : mark === 'none' ? '' : '·'}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{h.name}{(WORDS[mark] || events.length > 1) && !auto && <span className="block text-sm text-ink-2">{[WORDS[mark], events.length > 1 && `${events.length} times`].filter(Boolean).join(' · ')}</span>}{byLine && <span className="block text-sm text-ink-2">{byLine}</span>}</span>
        </button>
        <button type="button" aria-label={`More for ${h.name}`} aria-expanded={open} disabled={store.blocked} onClick={() => setOpen(!open)} className="w-[52px] flex-none rounded-none text-xl text-ink-2">⋯</button>
      </div>
      {open && (
        <div className="flex flex-col gap-2.5 border-t border-line-2 px-4 py-3.5">
          {h.prompt?.text.trim() && !breaking && <Practice h={h} done={on} onDone={() => change((x) => tapHabit(x, day, new Date()) ?? x)} />}
          <p className="text-sm text-ink-2">{last ? `Last: ${eventText({ ...last, note: undefined })}` : breaking ? 'No craving logged today.' : 'No time logged today.'}</p>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => log()} className={`${second} flex-1 whitespace-nowrap`}>{breaking ? 'Craving now' : last ? 'Did it again' : 'Did it now'}</button>
            {breaking && (['held', 'gave'] as const).map((o) => <button key={o} type="button" aria-pressed={last?.outcome === o} onClick={() => answer(o)} className={`${second} flex-1 whitespace-nowrap ${last?.outcome === o ? '!border-amber text-amber' : ''}`}>{o === 'held' ? 'Held off' : 'Gave in'}</button>)}
          </div>
          {last && <>
            <input value={last.note ?? ''} maxLength={700} placeholder="Note" aria-label={`Note for ${eventTime(last)}`} onChange={(e) => { const note = e.target.value; change((x) => editEvent(x, day, last.id, { note: note || undefined })); }} className={field} />
            <button type="button" onClick={() => change((x) => removeEvent(x, day, last.id))} className={`${plain} self-start`}>Remove the {eventTime(last)} one</button>
          </>}
        </div>
      )}
    </li>
  );
}

export function TodayHabits({ store, onOpen }: { store: HabitStore; onOpen: () => void }) {
  usePracticeDone(store);
  const day = useDay(), every = inUse(store.data.habits), [filter, pick] = useFilter(store.data);
  // Paper habits are ticked on the printed sheet, so Today leaves them out.
  const inFolder = every.filter((h) => inFilter(h, filter)), habits = inFolder.filter((h) => h.track !== 'paper'), paper = inFolder.length - habits.length;
  const done = habits.filter((h) => ['done', 'part'].includes(markOf(h, day))).length;
  return (
    <section aria-label="Habits">
      <H2 side={habits.length ? `${done} of ${habits.length}` : undefined}>Habits</H2>
      {store.error && <p role="alert" className="mb-2.5 text-[15px] text-amber">{store.error}</p>}
      {(store.data.groups?.length || every.some((h) => h.group?.length)) ? <FolderSwitcher store={store} filter={filter} onPick={pick} /> : null}
      {filter !== null && !inFolder.length && every.length > 0 && <p className="mt-2 text-[15px] text-ink-2">No habits in this folder.</p>}
      {habits.length ? <List className="mt-2">{habits.map((h) => <Row key={h.id} h={h} day={day} store={store} />)}</List>
        : !every.length && <button type="button" onClick={onOpen} className={`${card} min-h-[60px] w-full px-4 text-left text-violet-ink`}>+ Add your first habit</button>}
      {paper > 0 && <p className="mt-2 text-sm text-ink-2">{paper} paper habit{paper === 1 ? '' : 's'} here: tick {paper === 1 ? 'it' : 'them'} on your printed sheet.</p>}
    </section>
  );
}
