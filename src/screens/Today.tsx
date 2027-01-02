import type { Pattern } from '../lib/autopilot';
import { useHabits } from '../lib/habits';
import { BreakPattern } from '../components/BreakPattern';
import { ComingUp } from '../components/ComingUp';
import { TodayHabits } from '../components/TodayHabits';
import { Screen } from '../components/ui';

const greeting = (h: number) => (h < 4 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');

/** Only what is for today: one small change, the habits, and what is coming up. */
export function Today({ userId, pattern, onHabits, onExplore }: { userId: string | null; pattern: Pattern | null; onHabits: () => void; onExplore: () => void }) {
  const habits = useHabits(), now = new Date();
  return (
    <Screen className="pb-8">
      <p className="text-[15px] leading-[1.45] text-ink-2">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}</p>
      <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-.01em]">{greeting(now.getHours())}</h1>
      <BreakPattern pattern={pattern} userId={userId} />
      <TodayHabits store={habits} onOpen={onHabits} />
      <ComingUp userId={userId} onOpen={onExplore} />
    </Screen>
  );
}
