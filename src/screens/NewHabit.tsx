import { useState, type FormEvent } from 'react';
import type { Habit, HabitStore } from '../lib/habits';
import { IDEAS, ideaHabit, ideaHabitId } from '../lib/ideas';
import { H2, List, Page, field, primary } from '../components/kit';

/** Type a habit, or tap ideas on and off. Nothing typed is saved before it has a name. */
export function NewHabit({ store, onBack }: { store: HabitStore; onBack: () => void }) {
  const { data, setData } = store;
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Habit['kind']>('making');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || store.blocked) return;
    setData((d) => ({ ...d, habits: [...d.habits, { id: crypto.randomUUID(), name: name.trim(), alias: 'Routine', kind, office: false, issue: '', trigger: '', action: '', suggestion: '', entries: {} }] }));
    onBack();
  };
  return (
    <Page title="New habit" back="Habits" onBack={onBack}>
      <form onSubmit={add} className="mt-4 flex flex-col gap-3">
        <div role="group" aria-label="Kind of habit" className="grid grid-cols-2 gap-2.5">
          {([['making', 'Build a habit'], ['breaking', 'Break a habit']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-12 rounded-card border px-2 text-[15px] font-medium ${kind === k ? 'border-violet bg-violet-soft text-violet-ink' : 'border-line-2 bg-panel'}`}>{l}</button>)}
        </div>
        <input value={name} maxLength={700} onChange={(e) => setName(e.target.value)} aria-label="Name of the habit" placeholder={kind === 'making' ? 'For example: stretch for 5 minutes' : 'For example: phone in bed'} className={field} />
        {kind === 'breaking' && <p className="text-sm leading-[1.45] text-ink-2">A tick will mean you held off that day.</p>}
        <button type="submit" disabled={store.blocked || !name.trim()} className={primary}>Save habit</button>
      </form>
      <H2 side={`${IDEAS.length} ideas`}>Or pick an idea</H2>
      <List>{IDEAS.map((i) => {
        const mine = data.habits.find((h) => h.id === ideaHabitId(i.id)), kept = !!mine && Object.keys(mine.entries).length > 0;
        return (
          <li key={i.id}>
            <button type="button" aria-pressed={!!mine} disabled={store.blocked || kept} onClick={() => setData((d) => ({ ...d, habits: mine ? d.habits.filter((h) => h.id !== mine.id) : [...d.habits, ideaHabit(i)] }))}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-none px-4 py-2 text-left text-base">
              <span className="min-w-0">{i.text}{i.weekly && <span className="block text-sm text-ink-2">Once a week</span>}</span>
              <span className={`flex-none text-[15px] ${mine ? 'text-ink-2' : 'text-violet-ink'}`}>{mine ? 'Added ✓' : '+ Add'}</span>
            </button>
          </li>
        );
      })}</List>
    </Page>
  );
}
