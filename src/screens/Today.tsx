import { useState } from 'react';
import { flags, todays, DIM_NAMES } from '../data/mock';
import type { Challenge, Flag, Scenario } from '../types';
import type { Autopilot } from '../lib/autopilot';
import { useHabits } from '../lib/habits';
import { tally, type FlagItem } from '../lib/flags';
import type { StaysState } from '../lib/useStays';
import { LocationPanel } from '../components/LocationPanel';
import type { Novelty as NoveltyReading } from '../lib/novelty';
import { Novelty, SampleNovelty } from '../components/Novelty';
import { AroundSoon } from '../components/AroundSoon';
import { BreakPattern } from '../components/BreakPattern';
import { QuickLog } from '../components/QuickLog';
import { Bar, FiringDot, OwnTag, RecordStrip, SampleTag, Screen, ScreenHeader } from '../components/ui';
import { Connectome, DendriteField, SpikeRaster } from '../components/Neural';
import { THRESHOLD } from '../lib/chart';

export function Today({ scenario, preview, novelty, f1, f1Flag, stays, reading, challenges, flagItem, record, onOpenFlag, onChallenge, onRight, onOpenRecord, onLookBack, onReview, onPrompts, onAround }: {
  scenario: Scenario;
  /** A ?day or ?data preview: everything below the location panel is sample data. */
  preview: boolean;
  novelty: NoveltyReading | null;
  /** Real F1 with enough data, else null and the sample F1 shows. */
  f1: Autopilot | null;
  f1Flag: Flag | null;
  stays: StaysState;
  reading: Autopilot | null;
  challenges: Record<number, Challenge>;
  /** The record's item for f1Flag, and the whole record. */
  flagItem: FlagItem | null;
  record: FlagItem[];
  onOpenFlag: (id: number) => void;
  onChallenge: (id: number) => void;
  onRight: () => void;
  onOpenRecord: () => void;
  onLookBack: () => void;
  onReview: () => void;
  onPrompts: () => void;
  onAround: () => void;
}) {
  const d = todays[scenario];
  const flag = f1 ? f1Flag : d.flagId != null ? flags[d.flagId] : null;
  const strengths = f1 ? [f1.strength, ...d.strengths.slice(1)] : d.strengths;
  const habits = useHabits();
  const firing = flag ? Number(flag.dim.slice(1)) - 1 : null;
  const [answer, setAnswer] = useState<string | null>(null);
  const challenged = flag ? !!challenges[flag.id] : false;

  const statement = flag && (
    <div className="relative mt-[18px] overflow-hidden border border-line-2 bg-panel p-4 pb-3.5">
      <span className="signal edge-sweep" />
      <div className="label flex justify-between">
        <span className="flex items-center gap-2 text-violet-ink"><FiringDot />{flag.dim} {flag.dimName}</span>
        <span className="text-ink-2">Confidence {flag.confidence.toFixed(2)}</span>
      </div>
      <div className="mt-2.5"><Bar value={flag.confidence} /></div>
      {flag.live && <div className="mt-3.5"><OwnTag /></div>}
      <p className="mt-3.5 text-[17px] font-medium leading-[1.35] text-pretty">{flag.claim}</p>
      <p className="mt-2 text-[13px] leading-[1.45] text-ink-2">{flag.summary}</p>
      <div className="mt-4 flex gap-2.5">
        <button type="button" onClick={() => onOpenFlag(flag.id)} className="h-11 flex-1 border border-line-2 text-[13px] font-medium">Open flag</button>
        {flag.live ? (flagItem?.said
          ? <span className={`flex h-11 flex-1 items-center justify-center text-[13px] font-medium ${flagItem.said === 'right' ? 'text-violet-ink' : 'text-amber'}`}>You said {flagItem.said}</span>
          : flagItem && <>
            <button type="button" onClick={onRight} className="h-11 flex-1 border border-violet text-[13px] font-medium text-violet-ink">Right</button>
            <button type="button" onClick={() => onChallenge(flag.id)} className="h-11 flex-1 border border-amber text-[13px] font-medium text-amber">Wrong</button>
          </>) : <button type="button" disabled={challenged} onClick={() => onChallenge(flag.id)}
          className={`h-11 flex-1 border text-[13px] font-medium ${challenged ? 'border-amber text-amber' : 'border-violet text-violet-ink'}`}>
          {challenged ? 'Challenged · pending' : 'Challenge this'}
        </button>}
      </div>
    </div>
  );

  return (
    <Screen>
      <ScreenHeader title={new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')} />

      {/* Yours */}
      <div className="pt-5"><QuickLog store={habits} /></div>
      {!preview && <BreakPattern pattern={reading?.flagged ? reading.pattern : null} userId={stays.userId} />}
      {!preview && <AroundSoon userId={stays.userId} onOpen={onAround} />}
      {flag?.live && statement}
      {!preview && <RecordStrip r={tally(record)} onOpen={onOpenRecord} />}
      <LocationPanel s={stays} a={reading} />
      {!preview && <Novelty n={novelty} loading={stays.loading} onLookBack={onLookBack} />}
      {!preview && (
        <button type="button" onClick={onReview} className="mt-6 flex min-h-12 w-full items-center justify-between gap-3 border border-line-2 px-3.5 text-left text-[13px] font-medium">
          <span>Month review <span className="font-normal text-ink-3">· habits, new things, notes</span></span><span aria-hidden="true" className="text-ink-3">›</span>
        </button>
      )}
      {!preview && (
        <button type="button" onClick={onAround} className="-mt-px flex min-h-12 w-full items-center justify-between gap-3 border border-line-2 px-3.5 text-left text-[13px] font-medium">
          <span>Around you <span className="font-normal text-ink-3">· events, courses, deadlines</span></span><span aria-hidden="true" className="text-ink-3">›</span>
        </button>
      )}
      {!preview && (
        <button type="button" onClick={onPrompts} className="-mt-px flex min-h-12 w-full items-center justify-between gap-3 border border-line-2 px-3.5 text-left text-[13px] font-medium">
          <span>Prompts <span className="font-normal text-ink-3">· find things around you</span></span><span aria-hidden="true" className="text-ink-3">›</span>
        </button>
      )}

      {/* Everything below comes from data/mock.ts, apart from F1's row in the raster once it is real. */}
      <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-3.5">
        <SampleTag /><span className="label text-ink-3">{f1 ? 'Below, only F1 is yours' : 'Nothing below is yours yet'}</span>
      </div>
      {preview && <RecordStrip r={d.record} />}

      {scenario !== 'quiet' && (
        <div className="pt-6">
          <div className="label mb-[7px] flex justify-between text-[10px] text-ink-3">
            <span>Activity · F1–F5</span><span>{flag ? 'Density = pattern strength' : 'No node above 0.60'}</span>
          </div>
          <SpikeRaster strengths={strengths} firing={firing} />
        </div>
      )}

      {preview && <SampleNovelty d={d} showHistory={scenario === 'flag'} />}

      {flag && !flag.live && statement}

      {/* Question */}
      {d.question && (
        <div className="pt-[30px]">
          <div className="label flex justify-between">
            <span className="flex items-center gap-2 text-violet-ink"><span className="size-[7px] rounded-full border border-ink-3" />{d.question.dim} · A question, not a flag</span>
            <span className="text-ink-3">No confidence</span>
          </div>
          <p className="mt-3.5 text-xl font-medium leading-[1.3] text-pretty">{d.question.text}</p>
          <div className="mt-[22px] flex flex-col gap-2">
            {d.question.options.map((o) => (
              <button key={o.id} type="button" aria-pressed={answer === o.id} onClick={() => setAnswer(o.id)}
                className={`flex h-12 items-center border px-4 text-left text-sm font-medium ${answer === o.id ? 'border-violet bg-violet/15 text-ink-1' : `border-line-2 ${o.muted ? 'text-ink-2' : 'text-ink-1'}`}`}>
                {o.label}
              </button>
            ))}
          </div>
          <p className="mt-[18px] text-[13px] leading-[1.5] text-ink-3 text-pretty">
            {answer ? d.question.options.find((o) => o.id === answer)!.result : d.question.why}
          </p>
        </div>
      )}

      {/* Quiet */}
      {scenario === 'quiet' && (
        <div className="pt-10">
          <div className="label flex justify-between text-ink-3"><span>Flags</span><span>0 of 5 above {THRESHOLD.toFixed(2)}</span></div>
          <div className="mt-[18px] flex flex-col gap-3.5 text-[13px]">
            {d.strengths.map((s, i) => (
              <div key={i} className="grid grid-cols-[118px_1fr_36px] items-center gap-3">
                <span className="text-ink-2">F{i + 1} {DIM_NAMES[i]}</span>
                <Bar value={s} muted />
                <span className="text-right font-mono text-xs text-ink-2">{s.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="mt-[26px]">
            <div className="label flex justify-between text-ink-3"><span>Network</span><span>At rest · no node firing</span></div>
            <div className="mt-3"><Connectome values={d.strengths} firing={null} mode="rest" /></div>
          </div>
          <p className="mt-6 text-[13px] leading-[1.5] text-ink-3 text-pretty">{d.quietNote}</p>
        </div>
      )}

      <DendriteField live={scenario !== 'quiet'} className="-mx-5 min-h-6" />
    </Screen>
  );
}
