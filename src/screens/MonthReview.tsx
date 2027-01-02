import { useEffect, useMemo, useState } from 'react';
import { H2, List, MonthSteps, Page, card, note } from '../components/kit';
import { daysIn, readBudget, shiftMonth } from '../lib/budget';
import { today as localDay, useHabits, type Mark } from '../lib/habits';
import { firstMonth, monthReview, openingMonth, type HabitReview, type Part } from '../lib/review';
import { load } from '../lib/store';
import { META, SYNCED } from '../lib/sync';

const date = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', o);
const monthName = (m: string, o: Intl.DateTimeFormatOptions = { month: 'long' }) => date(`${m}-01`, o);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const of = (p: Part) => `${p.done} of ${p.of}`;

const CELL: Record<Mark, string> = {
  done: 'border-violet bg-violet', logged: 'border-violet', part: 'border-violet bg-violet/40',
  lapse: 'border-amber bg-amber', missed: 'border-ink-3', neutral: 'border-dashed border-line-2', none: 'border-line-2',
};
/** One cell per day of the month. Weekends have a line under them. */
function Strip({ r, label }: { r: HabitReview; label: string }) {
  return (
    <div className="mt-3 flex gap-0.5" role="img" aria-label={label}>
      {r.days.map((d) => (
        <span key={d.day} className="flex-1">
          <span className={`block h-[18px] rounded-[3px] ${d.mark ? `border ${CELL[d.mark]}` : ''}`} />
          <span className={`mt-[3px] block h-px ${d.weekend ? 'bg-ink-3' : ''}`} />
        </span>
      ))}
    </div>
  );
}

function HabitBlock({ r, before, beforeLabel }: { r: HabitReview; before: HabitReview | null; beforeLabel: string }) {
  const h = r.habit, breaking = h.kind === 'breaking';
  const count = (x: HabitReview) => (x.weekly ? plural(x.all.done, 'day') : breaking ? (x.all.of ? `held off ${of(x.all)} days` : 'no outcome logged') : `${of(x.all)} days`);
  const parts = breaking
    ? [r.lapse && `gave in on ${plural(r.lapse, 'day')}`, r.cravings && plural(r.cravings, 'craving'), r.rest && `${r.rest} not applicable`, r.blank && `${r.blank} without an outcome`]
    : [r.partial && `${r.partial} partial`, r.missed && `${r.missed} missed`, r.rest && `${r.rest} rest`, r.blank && !r.weekly && `${r.blank} not logged`];
  const detail = parts.filter(Boolean).join(' · ');
  const split = !r.weekly && r.weekday.of > 0 && r.weekend.of > 0;
  return (
    <li className="px-4 py-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="min-w-0 text-base leading-[1.35] [overflow-wrap:anywhere]">{h.name}</h3>
        <span className="flex-none text-[15px] text-violet-ink">{count(r)}</span>
      </div>
      <Strip r={r} label={`${h.name}: ${count(r)}${detail ? `, ${detail}` : ''}`} />
      <div className="mt-2 flex flex-col gap-0.5 text-sm leading-[1.45] text-ink-2">
        {detail && <p>{detail}</p>}
        {split && <p>Weekdays {of(r.weekday)} · weekends {of(r.weekend)}</p>}
        {before && (before.all.of > 0 || before.weekly) && <p>{beforeLabel}: {count(before)}</p>}
      </div>
    </li>
  );
}

