import { useMemo, useState } from 'react';
import { Screen } from '../components/ui';
import { addDays, dayLabel, tokyoDay } from '../lib/autopilot';
import { SETTLE, addMonths, firstVisits, monthDays, monthOf, span, topPlaces, type DaySummary } from '../lib/days';
import { duration } from '../lib/novelty';
import type { Change } from '../lib/daysSync';
import type { DaysState } from '../lib/useDays';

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

function Detail({ day, d, fresh, today }: { day: string; d?: DaySummary; fresh?: string[]; today: boolean }) {
  return (
    <section aria-label={`Day ${dayLabel(day)}`} className="mt-5 rounded-card border border-line-2 bg-panel p-4">
      <div className="label flex justify-between gap-3"><span className="text-ink-2">{dayLabel(day)}</span><span className="text-violet-ink">{d?.novelty != null ? `Novelty ${d.novelty.toFixed(2)}` : 'No reading'}</span></div>
      {d?.novelty == null && (
        <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">
          {!d?.recorded ? 'Nothing recorded since 06:00.' : d.recorded < 540 ? `${duration(d.recorded)} recorded since 06:00${today ? ' so far' : ''}.` : 'Too few days before it to compare with.'}
        </p>
      )}
      {!!d?.places.length && (
        <ul className="mt-3 flex flex-col gap-1.5 text-[13px] leading-[1.45]">
          {d.places.map((p) => (
            <li key={p.k} className="flex justify-between gap-4"><span className="min-w-0 break-words">{p.n}{fresh?.includes(p.n) && <span className="text-violet-ink"> · first visit</span>}</span><span className="flex-none font-mono text-xs text-ink-2">{hours(p.m)}</span></li>
          ))}
        </ul>
      )}
      {d?.claim && <p className="mt-3 text-[13px] leading-[1.45] text-ink-2">F1 up to that day: {d.claim}</p>}
    </section>
  );
}

const reading = (v: number | null) => (v == null ? 'none' : v.toFixed(2));
/** Only the numbers that moved. */
function moved({ before: a, after: b }: Change): string {
  const out: string[] = [];
  if (a.recorded !== b.recorded) out.push(`recorded ${duration(a.recorded)} → ${duration(b.recorded)}`);
  if (a.novelty !== b.novelty) out.push(`novelty ${reading(a.novelty)} → ${reading(b.novelty)}`);
  if (a.f1 !== b.f1) out.push(`F1 strength ${reading(a.f1)} → ${reading(b.f1)}`);
  else if (a.claim !== b.claim) out.push('F1 wording');
  if (!out.length) out.push('time per place');
  return out.join(' · ');
}

