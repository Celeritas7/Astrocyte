import { MIN_DAYS, claim, type Autopilot } from '../lib/autopilot';
import type { StaysState } from '../lib/useStays';
import { syncText, useSyncState } from '../lib/useSync';
import { recording, sayClaim } from '../lib/words';
import { H2, Page, card, note, second } from '../components/kit';

const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What the app reads from the phone's location, and what it makes of it. */
export function Location({ s, a, onBack }: { s: StaysState; a: Autopilot | null; onBack: () => void }) {
  const has = s.stays.length > 0 && s.at != null;
  const line = (title: string, text: string, sub?: string) => <div className="px-4 py-3.5"><p className="text-sm text-ink-2">{title}</p><p className="mt-0.5 text-base leading-[1.45] [overflow-wrap:anywhere]">{text}</p>{sub && <p className={note}>{sub}</p>}</div>;
  return (
    <Page title="Location" back="Mirror" onBack={onBack} sub={has ? `${recording(s.stays, s.at)}. ${s.failed ? 'Showing the copy from' : 'Read'} ${when(s.at!)}.` : s.loading ? 'Reading…' : 'No location yet.'}>
      {has && a && !a.enough && <p className="mt-4 text-[15px] leading-[1.45]">Too few days to see what repeats: {a.days} of {MIN_DAYS}.</p>}
      {has && a?.enough && (
        <div className={`${card} mt-4 divide-y divide-line-2`}>
          {line('Way you take most', a.route && a.route.matched > 1 ? sayClaim(claim(a.route), ` · ${a.route.stops.join(' → ')}`, a.route.toHome) : 'None came back at the same time.', a.route && a.route.matched > 1 ? `${a.route.stops.join(' → ')} · ${a.route.window}` : undefined)}
          {line('Place at the same time', a.samePlace ? `${a.samePlace.stops[0]}, ${a.samePlace.matched} of ${a.samePlace.sampled} days` : 'None on more than half of the days.', a.samePlace ? `Arrived ${a.samePlace.window}` : undefined)}
          {a.newPlaces && line('New in the last 7 days', a.newPlaces.length ? a.newPlaces.join(', ') : 'No new places.')}
        </div>
      )}
      <button type="button" disabled={s.loading} onClick={s.refresh} className={`${second} mt-4`}>{s.loading ? 'Reading…' : 'Read again'}</button>
      <p className={`mt-4 ${note}`}>Akatsuki records where the phone is. Astrocyte only gets place names and times, never coordinates.</p>
    </Page>
  );
}

export function Account({ s, onBack }: { s: StaysState; onBack: () => void }) {
  const sync = useSyncState();
  return (
    <Page title="Account" back="Mirror" onBack={onBack}>
      <H2>Sync</H2>
      <p className={note}>{syncText(sync)}</p>
      {sync.status !== 'off' && <button type="button" disabled={sync.status === 'syncing'} onClick={sync.now} className={`${second} mt-3`}>Sync now</button>}
      <H2>Sign out</H2>
      <p className={note}>Your habits and notes stay on this device. Your other apps stay signed in.</p>
      <button type="button" onClick={s.signOut} className={`${second} mt-3`}>Sign out</button>
    </Page>
  );
}
