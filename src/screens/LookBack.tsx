import { useMemo, useState } from 'react';
import { H2, List, MonthSteps, Page, card, note, plain } from '../components/kit';
import { addDays, dayLabel, tokyoDay } from '../lib/autopilot';
import { SETTLE, addMonths, firstVisits, monthDays, monthOf, span, topPlaces, type DaySummary } from '../lib/days';
import { duration } from '../lib/novelty';
import type { Change } from '../lib/daysSync';
import type { DaysState } from '../lib/useDays';
import { percent, sayClaim } from '../lib/words';

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const hours = (m: number) => (m < 60 ? `${m} min` : `${Math.round(m / 60)} h`);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const STATUS = {
  loading: 'Reading saved days…',
  saved: 'Saved in your account, one summary per day. No coordinates.',
  failed: 'Showing the copy on this device. The last save did not go through; it will try again.',
  setup: 'Only the last days are shown. Nothing is saved yet: run sql/astrocyte_days_R2.sql in Supabase.',
};

/** Named places with a figure on the right. */
const Rows = ({ list }: { list: { k: string; name: string; side: string; fresh?: boolean }[] }) => (
  <List>{list.map((p) => <li key={p.k} className="flex justify-between gap-4 px-4 py-3 text-base"><span className="min-w-0 [overflow-wrap:anywhere]">{p.name}{p.fresh && <span className="block text-sm text-violet-ink">First visit</span>}</span><span className="flex-none text-[15px] text-ink-2">{p.side}</span></li>)}</List>
);

