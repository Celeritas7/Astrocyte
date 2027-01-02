import { useState } from 'react';
import type { Data } from '../lib/habits';
import { childGroups, groupName, liveFilter, readFilter, startsWith, topGroups, type Filter } from '../lib/groups';
import { load, save } from '../lib/store';

/** The last group picked. This device only; it is not synced. */
export const FILTER_KEY = 'astrocyte.habits.filter.v1';
export function useFilter(data: Pick<Data, 'habits' | 'groups'>): [Filter, (f: Filter) => void] {
  const [f, setF] = useState<Filter>(() => readFilter(load(FILTER_KEY, null)));
  const pick = (next: Filter) => { setF(next); save(FILTER_KEY, next); };
  return [liveFilter(data, f), pick];
}

const chip = 'min-h-11 flex-none whitespace-nowrap rounded-full border px-4 text-[15px]';
const on = 'border-violet bg-violet-soft text-violet-ink font-medium';
const off = 'border-line-2 bg-panel';

/** All + the top groups; inside a group, its subgroups on a second row. Nothing shows until there is a group. */
export function GroupChips({ data, filter, onPick, ungrouped }: { data: Pick<Data, 'habits' | 'groups'>; filter: Filter; onPick: (f: Filter) => void; ungrouped?: boolean }) {
  const tops = topGroups(data);
  if (!tops.length) return null;
  const rows: { path: string[]; list: string[][] }[] = [];
  // One row of subgroups for every level of the chosen group that has any.
  if (filter && filter.length) for (let i = 1; i <= filter.length; i++) { const p = filter.slice(0, i), list = childGroups(data, p); if (list.length) rows.push({ path: p, list }); }
  const Chip = ({ label, pressed, pick }: { label: string; pressed: boolean; pick: () => void }) => <button type="button" aria-pressed={pressed} onClick={pick} className={`${chip} ${pressed ? on : off}`}>{label}</button>;
  return (
    <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Show habits of">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <Chip label="All" pressed={filter === null} pick={() => onPick(null)} />
        {tops.map((g) => <Chip key={groupName(g)} label={g[0]} pressed={!!filter?.length && filter[0] === g[0]} pick={() => onPick(g)} />)}
        {ungrouped && <Chip label="No group" pressed={filter?.length === 0} pick={() => onPick([])} />}
      </div>
      {rows.map(({ path, list }) => (
        <div key={groupName(path)} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label={`Inside ${groupName(path)}`}>
          <Chip label={`All ${path[path.length - 1]}`} pressed={filter!.length === path.length} pick={() => onPick(path)} />
          {list.map((g) => <Chip key={groupName(g)} label={g[g.length - 1]} pressed={startsWith(filter!, g)} pick={() => onPick(g)} />)}
        </div>
      ))}
    </div>
  );
}
