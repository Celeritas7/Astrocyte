import type { ReactNode } from 'react';
import { Screen } from './ui';

// The shared pieces of the light look: white cards on warm white, rounded corners, 16px text.
export const card = 'rounded-card border border-line-2 bg-panel';
export const primary = 'min-h-12 rounded-card bg-violet px-4 text-[15px] font-medium text-white disabled:opacity-40';
export const second = 'min-h-12 rounded-card border border-line-2 bg-panel px-4 text-[15px] font-medium disabled:opacity-40';
export const plain = 'min-h-11 px-1.5 text-[15px] text-ink-2';
export const field = 'min-h-[52px] w-full min-w-0 rounded-card border border-line-2 bg-panel px-4 text-base placeholder:text-ink-3 focus:border-violet focus:outline-none';
export const note = 'text-sm leading-[1.45] text-ink-2';

export function Page({ title, back, onBack, sub, children }: { title: string; /** Where Back goes, by name. */ back?: string; onBack?: () => void; sub?: ReactNode; children: ReactNode }) {
  return (
    <Screen className="pb-8">
      {onBack && <button type="button" onClick={onBack} className="-ml-1 -mt-2 mb-1 min-h-11 max-w-full self-start truncate px-1 text-base text-ink-2">‹ {back}</button>}
      <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-.01em]">{title}</h1>
      {sub && <p className="mt-0.5 text-[15px] leading-[1.45] text-ink-2">{sub}</p>}
      {children}
    </Screen>
  );
}

export function H2({ children, side }: { children: ReactNode; side?: ReactNode }) {
  return <h2 className="mb-2.5 mt-7 flex items-baseline justify-between gap-3 text-[17px] font-semibold"><span>{children}</span>{side && <span className="text-sm font-normal text-ink-2">{side}</span>}</h2>;
}

export function List({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <ul className={`${card} divide-y divide-line-2 overflow-hidden ${className}`}>{children}</ul>;
}

/** One line of a List that opens something. */
export function Go({ children, sub, side, onClick, label }: { children: ReactNode; sub?: ReactNode; side?: ReactNode; onClick: () => void; label?: string }) {
  return (
    <li>
      <button type="button" aria-label={label} onClick={onClick} className="flex min-h-[60px] w-full items-center justify-between gap-3.5 rounded-none px-4 py-2.5 text-left text-base">
        <span className="min-w-0 [overflow-wrap:anywhere]">{children}{sub && <span className="block text-sm leading-[1.45] text-ink-2">{sub}</span>}</span>
        <span className="flex-none whitespace-nowrap text-ink-2">{side}{side != null && ' '}<span aria-hidden="true">›</span></span>
      </button>
    </li>
  );
}

export function NotSaving() {
  return <p role="alert" className="mt-3 text-[15px] leading-[1.45] text-amber">This browser is not saving changes. They will be gone when you leave this page.</p>;
}

/** ‹ January 2027 › */
export function MonthSteps({ name, onBack, onNext }: { name: string; /** Missing = there is nothing that way. */ onBack?: () => void; onNext?: () => void }) {
  const step = 'size-12 flex-none rounded-card border border-line-2 bg-panel text-2xl leading-none text-ink-2 disabled:opacity-30';
  return (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button type="button" aria-label="Month before" disabled={!onBack} onClick={onBack} className={step}>‹</button>
      <h2 className="text-[17px] font-semibold">{name}</h2>
      <button type="button" aria-label="Month after" disabled={!onNext} onClick={onNext} className={step}>›</button>
    </div>
  );
}