function Detail({ day, d, fresh, today }: { day: string; d?: DaySummary; fresh?: string[]; today: boolean }) {
  return (
    <section aria-label={`Day ${dayLabel(day)}`}>
      <H2>{today ? 'Today' : new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</H2>
      <p className="mb-3 text-[15px] leading-[1.45] text-ink-2">
        {d?.novelty != null ? `${percent(d.novelty)} of the time somewhere you usually are not at that hour.`
          : !d?.recorded ? 'Nothing recorded since 06:00.' : d.recorded < 540 ? `${duration(d.recorded)} recorded since 06:00${today ? ' so far' : ''}, too little to compare.` : 'Too few days before it to compare with.'}
        {d?.claim && <span className="block">Most repeated then: {sayClaim(d.claim)}</span>}
      </p>
      {!!d?.places.length && <Rows list={d.places.map((p) => ({ k: p.k, name: p.n, side: hours(p.m), fresh: fresh?.includes(p.n) }))} />}
    </section>
  );
}

const reading = (v: number | null) => (v == null ? 'none' : percent(v));
/** Only the numbers that moved. */
function moved({ before: a, after: b }: Change): string {
  const out: string[] = [];
  if (a.recorded !== b.recorded) out.push(`recorded ${duration(a.recorded)} → ${duration(b.recorded)}`);
  if (a.novelty !== b.novelty) out.push(`out of the usual ${reading(a.novelty)} → ${reading(b.novelty)}`);
  if (a.f1 !== b.f1) out.push(`repeated ${reading(a.f1)} → ${reading(b.f1)}`);
  else if (a.claim !== b.claim) out.push('the wording of what repeated');
  if (!out.length) out.push('time per place');
  return out.join(' · ');
}

function Changes({ list, onDone }: { list: Change[]; onDone: () => void }) {
  return (
    <section aria-label="Days worked out again" className={`${card} mt-4 p-4 pb-1.5`}>
      <p className="text-base font-medium">{plural(list.length, 'day')} changed</p>
      <p className={`mt-1 ${note}`}>All saved days were worked out again. When the phone went silent and came back at the same place, that is no longer counted as a new arrival.</p>
      <ul className="mt-3 flex flex-col gap-2 text-[15px] leading-[1.45]">
        {list.map((c) => <li key={c.day}>{dayLabel(c.day)} {shortDay(c.day).split(' ')[1]}<span className="block text-sm text-ink-2">{moved(c)}</span></li>)}
      </ul>
      <button type="button" onClick={onDone} className={`mt-1 ${plain} -ml-1.5`}>Hide this list</button>
    </section>
  );
}

export function LookBack({ s, onBack }: { s: DaysState; onBack: () => void }) {
  const today = tokyoDay(Date.now());
  const [month, setMonth] = useState(monthOf(today));
  const [picked, setPicked] = useState<string | null>(today);
  const byDay = useMemo(() => new Map(s.days.map((d) => [d.day, d])), [s.days]);
  const fresh = useMemo(() => firstVisits(s.days), [s.days]);
  const start = span(s.days)?.from ?? today;
  const settled = addDays(start, SETTLE);
  const { blanks, days } = monthDays(month);
  const inMonth = days.flatMap((d) => byDay.get(d) ?? []);
  const inRecord = days.filter((d) => d >= start && d <= today);
  const read = inMonth.filter((d) => d.novelty != null);
  const top = topPlaces(inMonth).slice(0, 8);
  const firsts = days.flatMap((d) => (fresh.get(d) ?? []).map((name) => ({ d, name })));
  const go = (n: number) => { setMonth(addMonths(month, n)); setPicked(null); };

  return (
    <Page title="Day by day" back="Mirror" onBack={onBack} sub="Where you were, and how unusual each day was.">
      <MonthSteps name={monthName(month)} onBack={month > monthOf(start) ? () => go(-1) : undefined} onNext={month < monthOf(today) ? () => go(1) : undefined} />
      {s.changed.length > 0 && <Changes list={s.changed} onDone={s.dismiss} />}

      <div className={`${card} mt-3 p-1`}>
        <div className="grid grid-cols-7 text-center">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} aria-hidden="true" className="py-1.5 text-sm text-ink-3">{d}</span>)}
          {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
          {days.map((d) => {
            const v = byDay.get(d)?.novelty ?? null, num = Number(d.slice(8));
            if (d < start || d > today) return <span key={d} className="grid h-[50px] place-items-center text-[15px] text-ink-4">{num}</span>;
            return (
              <button key={d} type="button" aria-pressed={picked === d} aria-current={d === today ? 'date' : undefined} onClick={() => setPicked(picked === d ? null : d)}
                aria-label={`${dayLabel(d)}, ${v == null ? 'too little recorded' : `${percent(v)} out of the usual`}${fresh.has(d) ? ', first visit' : ''}`} className="h-[50px] min-w-0 p-[3px]">
                <span className={`relative grid size-full place-items-center overflow-hidden rounded-[10px] text-[15px] ${v == null ? 'border border-dashed border-ink-4 text-ink-2' : 'bg-bg'} ${d === today ? 'outline-2 -outline-offset-2 outline-amber' : ''} ${picked === d ? 'ring-2 ring-ink-1' : ''}`}>
                  {v != null && <span className="absolute inset-x-0 bottom-0 bg-violet/30" style={{ height: `${v * 100}%` }} />}
                  <span className="relative">{num}</span>
                  {fresh.has(d) && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-violet" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className={`px-3 pb-2.5 pt-2 ${note}`}>The fuller the square, the less usual the day. Dashed = too little recorded. Dot = a first visit.</p>
      </div>

      {picked && <Detail day={picked} d={byDay.get(picked)} fresh={fresh.get(picked)} today={picked === today} />}

      <section aria-label="Places">
        <H2>Most visited</H2>
        {top.length ? <Rows list={top.map((p) => ({ k: p.k, name: p.name, side: `${plural(p.days, 'day')} · ${hours(p.minutes)}` }))} /> : <p className="text-[15px] text-ink-2">No named places this month.</p>}
      </section>
      <section aria-label="First visits">
        <H2>First visits</H2>
        {firsts.length > 0 && <Rows list={firsts.map((f) => ({ k: f.d + f.name, name: f.name, side: dayLabel(f.d) }))} />}
        {!firsts.length && settled <= today && days[days.length - 1] >= settled && <p className="text-[15px] text-ink-2">No named place for the first time.</p>}
        {days[0] < settled && <p className={`mt-2.5 ${note}`}>Counted from {shortDay(settled)}, once there are {SETTLE} days to compare with.</p>}
      </section>
      <p className={`mt-7 ${note}`} role="status">{plural(inRecord.length, 'day')} in the record this month, {read.length} with enough to compare. {STATUS[s.status]} Places without a name are not listed.</p>
    </Page>
  );
}
