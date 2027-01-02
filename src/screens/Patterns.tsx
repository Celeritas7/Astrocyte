import type { Trajectory } from '../types';
import { TrajectoryChart } from '../components/Trajectory';
import { H2, List, Page, card, note } from '../components/kit';

/** The rest of the plan. They get a line once there is something real to measure. */
const LATER = [
  ['Easy belief', 'Taking something as true without checking it', 'What you were told'],
  ['Picking up from others', 'Doing something because someone around you does', 'What you picked up'],
  ['Fixed opinions', 'An opinion that never moves', 'The same question, asked again months later'],
  ['Less exploring', 'Choosing the familiar more and more', 'Your decisions and new things'],
];

export function Patterns({ line, onBack }: { /** From the user's own stays. */ line: Trajectory | null; onBack: () => void }) {
  return (
    <Page title="Five patterns" back="Mirror" onBack={onBack} sub="What Astrocyte is meant to notice. Only the first is measured so far.">
      <H2 side={line ? `${line.points.length} days` : undefined}>Autopilot</H2>
      <section aria-label="Autopilot" className={`${card} p-4`}>
        <p className="text-[15px] leading-[1.45] text-ink-2">The same way or place at the same time, again and again.</p>
        {line ? <>
          <TrajectoryChart t={line} className="mt-4 h-[90px]" />
          <div className="mt-1.5 flex justify-between text-sm text-ink-3"><span>{line.axis[0]}</span><span>Today</span></div>
          <p className={`mt-2.5 ${note}`}>Higher = it came back on more days. Above the dashed line it shows on Mirror. The shaded part is how unsure the app is.</p>
        </> : <p className="mt-2 text-[15px]">Too few days recorded yet.</p>}
      </section>
      <H2 side="Not measured yet">The other four</H2>
      <List>{LATER.map(([name, what, from]) => <li key={name} className="px-4 py-3.5"><p className="text-base">{name}</p><p className={note}>{what}</p><p className="text-sm leading-[1.45] text-ink-3">Would come from: {from[0].toLowerCase() + from.slice(1)}</p></li>)}</List>
    </Page>
  );
}
