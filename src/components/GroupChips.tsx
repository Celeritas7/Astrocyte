import { useState, type FormEvent, type ReactNode } from 'react';
import { GROUP_DEPTH, type Data, type HabitStore } from '../lib/habits';
import { addGroup, allGroups, cleanName, groupName, liveFilter, readFilter, removeGroup, renameGroup, setGroup, startsWith, type Filter } from '../lib/groups';
import { inUse } from '../lib/ideas';
import { load, save } from '../lib/store';

/** The last folder picked. This device only; it is not synced. */
export const FILTER_KEY = 'astrocyte.habits.filter.v1';
export function useFilter(data: Pick<Data, 'habits' | 'groups'>): [Filter, (f: Filter) => void] {
  const [f, setF] = useState<Filter>(() => readFilter(load(FILTER_KEY, null)));
  const pick = (next: Filter) => { setF(next); save(FILTER_KEY, next); };
  return [liveFilter(data, f), pick];
}

const row = 'flex min-h-11 w-full items-center gap-2 rounded-none px-4 text-left text-[15px]';
const small = 'min-h-11 rounded-card border border-line-2 bg-panel px-3 text-[14px] disabled:opacity-40';

/**
 * One line that says where you are ("Study › Languages ⌄"). Tapping it opens the folder list:
 * jump anywhere, add a folder, rename or remove this one, or put habits in it. Nothing else on screen.
 */
export function FolderSwitcher({ store, filter, onPick, side }: { store: HabitStore; filter: Filter; onPick: (f: Filter) => void; side?: ReactNode }) {
  const { data, setData, blocked } = store;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'' | 'rename' | 'habits'>('');
  const [rename, setRename] = useState('');
  const folders = allGroups(data), habits = inUse(data.habits);
  const here = filter && filter.length ? filter : null;
  const title = filter === null ? 'All habits' : filter.length ? groupName(filter) : 'No folder';
  const count = (g: string[]) => habits.filter((h) => startsWith(h.group, g)).length;
  const go = (f: Filter) => { onPick(f); setOpen(false); setMode(''); };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = cleanName(name), path = [...(here && here.length < GROUP_DEPTH ? here : []), n];
    if (!n || blocked) return;
    setData((d) => addGroup(d, path));
    setName('');
  };
  return (
    <div className="mt-3">
      <div className="flex items-center gap-2">
        <button type="button" aria-expanded={open} aria-label={`Folder: ${title}. Change folder`} onClick={() => { setOpen(!open); setMode(''); }} className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-card px-1 text-left text-[17px] font-semibold">
          <span className="min-w-0 truncate">{title}</span><span aria-hidden="true" className={`flex-none text-ink-2 transition-transform ${open ? 'rotate-180' : ''}`}>⌄</span>
        </button>
        {side}
      </div>
      {open && (
        <div className="mt-1 rounded-card border border-line-2 bg-panel">
          <ul className="max-h-[50vh] divide-y divide-line-2 overflow-y-auto" aria-label="Folders">
            <li><button type="button" aria-current={filter === null || undefined} onClick={() => go(null)} className={`${row} ${filter === null ? 'font-semibold text-violet-ink' : ''}`}>All habits<span className="ml-auto text-sm text-ink-2">{habits.length}</span></button></li>
            {folders.map((g) => { const on = !!filter?.length && groupName(filter) === groupName(g); return (
              <li key={groupName(g)}><button type="button" aria-current={on || undefined} onClick={() => go(g)} className={`${row} ${on ? 'font-semibold text-violet-ink' : ''}`} style={{ paddingLeft: `${16 + (g.length - 1) * 18}px` }}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{g[g.length - 1]}</span><span className="ml-auto text-sm text-ink-2">{count(g)}</span></button></li>
            ); })}
            {folders.length > 0 && habits.some((h) => !h.group?.length) && <li><button type="button" onClick={() => go([])} className={`${row} text-ink-2`}>No folder<span className="ml-auto text-sm">{habits.filter((h) => !h.group?.length).length}</span></button></li>}
          </ul>
          <div className="flex flex-col gap-2 border-t border-line-2 p-3">
            <form onSubmit={add} className="flex gap-2">
              <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="New folder name" placeholder={here && here.length < GROUP_DEPTH ? `New folder in ${here[here.length - 1]}` : 'New folder'} className="min-h-11 min-w-0 flex-1 rounded-card border border-line-2 bg-panel px-3 text-base" />
              <button type="submit" disabled={blocked || !cleanName(name)} className={small}>Add</button>
            </form>
            {here && <div className="flex flex-wrap gap-2">
              <button type="button" disabled={blocked} aria-pressed={mode === 'habits'} onClick={() => setMode(mode === 'habits' ? '' : 'habits')} className={small}>Put habits here</button>
              <button type="button" disabled={blocked} aria-pressed={mode === 'rename'} onClick={() => { setMode(mode === 'rename' ? '' : 'rename'); setRename(here[here.length - 1]); }} className={small}>Rename</button>
              <button type="button" disabled={blocked} onClick={() => { const n = count(here); if (window.confirm(`Remove the folder “${groupName(here)}”? ${n ? `Its ${n} habit${n === 1 ? '' : 's'} and all their records are kept, with no folder.` : 'No habit is in it.'}`)) { setData((d) => removeGroup(d, here)); go(null); } }} className={small}>Remove</button>
            </div>}
            {here && mode === 'rename' && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = cleanName(rename); if (n) { const to = [...here.slice(0, -1), n]; setData((d) => renameGroup(d, here, to)); onPick(to); } setMode(''); }}>
              <input value={rename} maxLength={60} autoFocus aria-label={`New name for ${groupName(here)}`} onChange={(e) => setRename(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-card border border-line-2 bg-panel px-3 text-base" />
              <button type="submit" disabled={!cleanName(rename)} className={small}>Save</button>
            </form>}
            {here && mode === 'habits' && <fieldset className="flex flex-col">
              <legend className="text-sm text-ink-2">Tick every habit that belongs in {here[here.length - 1]}</legend>
              {habits.map((h) => { const inside = !!h.group && groupName(h.group) === groupName(here); return (
                <label key={h.id} className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" disabled={blocked} checked={inside} onChange={() => setData((d) => ({ ...d, habits: d.habits.map((x) => (x.id === h.id ? setGroup(x, inside ? null : here) : x)) }))} className="size-5 flex-none accent-violet" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{h.name}{h.group?.length && !inside ? <span className="block text-xs text-ink-2">now in {groupName(h.group)}</span> : null}</span></label>
              ); })}
            </fieldset>}
          </div>
        </div>
      )}
    </div>
  );
}
