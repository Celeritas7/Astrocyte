import { fromAkatsuki, soon, unseen } from '../lib/around';
import { useFinds } from '../lib/useLists';
import { Go, H2, List } from './kit';

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });
const left = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `${n} days left`);

/** On Today: new finds, and the nearest deadlines and plans. Nothing when there are none. */
export function ComingUp({ userId, onOpen }: { userId: string | null; onOpen: () => void }) {
  const { list, today } = useFinds(userId);
  const near = soon(list, today), fresh = unseen(list, today).filter(fromAkatsuki).length;
  if (!near.length && !fresh) return null;
  return (
    <section aria-label="Coming up">
      <H2>Coming up</H2>
      <List>
        {near.slice(0, 3).map(({ item, what, days }) => (
          <Go key={item.id} onClick={onOpen} sub={<span className="text-amber">{what === 'apply' ? (days > 1 ? `Apply by ${weekday(item.deadline!)}, ${left(days)}` : `Apply ${left(days)}`) : `Going ${days > 1 ? `on ${weekday(item.date!)}` : left(days)}`}</span>}>{item.title}</Go>
        ))}
        {(fresh > 0 || near.length > 3) && <Go onClick={onOpen} side={near.length > 3 ? `${near.length - 3} more` : undefined}>{fresh > 0 ? <><span className="text-violet-ink">{fresh} new</span> found for you</> : 'Explore'}</Go>}
      </List>
    </section>
  );
}
