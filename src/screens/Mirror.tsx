import { useMemo } from 'react';
import type { Autopilot } from '../lib/autopilot';
import { readBudget } from '../lib/budget';
import { firstVisits, type DaySummary } from '../lib/days';
import type { FlagItem } from '../lib/flags';
import { today, useHabits } from '../lib/habits';
import type { Novelty } from '../lib/novelty';
import { firstMonth, openingMonth } from '../lib/review';
import type { StaysState } from '../lib/useStays';
import { syncLabel, useSyncState } from '../lib/useSync';
import { recording, sayClaim, saySummary } from '../lib/words';
import type { Flag } from '../types';
import { Unusual } from '../components/Unusual';
import { Go, H2, List, Page, card, second } from '../components/kit';

/** What the record shows. Nothing here is sample data. */
export function Mirror({ flag, item, record, novelty, reading, stays, days, onFlag, onRight, onWrong, onRecord, onDays, onReview, onPatterns, onLocation, onAccount }: {
  flag: Flag | null; /** The record's item for `flag`. */ item: FlagItem | null; record: FlagItem[];
  novelty: Novelty | null; reading: Autopilot | null; stays: StaysState; days: DaySummary[];
  onFlag: () => void; onRight: () => void; onWrong: () => void; onRecord: () => void; onDays: () => void; onReview: () => void; onPatterns: () => void; onLocation: () => void; onAccount: () => void;
}) {
  const sync = useSyncState(), { data } = useHabits(), now = today();
  const month = new Date(`${openingMonth(firstMonth(data.habits, readBudget(), now), now)}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long' });
  const firsts = useMemo(() => { const all = firstVisits(days); return [...new Set((novelty?.days ?? []).flatMap((d) => all.get(d.day) ?? []))].reverse(); }, [days, novelty]);
  const open = record.filter((f) => !f.said).length;
  return (
    <Page title="Mirror" sub="What your record shows. You decide what it means.">
      <section aria-label="Most repeated" className={`${card} mt-4 overflow-hidden`}>
        <div className="p-[18px] pb-3.5">
          <p className="text-sm font-medium text-violet-ink">Most repeated</p>
          {flag ? <>
            <p className="mt-1 text-[19px] font-medium leading-[1.35] text-pretty">{sayClaim(flag.claim, flag.summary, reading?.pattern?.toHome)}</p>
            <p className="mt-1 text-[15px] leading-[1.45] text-ink-2">{saySummary(flag.summary)[0]}</p>
            {item && !item.said && <div className="mt-3.5 flex gap-2.5"><button type="button" onClick={onRight} className={`${second} flex-1`}>That is right</button><button type="button" onClick={onWrong} className={`${second} flex-1`}>Not right</button></div>}
          </> : <p className="mt-1 text-[17px] leading-[1.4] text-ink-2">{!reading ? (stays.loading ? 'Reading…' : 'No location yet.') : reading.enough ? 'Nothing repeats enough to show right now.' : `Too few days yet: ${reading.days} of 7.`}</p>}
        </div>
        {flag && <button type="button" onClick={onFlag} className="flex min-h-[52px] w-full items-center justify-between rounded-none border-t border-line-2 px-[18px] text-left text-base"><span>{item?.said ? `You said: ${item.said === 'right' ? 'that is right' : 'not right'}` : 'See the days'}</span><span aria-hidden="true" className="text-ink-2">›</span></button>}
      </section>

      <Unusual n={novelty} loading={stays.loading} firsts={firsts} onDays={onDays} />

      <H2>Look back</H2>
      <List>
        <Go onClick={onReview}>{month} review</Go>
        <Go onClick={onRecord} side={record.length || undefined} sub={open ? `${open} without your answer` : undefined}>What Astrocyte noticed</Go>
        <Go onClick={onPatterns} sub="One is measured so far">Five patterns</Go>
        <Go onClick={onLocation} side={stays.loading && !stays.stays.length ? 'Reading…' : recording(stays.stays, stays.at)}>Location</Go>
        <Go onClick={onAccount} sub={syncLabel(sync)}>Account</Go>
      </List>
    </Page>
  );
}