function Changes({ list, onDone }: { list: Change[]; onDone: () => void }) {
  return (
    <section aria-label="Days worked out again" className="mt-5 rounded-card border border-line-2 bg-panel p-4 pb-1.5">
      <div className="label text-ink-2">{plural(list.length, 'day')} changed</div>
      <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-2">All saved days were worked out again. When the phone went silent and came back at the same place, that is no longer counted as a new arrival.</p>
      <ul className="mt-3 flex flex-col gap-2 text-[13px] leading-[1.45]">
        {list.map((c) => <li key={c.day}><span>{dayLabel(c.day)} {shortDay(c.day).split(' ')[1]}</span><span className="block font-mono text-[11px] leading-[1.5] text-ink-3">{moved(c)}</span></li>)}
      </ul>
      <button type="button" onClick={onDone} className="mt-1 min-h-11 text-[13px] text-ink-2">Hide this list</button>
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
  const step = 'size-11 border border-line-2 font-mono text-base text-ink-2 disabled:border-line disabled:text-ink-4';

  return (
    <Screen>
      <button type="button" onClick={onBack} className="-ml-1 -mt-2 min-h-11 min-w-11 self-start px-1 text-left text-base text-ink-2">‹ Back</button>
      <div className="mt-2 flex items-center justify-between gap-3">
        <h1 className="text-[22px] font-medium leading-tight">{monthName(month)}</h1>
        <div className="flex gap-2">
          <button type="button" aria-label="Month before" disabled={month <= monthOf(start)} onClick={() => go(-1)} className={step}>‹</button>
          <button type="button" aria-label="Month after" disabled={month >= monthOf(today)} onClick={() => go(1)} className={step}>›</button>
        </div>
      </div>
      <p className="mt-1.5 font-mono text-[11px] leading-[1.5] text-ink-3">{read.length} of {plural(inRecord.length, 'day')} with a reading · record starts {shortDay(start)}</p>

      {s.changed.length > 0 && <Changes list={s.changed} onDone={s.dismiss} />}

      <div className="label mt-5 grid grid-cols-7 gap-0.5 text-center text-[10px] text-ink-3" aria-hidden="true">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="mt-1.5 grid grid-cols-7 gap-0.5">
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {days.map((d) => {
          const v = byDay.get(d)?.novelty ?? null, num = Number(d.slice(8));
          if (d < start || d > today) return <span key={d} className="h-12 pl-1.5 pt-1 font-mono text-[10px] text-ink-4">{num}</span>;
          return (
            <button key={d} type="button" aria-pressed={picked === d} onClick={() => setPicked(picked === d ? null : d)}
              aria-label={`${dayLabel(d)}, ${v == null ? 'no reading' : `novelty ${v.toFixed(2)}`}${fresh.has(d) ? ', first visit' : ''}`}
              className={`relative h-12 border text-left ${v == null ? 'border-dashed' : ''} ${picked === d ? 'border-violet' : 'border-line-2'}`}>
              {v != null && <span className="absolute inset-x-0 bottom-0 bg-violet/45" style={{ height: `${v * 100}%`, minHeight: 2 }} />}
              <span className="absolute left-1.5 top-1 font-mono text-[10px] leading-none text-ink-1">{num}</span>
              {fresh.has(d) && <span className="absolute right-1.5 top-1 size-[5px] rounded-full bg-ink-1" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 font-mono text-[10px] leading-[1.5] text-ink-3">height = novelty · dashed = no reading · dot = first visit</p>

      {picked && <Detail day={picked} d={byDay.get(picked)} fresh={fresh.get(picked)} today={picked === today} />}

      <section aria-label="Places" className="mt-7 border-t border-line pt-3.5">
        <div className="label text-ink-3">Most visited</div>
        {top.length ? (
          <ul className="mt-2.5 flex flex-col gap-2 text-[13px] leading-[1.45]">
            {top.map((p) => <li key={p.k} className="flex justify-between gap-4"><span className="min-w-0 break-words">{p.name}</span><span className="flex-none font-mono text-xs text-ink-2">{plural(p.days, 'day')} · {hours(p.minutes)}</span></li>)}
          </ul>
        ) : <p className="mt-2.5 text-[13px] text-ink-2">No named places this month.</p>}
      </section>
      <section aria-label="First visits" className="mt-7 border-t border-line pt-3.5">
        <div className="label text-ink-3">First visits</div>
        {firsts.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-2 text-[13px] leading-[1.45]">
            {firsts.map((f) => <li key={f.d + f.name} className="flex justify-between gap-4"><span className="min-w-0 break-words">{f.name}</span><span className="flex-none font-mono text-xs text-ink-2">{dayLabel(f.d)}</span></li>)}
          </ul>
        )}
        {!firsts.length && days[days.length - 1] >= settled && <p className="mt-2.5 text-[13px] text-ink-2">No named place for the first time.</p>}
        {days[0] < settled && <p className="mt-2.5 text-[13px] leading-[1.45] text-ink-3">Counted from {shortDay(settled)}, once there are {SETTLE} days to compare with.</p>}
      </section>
      <p className="mt-7 pb-6 text-[13px] leading-[1.45] text-ink-3" role="status">{STATUS[s.status]} Unnamed stops are not listed.</p>
    </Screen>
  );
}
