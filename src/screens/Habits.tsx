import { useEffect, useState } from 'react';
import { useBackLayer } from '../lib/backStack';
import { KEY, initial, isBlank, isUnnamed, parseHabits, today, useHabits, type Habit } from '../lib/habits';
import { SHEET_KEY, inUse, isWeekly, readChoice, type SheetChoice } from '../lib/ideas';
import { load, save } from '../lib/store';
import { syncText, useSyncState } from '../lib/useSync';
import { HabitMonth } from '../components/HabitMonth';
import { HabitSheet, sheetMonth } from '../components/HabitSheet';
import { MonthSheet } from '../components/MonthSheet';
import { WeekBars, weekDone } from '../components/WeekBars';
import { Go, H2, List, Page, note, second } from '../components/kit';
import { HabitEdit, HabitHistory, HabitPage, HabitPlanPage, planOf } from './HabitPage';
import { NewHabit } from './NewHabit';
import './habits.css';
export { parseHabits, sheetMonth };

type View = { v: 'habit'; id: string; day: string } | { v: 'plan' | 'history' | 'edit' | 'sheet'; id: string } | { v: 'new' | 'print' | 'backup' };

/** The Habits tab. Its pages stack on top of the month; Back steps down one. */
export function Habits({ onReview }: { onReview?: () => void } = {}) {
  const store = useHabits();
  const { data, setData, error } = store;
  const [path, setPath] = useState<View[]>([]);
  const [choice, setChoice] = useState<SheetChoice>(() => readChoice(load(SHEET_KEY, null)));
  const change = (c: SheetChoice) => { setChoice(c); save(SHEET_KEY, c); };
  const open = (v: View) => setPath((p) => [...p, v]);
  const back = () => setPath((p) => p.slice(0, -1));
  useBackLayer(path.length > 0, back);
  useBackLayer(path.length > 1, back);
  const top = path[path.length - 1], under = path[path.length - 2];
  const key = top ? `${top.v}${'id' in top ? top.id : ''}` : '';
  useEffect(() => { window.scrollTo(0, 0); }, [key]);

  const now = today(), habits = inUse(data.habits), nameless = data.habits.filter((h) => isUnnamed(h) && !isBlank(h));
  const habit = top && 'id' in top ? data.habits.find((h) => h.id === top.id) : undefined;
  const update = (f: (h: Habit) => Habit) => setData((d) => ({ ...d, habits: d.habits.map((h) => (h.id === habit?.id ? f(h) : h)) }));
  const remove = () => {
    if (!habit) return;
    const n = Object.values(habit.entries).filter((e) => e.status || e.early || e.note || e.events?.length).length;
    if (!window.confirm(`Delete "${habit.name}" and its ${n} recorded day${n === 1 ? '' : 's'}? This can't be undone. Save a backup first if you might need it.`)) return;
    setPath([]);
    setData((d) => {
      const rest = d.habits.filter((h) => h.id !== habit.id);
      // parseHabits needs at least one habit, so the last one is replaced by a blank starter.
      return { ...d, habits: rest.length ? rest : [{ ...initial.habits[0], id: crypto.randomUUID(), entries: {} }] };
    });
  };
  const problem = error && <p role="alert" className="mt-3 text-[15px] leading-[1.45] text-amber">{error}</p>;

  if (habit && top && 'id' in top) {
    const parent = under ? (under.v === 'print' ? 'Print a calendar' : habit.name.trim() || 'Back') : 'Habits', p = { h: habit, blocked: store.blocked, back: parent, onBack: back, problem };
    const day = (d: string) => setPath([{ v: 'habit', id: habit.id, day: d }]);
    if (top.v === 'habit') return <HabitPage {...p} day={top.day} update={update} onDay={day} onOpen={(v) => open({ v, id: habit.id })} />;
    if (top.v === 'plan') return <HabitPlanPage {...p} update={update} onDay={day} />;
    if (top.v === 'history') return <HabitHistory {...p} onDay={day} />;
    if (top.v === 'edit') return <HabitEdit {...p} update={update} onDelete={remove} />;
    return <Page title="Print this habit" back={parent} onBack={back} sub="One sheet for this habit alone, blank or with what you recorded."><div className="habit-form"><HabitSheet habit={habit} plan={planOf(habit)} store={store} choice={choice} change={change} /></div></Page>;
  }
  if (top?.v === 'new') return <NewHabit store={store} onBack={back} />;
  if (top?.v === 'backup') return <Backup store={store} onBack={back} />;
  if (top?.v === 'print') {
    return (
      <Page title="Print a calendar" back="Habits" onBack={back} sub="One page for the month, to tick with a pen.">
        <div className="habit-form"><MonthSheet store={store} choice={choice} change={change} /></div>
        {habits.length > 0 && <><H2>Or one habit on its own</H2><List>{habits.map((h) => <Go key={h.id} onClick={() => open({ v: 'sheet', id: h.id })}>{h.name}</Go>)}</List></>}
      </Page>
    );
  }

  return (
    <Page title="Habits">
      {problem}
      <HabitMonth store={store} onOpen={(id, day) => open({ v: 'habit', id, day })} />
      <H2 side={habits.length ? 'Last 7 days' : undefined}>Your habits</H2>
      <List>
        {habits.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => open({ v: 'habit', id: h.id, day: now })} className="flex min-h-[72px] w-full items-center gap-4 rounded-none px-4 py-3 text-left text-base">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{h.name}<WeekBars h={h} now={now} /></span>
              <span className="flex-none whitespace-nowrap text-[15px] text-ink-2">{isWeekly(h) ? (weekDone(h, now) ? 'done' : 'weekly') : `${weekDone(h, now)} of 7`} <span aria-hidden="true">›</span></span>
            </button>
          </li>
        ))}
        {nameless.map((h) => <Go key={h.id} sub="Open it to give it a name or delete it." onClick={() => open({ v: 'edit', id: h.id })}>No name yet</Go>)}
        <li><button type="button" disabled={store.blocked} onClick={() => open({ v: 'new' })} className="min-h-[60px] w-full rounded-none px-4 text-left text-base text-violet-ink disabled:opacity-40">+ New habit, or pick an idea</button></li>
      </List>
      <H2>More</H2>
      <List>
        <Go sub="Pick the habits, paper size and look" onClick={() => open({ v: 'print' })}>Print a calendar</Go>
        {onReview && <Go sub="This month next to the one before" onClick={onReview}>Month review</Go>}
        <Go sub="Save a file, or bring habits in from one" onClick={() => open({ v: 'backup' })}>Backup and sync</Go>
      </List>
    </Page>
  );
}

