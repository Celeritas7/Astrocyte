import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Tab } from './types';
import { useBackLayer } from './lib/backStack';
import { load, save } from './lib/store';
import { analyse, toFlag, toTrajectory, tokyoDay } from './lib/autopilot';
import { novelty } from './lib/novelty';
import { useDays } from './lib/useDays';
import { useFlags } from './lib/useFlags';
import { tally, type FlagItem } from './lib/flags';
import type { LogKind } from './lib/log';
import { useStays } from './lib/useStays';
import { SyncProvider, useSync } from './lib/useSync';
import { AddSheet } from './components/AddSheet';
import { TabBar } from './components/TabBar';
import { ChallengeSheet } from './components/ChallengeSheet';
import { SignIn } from './screens/SignIn';
import { Today } from './screens/Today';
import { Habits } from './screens/Habits';
import { Explore } from './screens/Explore';
import { Interests } from './screens/Interests';
import { SavedPrompts } from './screens/SavedPrompts';
import { Budget } from './screens/Budget';
import { Log } from './screens/Log';
import { Mirror } from './screens/Mirror';
import { LookBack } from './screens/LookBack';
import { FlagDetail } from './screens/FlagDetail';
import { FlagRecord } from './screens/FlagRecord';
import { MonthReview } from './screens/MonthReview';
import { SelfModel } from './screens/SelfModel';

// Preview switch:  ?data=thin = the self-model on day 9
const thin = new URLSearchParams(window.location.search).get('data') === 'thin';

const TABS: Tab[] = ['today', 'habits', 'explore', 'mirror'];
/** Names saved by earlier versions. */
const MOVED: Record<string, Tab> = { self: 'mirror', budget: 'explore', log: 'today' };
const initialTab = (): Tab => {
  const saved = load<unknown>('astrocyte.tab', 'today');
  return TABS.find((t) => t === saved) ?? (typeof saved === 'string' ? MOVED[saved] : undefined) ?? 'today';
};
/** A page over the tab it was opened from. Back returns to the tab. */
type Sub = 'budget' | 'interests' | 'prompts' | 'log' | 'lookback' | 'review' | 'flag' | 'record' | 'self';

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [page, setPage] = useState<Sub | null>(null);
  /** Tapping Habits in the menu always opens its first page. */
  const [visit, setVisit] = useState(0);
  const [adding, setAdding] = useState<'menu' | 'tried' | null>(null);
  const [logKind, setLogKind] = useState<LogKind | null>(null);
  /** The flag being marked wrong. */
  const [wrongFor, setWrongFor] = useState<FlagItem | null>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, page]);

  const stays = useStays();
  const sync = useSync(stays.userId);
  const days = useDays(stays);
  const reading = useMemo(() => (stays.account === 'in' && stays.stays.length && stays.at != null ? analyse(stays.stays, stays.at) : null), [stays.account, stays.stays, stays.at]);
  // Real F1 needs enough days; the self-model shows its sample one until then.
  const f1 = reading?.enough && !thin ? reading : null;
  const flag = useMemo(() => (f1 ? toFlag(f1) : null), [f1]);
  const flagLog = useFlags(stays.userId, flag, stays.at != null ? tokyoDay(stays.at) : null);
  const f1Base = useMemo(() => (f1 && stays.at != null ? toTrajectory(stays.stays, stays.at) : null), [f1, stays.stays, stays.at]);
  const f1Line = useMemo(() => { const t = tally(flagLog.list); return f1Base && { ...f1Base, flags: { raised: t.flags, right: t.right, wrong: t.wrong } }; }, [f1Base, flagLog.list]);
  const today = tokyoDay(Date.now());
  const fresh = useMemo(() => (stays.at != null ? novelty(stays.stays, stays.at, Date.now()) : null), [stays.stays, stays.at, today]);

  const shown = (f: FlagItem) => (f.id === flagLog.current?.id ? flag ?? undefined : undefined);
  const right = (f: FlagItem | null) => { if (f) flagLog.say(f.id, { said: 'right' }, shown(f)); };
  const undo = (f: FlagItem | null) => { if (f) flagLog.say(f.id, null); };
  const close = () => setPage(null);
  const goTab = (t: Tab) => { setPage(null); setTab(t); setVisit((n) => n + 1); save('astrocyte.tab', t); };
  const openPage = page === 'flag' && !flag ? null : page;
  useBackLayer(openPage != null, close);
  useBackLayer(adding != null, () => setAdding(null));
  useBackLayer(wrongFor != null, () => setWrongFor(null));

  if (stays.account !== 'in') return <SignIn s={stays} />;

  const user = stays.userId;
  const pages: Record<Sub, () => ReactNode> = {
    budget: () => <Budget userId={user} onBack={close} />,
    interests: () => <Interests userId={user} onBack={close} onPasted={() => goTab('explore')} />,
    prompts: () => <SavedPrompts userId={user} onBack={close} />,
    log: () => <Log key={logKind} first={logKind} onBack={close} />,
    lookback: () => <LookBack s={days} onBack={close} />,
    review: () => <MonthReview userId={user} onBack={close} />,
    record: () => <FlagRecord list={flagLog.list} onBack={close} onRight={right} onWrong={setWrongFor} onUndo={undo} />,
    self: () => <SelfModel thin={thin} f1={f1Line} onBack={close} />,
    flag: () => flag && <FlagDetail flag={flag} item={flagLog.current} onBack={close} onChallenge={() => setWrongFor(flagLog.current)} onRight={() => right(flagLog.current)} onUndo={() => undo(flagLog.current)} />,
  };
  const tabs: Record<Tab, () => ReactNode> = {
    today: () => <Today userId={user} pattern={reading?.flagged ? reading.pattern : null} onHabits={() => goTab('habits')} onExplore={() => goTab('explore')} />,
    habits: () => <Habits key={visit} onReview={() => setPage('review')} />,
    explore: () => <Explore userId={user} onBudget={() => setPage('budget')} onTried={() => setAdding('tried')} onInterests={() => setPage('interests')} onPrompts={() => setPage('prompts')} />,
    mirror: () => <Mirror flag={flag} item={flagLog.current} record={flagLog.list} novelty={fresh} reading={reading} stays={stays} onFlag={() => setPage('flag')} onRight={() => right(flagLog.current)} onWrong={() => setWrongFor(flagLog.current)}
      onRecord={() => setPage('record')} onLookBack={() => setPage('lookback')} onReview={() => setPage('review')} onSelf={() => setPage('self')} />,
  };

  return (
    <SyncProvider value={sync}>
      <div className="flex min-h-dvh flex-col bg-bg font-sans text-ink-1">
        <main className="flex flex-1 flex-col pt-[max(env(safe-area-inset-top),24px)]">{openPage ? pages[openPage]() : tabs[tab]()}</main>
        <TabBar tab={tab} onTab={goTab} onAdd={() => setAdding('menu')} />
        {adding && <AddSheet key={adding} userId={user} start={adding === 'tried'} onClose={() => setAdding(null)} onLog={(k) => { setLogKind(k); setPage('log'); setAdding(null); }} />}
        {wrongFor && (
          <ChallengeSheet
            flag={{ id: wrongFor.pattern, dim: wrongFor.dim, live: true, claim: (shown(wrongFor) ?? wrongFor).claim, confidence: (shown(wrongFor) ?? wrongFor).confidence }}
            onClose={() => setWrongFor(null)}
            onSubmit={(c) => flagLog.say(wrongFor.id, { said: 'wrong', ground: c.ground ?? undefined, text: c.text || undefined }, shown(wrongFor))}
          />
        )}
      </div>
    </SyncProvider>
  );
}
