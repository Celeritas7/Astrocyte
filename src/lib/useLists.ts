import { useEffect, useState } from 'react';
import { AROUND_KEY, changeAround, readAround, type Around, type Found, type New } from './around';
import { BUDGET_KEY, readBudget, type BudgetItem } from './budget';
import { today as localDay } from './habits';
import { PROMPTS_KEY, changePrompts, readPrompts, type Prompts } from './prompts';
import { load } from './store';
import { CHANGED, META, SYNCED } from './sync';

/** What is stored under `key`, read again when another tab, screen or the sync changes it. */
function useStored<T>(key: string, read: () => T) {
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    const again = () => setValue(read());
    const stored = (e: StorageEvent) => { if (e.key === key) again(); };
    window.addEventListener(SYNCED, again); window.addEventListener(CHANGED, again); window.addEventListener('storage', stored);
    return () => { window.removeEventListener(SYNCED, again); window.removeEventListener(CHANGED, again); window.removeEventListener('storage', stored); };
  }, [key, read]);
  return [value, setValue] as const;
}

/** Today's date, looked at again when the app comes to the front. */
export function useDay() {
  const [day, setDay] = useState(localDay);
  useEffect(() => {
    const front = () => setDay(localDay());
    document.addEventListener('visibilitychange', front);
    return () => document.removeEventListener('visibilitychange', front);
  }, []);
  return day;
}

/** false = the budget and log on this device were synced with another account: leave them alone. */
export const budgetIsMine = (userId: string | null) => { const owner = load<{ user?: string } | null>(META, null)?.user; return !userId || !owner || owner === userId; };
export function useBudget(userId: string | null): BudgetItem[] {
  const [list] = useStored(BUDGET_KEY, readBudget);
  return budgetIsMine(userId) ? list : [];
}

/** Events and courses. `other` = they belong to another account; `lost` = this browser did not save the change. */
export function useFinds(userId: string | null) {
  const today = useDay();
  const [saved, setSaved] = useStored<Around>(AROUND_KEY, readAround);
  const [lost, setLost] = useState(false);
  const other = !!(userId && saved.user && saved.user !== userId);
  const change = (f: (l: Found[]) => Found[]) => { const next = changeAround(f, userId, today); setLost(!next); setSaved(next ?? ((s) => ({ ...s, list: f(s.list) }))); };
  const insert = (n: New[]) => change((l) => [...l, ...n.map((x) => ({ ...x, id: crypto.randomUUID(), added: today }))]);
  return { list: other ? [] : saved.list, other, lost, today, change, insert };
}

/** Interests, search settings and the user's own prompts. */
export function usePrompts(userId: string | null) {
  const [saved, setSaved] = useStored<Prompts>(PROMPTS_KEY, readPrompts);
  const [lost, setLost] = useState(false);
  const other = !!(userId && saved.user && saved.user !== userId);
  const change = (f: (p: Prompts) => Prompts) => { const next = changePrompts(f, userId); setLost(!next); setSaved(next ?? f); };
  return { saved, other, lost, change };
}
