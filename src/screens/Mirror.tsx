import type { Autopilot } from '../lib/autopilot';
import type { FlagItem } from '../lib/flags';
import type { Novelty as NoveltyReading } from '../lib/novelty';
import type { StaysState } from '../lib/useStays';
import { syncLabel, useSyncState } from '../lib/useSync';
import type { Flag } from '../types';
import { LocationPanel } from '../components/LocationPanel';
import { Novelty } from '../components/Novelty';
import { Go, H2, List, Page, card, primary, second } from '../components/kit';

/** What the record shows. Nothing here is sample data, apart from the page behind "Self-model". */
export function Mirror({ flag, item, record, novelty, reading, stays, onFlag, onRight, onWrong, onRecord, onLookBack, onReview, onSelf }: {
  flag: Flag | null; /** The record's item for `flag`. */ item: FlagItem | null; record: FlagItem[];
  novelty: NoveltyReading | null; reading: Autopilot | null; stays: StaysState;
  onFlag: () => void; onRight: () => void; onWrong: () => void; onRecord: () => void; onLookBack: () => void; onReview: () => void; onSelf: () => void;
}) {
  const sync = useSyncState();
  return (
    <Page title="Mirror" sub="What your record shows. You decide what it means.">
      {flag && (
        <section aria-label="Most repeated" className={`${card} mt-4 p-[18px] pb-2`}>
          <p className="text-sm font-medium text-violet-ink">Most repeated</p>
          <p className="mt-1 text-[19px] font-medium leading-[1.35] text-pretty">{flag.claim}</p>
          {flag.summary && <p className="mt-1.5 text-[15px] leading-[1.45] text-ink-2">{flag.summary}</p>}
          {item && !item.said && <div className="mt-3.5 flex gap-2.5"><button type="button" onClick={onRight} className={`${primary} flex-1`}>That is right</button><button type="button" onClick={onWrong} className={`${second} flex-1`}>Not right</button></div>}
          <button type="button" onClick={onFlag} className="mt-1 flex min-h-11 w-full items-center justify-between text-left text-[15px] text-violet-ink"><span>{item?.said ? `You said ${item.said}. See the days` : 'See the days'}</span><span aria-hidden="true">›</span></button>
        </section>
      )}
      <Novelty n={novelty} loading={stays.loading} onLookBack={onLookBack} />
      <H2>Look back</H2>
      <List>
        <Go onClick={onReview}>Month review</Go>
        <Go onClick={onRecord} side={record.length || undefined}>What Astrocyte noticed</Go>
        <Go onClick={onSelf} sub="Mostly sample data for now">Self-model</Go>
      </List>
      <LocationPanel s={stays} a={reading} />
      <p className="mt-1 text-sm text-ink-2">{syncLabel(sync)}</p>
    </Page>
  );
}
