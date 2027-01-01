import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Challenge, Scenario, Tab } from './types';
import { flags } from './data/mock';
import { useBackLayer } from './lib/backStack';
import { load, save } from './lib/store';
import { analyse, toFlag, toTrajectory, tokyoDay } from './lib/autopilot';
import { novelty } from './lib/novelty';
import { useDays } from './lib/useDays';
import { useFlags } from './lib/useFlags';
import { tally, type FlagItem } from './lib/flags';
import { useStays } from './lib/useStays';
import { SyncProvider, useSync } from './lib/useSync';
import { TabBar } from './components/TabBar';
import { ChallengeSheet } from './components/ChallengeSheet';
import { SignIn } from './screens/SignIn';
import { Today } from './screens/Today';
import { LookBack } from './screens/LookBack';
import { FlagDetail } from './screens/FlagDetail';
import { FlagRecord } from './screens/FlagRecord';
import { MonthReview } from './screens/MonthReview';
import { Prompts } from './screens/Prompts';
import { SelfModel } from './screens/SelfModel';
import { Habits } from './screens/Habits';
import { Log } from './screens/Log';
import { AroundYou } from './screens/AroundYou';
import { Budget } from './screens/Budget';

// Phase 1 preview switches:  ?day=flag|question|quiet   ?data=thin   ?flag=27
const q = new URLSearchParams(window.location.search);
const scenario: Scenario = (['flag', 'question', 'quiet'] as const).find((s) => s === q.get('day')) ?? 'flag';
const thin = q.get('data') === 'thin';
const initialFlag = q.get('flag') && flags[Number(q.get('flag'))] ? Number(q.get('flag')) : null;

