import type { ReactNode } from 'react';

export function Screen({ children, wide = false, className = '' }: { children: ReactNode; wide?: boolean; className?: string }) {
  return (
    <div className={`mx-auto flex w-full flex-1 flex-col px-5 ${wide ? 'max-w-[480px] md:max-w-[1180px] md:px-9' : 'max-w-[480px]'} ${className}`}>
      {children}
    </div>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-2 font-mono text-[11px] font-medium leading-none tracking-[.1em] text-ink-3">
      <svg width="24" height="14" viewBox="0 0 24 14" className="overflow-visible" aria-hidden>
        <g stroke="var(--color-ink-2)" strokeWidth={1.2}>
          <line x1="1" y1="2" x2="6" y2="7" />
          <line x1="1" y1="7" x2="6" y2="7" />
          <line x1="1" y1="12" x2="6" y2="7" />
          <line x1="10" y1="7" x2="21" y2="7" />
        </g>
        <circle cx="7" cy="7" r="3" fill="var(--color-violet)" />
        <circle cx="22" cy="7" r="1.5" fill="var(--color-ink-3)" />
      </svg>
      astrocyte
    </div>
  );
}

export function Chip({ on, onClick, children, solid = false, disabled = false, className = '' }: {
  on: boolean; onClick: () => void; children: ReactNode; solid?: boolean; disabled?: boolean; className?: string;
}) {
  const look = on
    ? solid ? 'border-violet bg-violet font-semibold text-bg' : 'border-violet bg-violet/15 text-ink-1'
    : 'border-line-2 text-ink-2';
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={`flex h-12 items-center justify-center border text-sm font-medium disabled:opacity-40 ${look} ${className}`}>
      {children}
    </button>
  );
}
