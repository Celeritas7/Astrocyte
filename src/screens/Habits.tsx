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
import { Screen } from '../components/ui';
import { HabitEdit, HabitHistory, HabitPage, HabitPlanPage, planOf } from './HabitPage';
import { FolderSwitcher, useFilter } from '../components/GroupChips';
import { usePracticeDone } from '../lib/practiceDone';
import { JAN, addGroup, addJanuary, allGroups, groupName, hasJanuary, inFilter, isTraining, officeHabit } from '../lib/groups';
import { NewHabit } from './NewHabit';
import './habits.css';
export { parseHabits, sheetMonth };

type View = { v: 'habit'; id: string; day: string } | { v: 'plan' | 'history' | 'edit' | 'sheet'; id: string } | { v: 'new' | 'print' | 'backup' };

/** The Habits tab. Its pages stack on top of the month; Back steps down one. */
export function Habits({ onReview }: { onReview?: () => void } = {}) {
  const store = useHabits();
  usePracticeDone(store);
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
  const [filter, pick] = useFilter(data), groups = allGroups(data);
  // Only the chosen folder and the folders inside it. A heading for each subfolder, when there is more than one.
  const shown = habits.filter((h) => inFilter(h, filter)), base = filter?.length ?? 0;
  const keyOf = (h: Habit) => (h.group?.length ? groupName(h.group) : '');
  const keys = [...new Set(shown.map(keyOf))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
  const sections = keys.length <= 1 ? [{ title: '', list: shown }] : keys.map((k) => ({ title: k ? k.split(' › ').slice(base).join(' › ') || k.split(' › ').pop()! : 'No folder', list: shown.filter((h) => keyOf(h) === k) }));
  const office = officeHabit(data.habits);
  const janText = `Adds “Japanese speaking” (ongoing) under ${groupName(JAN.study)}, and ${office?.group?.length ? 'leaves your office habit where it is' : office ? `puts your “${office.name}” under Office` : 'a 21-day “Monitor off before leaving” training under Office'}. No days are marked.`;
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
    if (top.v === 'edit') return <HabitEdit {...p} update={update} onDelete={remove} groups={allGroups(data)} />;
    return <Page title="Print this habit" back={parent} onBack={back} sub="One sheet for this habit alone, blank or with what you recorded."><div className="habit-form"><HabitSheet habit={habit} plan={planOf(habit)} store={store} choice={choice} change={change} /></div></Page>;
  }
  if (top?.v === 'new') return <NewHabit store={store} onBack={back} />;
  if (top?.v === 'backup') return <Backup store={store} onBack={back} />;
  if (top?.v === 'print') {
    return (
      <Screen wide className="pb-8">
        <button type="button" onClick={back} className="-ml-1 -mt-2 mb-1 min-h-11 self-start px-1 text-base text-ink-2">‹ Habits</button>
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-.01em]">Print a calendar</h1>
        <p className="mt-0.5 text-[15px] leading-[1.45] text-ink-2">Pick a quick start, or make three choices. The sheet shows what will print.</p>
        <MonthSheet store={store} choice={choice} change={change} folder={filter} />
        {habits.length > 0 && <div className="max-w-[500px]"><H2>Or one habit on its own page</H2><List>{habits.map((h) => <Go key={h.id} onClick={() => open({ v: 'sheet', id: h.id })}>{h.name}</Go>)}</List></div>}
      </Screen>
    );
  }

  return (
    <Page title="Habits">
      {problem}
      <FolderSwitcher store={store} filter={filter} onPick={pick} side={<button type="button" aria-label="Print a sheet" title="Print a sheet" onClick={() => open({ v: 'print' })} className="grid size-11 flex-none place-items-center rounded-card border border-line-2 bg-panel text-ink-2"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></svg></button>} />
      {sections.map(({ title, list }, i) => (
        <section key={title || 'all'} aria-label={title || 'Habits'}>
          {title && <h3 className="mb-1.5 mt-4 text-[15px] font-semibold text-ink-2">{title}</h3>}
          <List className={!title ? 'mt-2' : ''}>
            {list.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => open({ v: 'habit', id: h.id, day: now })} className="flex min-h-[72px] w-full items-center gap-4 rounded-none px-4 py-3 text-left text-base">
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{h.name}<span className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-ink-2"><span className="rounded-full border border-line-2 px-2 py-0.5">{h.kind === 'breaking' ? 'Break' : 'Build'}</span><span className="rounded-full border border-line-2 px-2 py-0.5">{isTraining(h) ? `Training · ${planOf(h).duration} days` : 'Ongoing'}</span>{h.track === 'paper' && <span className="rounded-full border border-line-2 px-2 py-0.5">Paper</span>}</span><WeekBars h={h} now={now} /></span>
                  <span className="flex-none whitespace-nowrap text-[15px] text-ink-2">{isWeekly(h) ? (weekDone(h, now) ? 'done' : 'weekly') : `${weekDone(h, now)} of 7`} <span aria-hidden="true">›</span></span>
                </button>
              </li>
            ))}
            {i === sections.length - 1 && <>
              {nameless.map((h) => <Go key={h.id} sub="Open it to give it a name or delete it." onClick={() => open({ v: 'edit', id: h.id })}>No name yet</Go>)}
              <li><button type="button" disabled={store.blocked} onClick={() => open({ v: 'new' })} className="min-h-[60px] w-full rounded-none px-4 text-left text-base text-violet-ink disabled:opacity-40">+ New habit, or pick an idea</button></li>
            </>}
          </List>
        </section>
      ))}
      <H2>This month</H2>
      <HabitMonth store={store} onOpen={(id, day) => open({ v: 'habit', id, day })} />
      <H2>More</H2>
      <List>
        <Go sub="Tick habits from any folder, then make the sheet" onClick={() => open({ v: 'print' })}>Print a calendar</Go>
        {!hasJanuary(data.habits) && <li><button type="button" disabled={store.blocked} onClick={() => setData(addJanuary)} className="flex min-h-[60px] w-full flex-col justify-center rounded-none px-4 py-2.5 text-left text-base text-violet-ink disabled:opacity-40">Add my January setup<span className="block text-sm leading-[1.45] text-ink-2">{janText}</span></button></li>}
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
      setData((d) => { const next = { ...d, habits: [...d.habits, ...added], labels: got.labels }; return got.groups?.length ? (got.groups.reduce(addGroup, next)) : next; });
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
