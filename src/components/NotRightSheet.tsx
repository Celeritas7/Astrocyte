import { useEffect, useRef, useState } from 'react';
import type { Answer } from '../lib/flags';
import { REASONS } from '../lib/words';
import { field, primary, second } from './kit';

/** The answer "not right", with a reason that can be skipped. */
export function NotRightSheet({ claim, onClose, onSave }: { claim: string; onClose: () => void; onSave: (a: Pick<Answer, 'ground' | 'text'>) => void }) {
  const [ground, setGround] = useState<string | null>(null);
  const [text, setText] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const draft = ground != null || text.trim() !== '';
  useEffect(() => { panel.current?.focus(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Not right" onClick={draft ? undefined : onClose} className="fixed inset-0 z-50 flex flex-col justify-end bg-ink-1/50">
      <div ref={panel} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="mx-auto max-h-dvh w-full max-w-[480px] overflow-y-auto rounded-t-[20px] bg-bg px-5 pt-5 outline-none pb-[max(env(safe-area-inset-bottom),28px)]">
        <h2 className="text-[22px] font-semibold leading-tight">Not right</h2>
        <p className="mt-1 text-[15px] leading-[1.45] text-ink-2">{claim}</p>
        <p className="mt-4 text-[15px]">Why? You can skip this.</p>
        <div className="mt-2.5 flex flex-col gap-2">
          {Object.entries(REASONS).map(([k, l]) => <button key={k} type="button" aria-pressed={ground === k} onClick={() => setGround(ground === k ? null : k)} className={`min-h-12 rounded-card border px-4 text-left text-[15px] font-medium ${ground === k ? 'border-violet bg-violet-soft text-violet-ink' : 'border-line-2 bg-panel'}`}>{l}</button>)}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} aria-label="In your words" placeholder="In your words (optional)" className={`${field} mt-2.5 resize-none py-3`} />
        <div className="mt-4 flex gap-2.5">
          <button type="button" onClick={() => { onSave({ ground: ground ?? undefined, text: text.trim() || undefined }); onClose(); }} className={`${primary} flex-1`}>Save</button>
          <button type="button" onClick={onClose} className={`${second} flex-1`}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