function Backup({ store, onBack }: { store: ReturnType<typeof useHabits>; onBack: () => void }) {
  const { data, setData, blocked, error } = store, sync = useSyncState();
  const [message, setMessage] = useState('');
  const download = () => { const url = URL.createObjectURL(new Blob([blocked ? (localStorage.getItem(KEY) ?? '') : JSON.stringify(data, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'habit-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const bring = async (file?: File) => {
    if (!file || blocked) return;
    try {
      if (file.size > 5000000) throw Error('File is too large.');
      const got = parseHabits(JSON.parse(await file.text())), added = got.habits.filter((h) => !data.habits.some((x) => x.id === h.id));
      setData((d) => ({ ...d, habits: [...d.habits, ...added], labels: got.labels }));
      setMessage(`${added.length} habit${added.length === 1 ? '' : 's'} added. Habits you already had were not changed.`);
    } catch { setMessage('This file could not be read. No habits were changed.'); }
  };
  return (
    <Page title="Backup and sync" back="Habits" onBack={onBack}>
      {error && <p role="alert" className="mt-3 text-[15px] text-amber">{error}</p>}
      <H2>Sync</H2>
      <p className={note}>{syncText(sync)} Print choices stay on this device.</p>
      {sync.status !== 'off' && <button type="button" disabled={sync.status === 'syncing'} onClick={sync.now} className={`${second} mt-3`}>Sync now</button>}
      <H2>Save a file</H2>
      <p className={note}>It holds your habits only, with their private details.</p>
      <button type="button" onClick={download} className={`${second} mt-3`}>Save a backup file</button>
      <H2>Bring habits in</H2>
      <p className={note}>Choose a backup or a prepared habit file. Habits you already have are kept as they are.</p>
      <label className="mt-3 block"><span className="sr-only">Habit file</span><input type="file" accept=".json,application/json" disabled={blocked} onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ''; }} className="min-h-12 w-full py-2 text-[15px] file:mr-3 file:min-h-11 file:rounded-xl file:border file:border-solid file:border-line-2 file:bg-panel file:px-4" /></label>
      <p role="status" className="mt-2 text-[15px]">{message}</p>
    </Page>
  );
}