const TABS: Tab[] = ['today', 'self', 'habits', 'log', 'budget'];
const dayParam = scenario === q.get('day');
/** Last tab used, unless the URL asks for a flag or a Today scenario. */
const initialTab = (): Tab => {
  if (initialFlag != null || dayParam) return 'today';
  const saved = load<unknown>('astrocyte.tab', 'today');
  return TABS.find((t) => t === saved) ?? 'today';
};

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [flagId, setFlagId] = useState<number | null>(initialFlag);
  const [sheetFor, setSheetFor] = useState<number | null>(null);
  const [challenges, setChallenges] = useState<Record<number, Challenge>>(() => load('astrocyte.challenges', {}));
  useEffect(() => save('astrocyte.challenges', challenges), [challenges]);
  const [looking, setLooking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [prompting, setPrompting] = useState(false);
  const [around, setAround] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  /** The flag being marked wrong, from the user's own record. */
  const [wrongFor, setWrongFor] = useState<FlagItem | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, flagId, looking, reviewing, prompting, around, recordOpen]);

  const stays = useStays();
  const sync = useSync(stays.userId);
  const days = useDays(stays);
  // Real F1 stands in for the sample one only with enough days. The ?day / ?data previews stay pure sample.
  const reading = useMemo(() => (stays.account === 'in' && stays.stays.length && stays.at != null ? analyse(stays.stays, stays.at) : null), [stays.account, stays.stays, stays.at]);
  const f1 = reading?.enough && !dayParam && !thin ? reading : null;
  const f1Flag = useMemo(() => (f1 ? toFlag(f1) : null), [f1]);
  const flagLog = useFlags(stays.userId, f1Flag, stays.at != null ? tokyoDay(stays.at) : null);
  const f1Base = useMemo(() => (f1 && stays.at != null ? toTrajectory(stays.stays, stays.at) : null), [f1, stays.stays, stays.at]);
  const f1Line = useMemo(() => { const t = tally(flagLog.list); return f1Base && { ...f1Base, flags: { raised: t.flags, right: t.right, wrong: t.wrong } }; }, [f1Base, flagLog.list]);
  const today = tokyoDay(Date.now());
  const fresh = useMemo(() => (stays.at != null ? novelty(stays.stays, stays.at, Date.now()) : null), [stays.stays, stays.at, today]);
  const flagOf = (id: number | null) => (id == null ? null : id === f1Flag?.id ? f1Flag : flags[id] ?? null);

  const flag = flagOf(flagId);
  const sheetFlag = flagOf(sheetFor);
  const shown = (f: FlagItem) => (f.id === flagLog.current?.id ? f1Flag ?? undefined : undefined);
  const right = (f: FlagItem | null) => { if (f) flagLog.say(f.id, { said: 'right' }, shown(f)); };
  const undo = (f: FlagItem | null) => { if (f) flagLog.say(f.id, null); };
  /** A flag from the user's own data goes to the record; a sample one keeps the challenge demo. */
  const challenge = (id: number) => (id === f1Flag?.id ? setWrongFor(flagLog.current) : setSheetFor(id));
  const goTab = (t: Tab) => { setFlagId(null); setLooking(false); setReviewing(false); setPrompting(false); setAround(false); setRecordOpen(false); setTab(t); save('astrocyte.tab', t); };
  useBackLayer(looking, () => setLooking(false));
  useBackLayer(reviewing, () => setReviewing(false));
  useBackLayer(around, () => setAround(false));
  useBackLayer(prompting, () => setPrompting(false));
  useBackLayer(recordOpen, () => setRecordOpen(false));
  useBackLayer(flag != null, () => setFlagId(null));
  useBackLayer(sheetFlag != null, () => setSheetFor(null));
  useBackLayer(wrongFor != null, () => setWrongFor(null));

  if (stays.account !== 'in') return <SignIn s={stays} />;

  let screen: ReactNode;
  if (flag) {
    screen = <FlagDetail flag={flag} item={flag.live ? flagLog.current : null} challenge={challenges[flag.id]} onBack={() => setFlagId(null)} onChallenge={() => challenge(flag.id)} onRight={() => right(flagLog.current)} onUndo={() => undo(flagLog.current)} />;
  } else if (recordOpen) {
    screen = <FlagRecord list={flagLog.list} onBack={() => setRecordOpen(false)} onRight={right} onWrong={setWrongFor} onUndo={undo} />;
  } else if (looking) {
    screen = <LookBack s={days} onBack={() => setLooking(false)} />;
  } else if (reviewing) {
    screen = <MonthReview userId={stays.userId} onBack={() => setReviewing(false)} />;
  } else if (prompting) {
    screen = <Prompts userId={stays.userId} onBack={() => setPrompting(false)} />;
  } else if (around) {
    screen = <AroundYou userId={stays.userId} onBack={() => setAround(false)} onPrompts={() => setPrompting(true)} />;
  } else if (tab === 'today') {
    screen = <Today scenario={scenario} preview={dayParam || thin} novelty={fresh} f1={f1} f1Flag={f1Flag} stays={stays} reading={reading} challenges={challenges} flagItem={flagLog.current} record={flagLog.list} onOpenFlag={setFlagId} onChallenge={challenge} onRight={() => right(flagLog.current)} onOpenRecord={() => setRecordOpen(true)} onLookBack={() => setLooking(true)} onReview={() => setReviewing(true)} onPrompts={() => setPrompting(true)} onAround={() => setAround(true)} />;
  } else if (tab === 'self') {
    screen = <SelfModel thin={thin} f1={f1Line} />;
  } else if (tab === 'habits') {
    screen = <Habits onReview={() => setReviewing(true)} />;
  } else if (tab === 'log') {
    screen = <Log />;
  } else {
    screen = <Budget userId={stays.userId} />;
  }

  return (
    <SyncProvider value={sync}>
    <div className="flex min-h-dvh flex-col bg-bg font-sans text-ink-1">
      <main className="flex flex-1 flex-col pt-[max(env(safe-area-inset-top),24px)]">{screen}</main>
      {!flag && <TabBar tab={tab} onTab={goTab} />}
      {wrongFor && (
        <ChallengeSheet
          flag={{ id: wrongFor.pattern, dim: wrongFor.dim, live: true, claim: (shown(wrongFor) ?? wrongFor).claim, confidence: (shown(wrongFor) ?? wrongFor).confidence }}
          onClose={() => setWrongFor(null)}
          onSubmit={(c) => flagLog.say(wrongFor.id, { said: 'wrong', ground: c.ground ?? undefined, text: c.text || undefined }, shown(wrongFor))}
        />
      )}
      {sheetFor != null && sheetFlag && (
        <ChallengeSheet
          flag={sheetFlag}
          onClose={() => setSheetFor(null)}
          onSubmit={(c) => setChallenges((p) => ({ ...p, [sheetFor]: c }))}
        />
      )}
    </div>
    </SyncProvider>
  );
}