export function MonthReview({ userId = null, back = 'Back', onBack }: { userId?: string | null; back?: string; onBack: () => void }) {
  const { data, blocked, error } = useHabits();
  const [saved, setSaved] = useState(readBudget);
  useEffect(() => { const pulled = () => setSaved(readBudget()); window.addEventListener(SYNCED, pulled); return () => window.removeEventListener(SYNCED, pulled); }, []);
  // Like the Budget tab: a budget synced with another account is not shown.
  const owner = load<{ user?: string } | null>(META, null)?.user, mine = !userId || !owner || owner === userId;
  const budget = useMemo(() => (mine ? saved : []), [mine, saved]);
  const now = localDay(), first = firstMonth(data.habits, budget, now);
  const [month, setMonth] = useState(() => openingMonth(first, now));
  const v = useMemo(() => monthReview(data.habits, budget, month, now), [data.habits, budget, month, now]);
  const { tried, target, before, beforeTarget } = v.budget;
  const beforeLabel = v.upTo && v.upTo < daysIn(v.previous) ? `${monthName(v.previous)}, first ${plural(v.upTo, 'day')}` : monthName(v.previous);
  const go = (n: number) => { setMonth(shiftMonth(month, n)); window.scrollTo(0, 0); };

  const dated = (day: string) => <span className="w-[58px] flex-none text-sm leading-[1.7] text-ink-2">{date(day, { day: 'numeric', month: 'short' })}</span>;

  return (
    <Page title="Month review" back={back} onBack={onBack} sub={blocked ? error : v.recorded ? `Something recorded on ${v.recorded} of ${plural(v.days, 'day')}${v.upTo ? ' so far' : ''}.` : `Nothing recorded in ${monthName(month)}${v.upTo ? ' yet' : ''}.`}>
      <MonthSteps name={monthName(month, { month: 'long', year: 'numeric' })} onBack={month > first ? () => go(-1) : undefined} onNext={month < now.slice(0, 7) ? () => go(1) : undefined} />

      {v.habits.length > 0 && (
        <section aria-label="Habits">
          <H2>Habits</H2>
          <List>{v.habits.map((h) => <HabitBlock key={h.now.habit.id} r={h.now} before={h.before} beforeLabel={beforeLabel} />)}</List>
          <p className={`mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 ${note}`}>
            {([['done', 'done or held off'], ['part', 'partly'], ['lapse', 'gave in'], ['missed', 'missed'], ['neutral', 'rest'], ['none', 'not logged']] as [Mark, string][])
              .filter(([m]) => v.habits.some((h) => h.now.days.some((d) => d.mark === m)))
              .map(([m, t]) => <span key={m} className="flex items-center gap-1.5"><i aria-hidden="true" className={`size-3 rounded-[3px] border ${CELL[m]}`} />{t}</span>)}
            <span>underlined = weekend</span>
          </p>
        </section>
      )}

      {(tried.length > 0 || target != null) && (
        <section aria-label="New things">
          <H2 side={target != null ? `${tried.length} of ${target}` : tried.length}>New things</H2>
          {tried.length > 0 && <ul className={`${card} divide-y divide-line-2`}>{[...tried].reverse().map((t) => <li key={t.id} className="flex gap-3 px-4 py-3 text-base">{dated(t.day)}<span className={`min-w-0 [overflow-wrap:anywhere] ${t.note ? '' : 'text-ink-2'}`}>{t.note ?? 'No note'}</span></li>)}</ul>}
          {(before > 0 || beforeTarget != null) && <p className={`mt-2.5 ${note}`}>{beforeLabel}: {before}</p>}
        </section>
      )}

      {v.notes.length > 0 && (
        <section aria-label="Your notes">
          <H2 side={v.notes.length}>Your notes</H2>
          <ul className={`${card} divide-y divide-line-2`}>{v.notes.map((n, i) => <li key={i} className="flex gap-3 px-4 py-3 text-base">{dated(n.day)}<span className="min-w-0 [overflow-wrap:anywhere]">{n.text}<span className="block text-sm text-ink-2">{n.habit}{n.time && ` · ${n.time}`}</span></span></li>)}</ul>
        </section>
      )}

      <p className={`mt-7 ${note}`}>A habit counts from its first record. “Not logged” means no answer, not that it wasn’t done. Rest days are left out of the count.</p>
    </Page>
  );
}
