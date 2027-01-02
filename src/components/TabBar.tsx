import type { ReactNode } from 'react';
import type { Tab } from '../types';

const ICONS: Record<Tab, ReactNode> = {
  today: <><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /><circle cx="12" cy="12" r="4" /></>,
  habits: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4" /></>,
  explore: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  mirror: <path d="M3 17c3-9 5-9 8-3s5 4 10-7" />,
};
const NAMES: Record<Tab, string> = { today: 'Today', habits: 'Habits', explore: 'Explore', mirror: 'Mirror' };

export function TabBar({ tab, onTab, onAdd }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void }) {
  const item = (id: Tab) => (
    <button key={id} type="button" onClick={() => onTab(id)} aria-current={id === tab ? 'page' : undefined}
      className={`flex min-h-[52px] flex-col items-center justify-center gap-1 text-[13px] leading-none ${id === tab ? 'font-semibold text-violet-ink' : 'text-ink-2'}`}>
      <svg viewBox="0 0 24 24" className="size-[22px] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]" aria-hidden="true">{ICONS[id]}</svg>
      {NAMES[id]}
    </button>
  );
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-40 border-t border-line-2 bg-bg pb-[max(env(safe-area-inset-bottom),10px)]">
      <div className="mx-auto grid max-w-[480px] grid-cols-5 items-center px-1.5 pt-1.5">
        {item('today')}{item('habits')}
        <button type="button" aria-label="Add" onClick={onAdd} className="mx-auto grid size-[52px] place-items-center rounded-full bg-violet text-white">
          <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current [stroke-linecap:round] [stroke-width:2]" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        {item('explore')}{item('mirror')}
      </div>
    </nav>
  );
}
