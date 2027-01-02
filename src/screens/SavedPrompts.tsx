import { useState } from 'react';
import { useBackLayer } from '../lib/backStack';
import { COPY_FAILED, useCopy } from '../lib/copy';
import { TEXT_MAX, type Own } from '../lib/prompts';
import { usePrompts } from '../lib/useLists';
import { listsText, useSyncState } from '../lib/useSync';
import { NotSaving, Page, card, field, note, primary, second } from '../components/kit';

function EditPrompt({ start, isNew, onSave, onBack, onRemove }: { start: Own; isNew: boolean; onSave: (o: Own) => void; onBack: () => void; onRemove: () => void }) {
  const [title, setTitle] = useState(start.title);
  const [text, setText] = useState(start.text);
  const [sure, setSure] = useState(false);
  return (
    <Page title={isNew ? 'New prompt' : 'Edit prompt'} back="Saved prompts" onBack={onBack}>
      <input aria-label="Name of the prompt" placeholder="Name" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={`${field} mt-4`} />
      <textarea aria-label="Prompt text" placeholder="What should it ask?" maxLength={TEXT_MAX} rows={9} value={text} onChange={(e) => setText(e.target.value)} className={`${field} mt-2.5 py-3.5 leading-[1.45]`} />
      <div className="mt-3 flex gap-2.5">
        <button type="button" disabled={!text.trim()} onClick={() => onSave({ ...start, title: title.trim() || 'My prompt', text: text.trim() })} className={`${primary} flex-1`}>Save</button>
        {!isNew && <button type="button" onClick={() => (sure ? onRemove() : setSure(true))} className={second}>{sure ? 'Tap again to remove' : 'Remove'}</button>}
      </div>
    </Page>
  );
}

/** Questions the user keeps for other AI apps. */
export function SavedPrompts({ userId = null, onBack }: { userId?: string | null; onBack: () => void }) {
  const { saved, other, lost, change } = usePrompts(userId), sync = useSyncState();
  const [editing, setEditing] = useState<Own | null>(null);
  const { copied, failed, copy } = useCopy();
  useBackLayer(editing != null, () => setEditing(null));

  if (other) return <Page title="Saved prompts" back="Explore" onBack={onBack}><p className="mt-4 text-[15px] text-ink-2">The prompts on this device belong to a different account, so they are not shown.</p></Page>;
  if (editing) {
    const isNew = !saved.own.some((x) => x.id === editing.id), close = () => { setEditing(null); window.scrollTo(0, 0); };
    return <EditPrompt key={editing.id} start={editing} isNew={isNew} onBack={close}
      onSave={(o) => { change((s) => ({ ...s, own: s.own.some((x) => x.id === o.id) ? s.own.map((x) => (x.id === o.id ? o : x)) : [...s.own, o] })); close(); }}
      onRemove={() => { change((s) => ({ ...s, own: s.own.filter((x) => x.id !== editing.id) })); close(); }} />;
  }
  return (
    <Page title="Saved prompts" back="Explore" onBack={onBack} sub="Questions you use often in other AI apps.">
      {lost && <NotSaving />}
      <ul className="mt-4 flex flex-col gap-3">{saved.own.map((o) => (
        <li key={o.id} className={`${card} p-[18px]`}>
          <h2 className="text-[17px] font-semibold leading-[1.35] [overflow-wrap:anywhere]">{o.title}</h2>
          <p className={`mt-1 whitespace-pre-line text-[15px] leading-[1.45] text-ink-2 select-text [overflow-wrap:anywhere] ${failed === o.id ? '' : 'line-clamp-2'}`}>{o.text}</p>
          {failed === o.id && <p role="status" className={`mt-2.5 ${note}`}>{COPY_FAILED}</p>}
          <div className="mt-3.5 flex gap-2.5">
            <button type="button" aria-label={copied === o.id ? undefined : `Copy ${o.title}`} onClick={() => copy(o.id, o.text)} className={`${primary} flex-1`}>{copied === o.id ? 'Copied ✓' : 'Copy'}</button>
            <button type="button" aria-label={`Edit ${o.title}`} onClick={() => { setEditing(o); window.scrollTo(0, 0); }} className={`${second} flex-1`}>Edit</button>
          </div>
        </li>
      ))}</ul>
      <button type="button" onClick={() => { setEditing({ id: crypto.randomUUID(), title: '', text: '' }); window.scrollTo(0, 0); }} className={`${second} mt-3 w-full text-violet-ink`}>+ New prompt</button>
      <p className={`mt-4 ${note}`}>{listsText(sync)}</p>
    </Page>
  );
}
