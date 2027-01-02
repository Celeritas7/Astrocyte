import { useState, type FormEvent } from 'react';
import type { HabitStore } from '../lib/habits';
import { GROUP_DEPTH } from '../lib/habits';
import { addGroup, allGroups, cleanName, groupName, removeGroup, renameGroup, setGroup, startsWith } from '../lib/groups';
import { inUse } from '../lib/ideas';
import { H2, List, Page, field, note, plain, primary } from '../components/kit';

/** Your own groups. Removing one never deletes a habit or a record: its habits move to "No group". */
export function Groups({ store, onBack }: { store: HabitStore; onBack: () => void }) {
  const { data, setData, blocked } = store;
  const groups = allGroups(data), habits = inUse(data.habits);
  const [parent, setParent] = useState('');
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [rename, setRename] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const under = groups.find((g) => groupName(g) === parent);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = cleanName(name);
    if (!n || blocked) return;
    setData((d) => addGroup(d, [...(under ?? []), n]));
    setName('');
  };
  const count = (g: string[]) => habits.filter((h) => startsWith(h.group, g)).length;
  return (
    <Page title="Groups" back="Habits" onBack={onBack} sub="For example Study › Languages › Japanese, or Office. A group is only a label: it doesn't change when a habit counts.">
      <H2>Add a group</H2>
      <form onSubmit={add} className="flex flex-col gap-3">
        <label className={note}>Inside
          <select value={parent} onChange={(e) => setParent(e.target.value)} className={`${field} mt-1.5 text-ink-1`}>
            <option value="">Nothing (a top group)</option>
            {groups.filter((g) => g.length < GROUP_DEPTH).map((g) => <option key={groupName(g)} value={groupName(g)}>{groupName(g)}</option>)}
          </select>
        </label>
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Group name" placeholder={under ? 'For example: Japanese' : 'For example: Study'} className={field} />
        <button type="submit" disabled={blocked || !cleanName(name)} className={primary}>Add group</button>
      </form>
      <H2 side={groups.length ? `${groups.length}` : undefined}>Your groups</H2>
      {groups.length ? <List>{groups.map((g) => {
        const key = groupName(g), n = count(g);
        return (
          <li key={key} className="px-4 py-2.5">
            <div className="flex min-h-11 items-center gap-2" style={{ paddingLeft: `${(g.length - 1) * 16}px` }}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{g[g.length - 1]}<span className="block text-sm text-ink-2">{n} habit{n === 1 ? '' : 's'}{n ? ` · ${habits.filter((h) => startsWith(h.group, g)).slice(0, 3).map((h) => h.name).join(', ')}${n > 3 ? '…' : ''}` : ''}</span></span>
              <button type="button" disabled={blocked} aria-expanded={picking === key} onClick={() => setPicking(picking === key ? null : key)} className={`${plain} text-violet-ink`}>Habits</button>
              <button type="button" disabled={blocked} onClick={() => { setEditing(editing === key ? null : key); setRename(g[g.length - 1]); }} className={plain}>Rename</button>
              <button type="button" disabled={blocked} onClick={() => { if (window.confirm(`Remove the group “${key}”? ${n ? `Its ${n} habit${n === 1 ? '' : 's'} and all their records are kept, with no group.` : 'No habit is in it.'}`)) setData((d) => removeGroup(d, g)); }} className={plain}>Remove</button>
            </div>
            {picking === key && <fieldset className="mt-2 flex flex-col rounded-card border border-line-2 px-3 py-1.5">
              <legend className="px-1 text-sm text-ink-2">Tick every habit that belongs in {key}</legend>
              {habits.map((h) => { const here = !!h.group && groupName(h.group) === key; return (
                <label key={h.id} className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" disabled={blocked} checked={here} onChange={() => setData((d) => ({ ...d, habits: d.habits.map((x) => (x.id === h.id ? setGroup(x, here ? null : g) : x)) }))} className="size-5 flex-none accent-violet" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{h.name}{h.group?.length && !here ? <span className="block text-xs text-ink-2">now in {groupName(h.group)}</span> : null}</span></label>
              ); })}
              {!habits.length && <p className={note}>No habits yet.</p>}
            </fieldset>}
            {editing === key && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n2 = cleanName(rename); if (n2) setData((d) => renameGroup(d, g, [...g.slice(0, -1), n2])); setEditing(null); }}>
              <input value={rename} maxLength={60} autoFocus aria-label={`New name for ${key}`} onChange={(e) => setRename(e.target.value)} className={field} />
              <button type="submit" disabled={!cleanName(rename)} className={`${primary} flex-none`}>Save</button>
            </form>}
          </li>
        );
      })}</List> : <p className={note}>No groups yet. Habits without a group show under All.</p>}
      <p className={`${note} mt-4`}>Groups that have a habit in them sync with your habits. An empty group stays on this device until a habit is put in it.</p>
    </Page>
  );
}
