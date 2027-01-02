import { useState } from 'react';
import type { Habit, Prompt } from '../lib/habits';

/** Where Open goes for each tool. A prompt's own https link, when set, wins. */
export const TOOLS: { id: Prompt['tool']; label: string; url: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'meta', label: 'Meta AI', url: 'https://www.meta.ai/' },
  { id: 'other', label: 'Other', url: '' },
];
export const toolOf = (p: Prompt) => TOOLS.find((t) => t.id === p.tool) ?? TOOLS[4];
export const openUrl = (p: Prompt) => (p.url && /^https:\/\//.test(p.url) ? p.url : toolOf(p).url);

const btn = 'min-h-11 flex-1 whitespace-nowrap rounded-card border border-line-2 bg-panel px-3 text-[15px] font-medium disabled:opacity-40';

/** Start practice: the habit's prompt, Copy, Open in its tool, and Done. Nothing leaves the device unless you tap Open. */
export function Practice({ h, done, onDone, onEdit }: { h: Habit; done: boolean; onDone: () => void; onEdit?: () => void }) {
  const [copied, setCopied] = useState(false);
  const p = h.prompt;
  if (!p?.text.trim()) return <p className="text-sm leading-[1.45] text-ink-2">No practice prompt yet.{onEdit && <> <button type="button" onClick={onEdit} className="min-h-11 px-1 text-violet-ink">Add one</button></>}</p>;
  const copy = async () => { try { await navigator.clipboard.writeText(p.text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } };
  const url = openUrl(p), tool = toolOf(p);
  return (
    <div className="flex flex-col gap-2.5">
      <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-card border border-line-2 bg-bg p-3 font-sans text-[14px] leading-[1.5]">{p.text}</pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className={btn}>{copied ? 'Copied ✓' : 'Copy prompt'}</button>
        {url && <a href={url} target="_blank" rel="noopener noreferrer" className={`${btn} grid place-items-center text-violet-ink no-underline`}>Open {tool.label}</a>}
        <button type="button" aria-pressed={done} disabled={done} onClick={onDone} className={`${btn} ${done ? '' : '!border-violet !bg-violet !text-white'}`}>{done ? 'Done today ✓' : 'Done'}</button>
      </div>
    </div>
  );
}
