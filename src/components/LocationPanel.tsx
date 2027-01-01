import { MIN_DAYS, claim, type Autopilot } from '../lib/autopilot';
import type { StaysState } from '../lib/useStays';

const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Reading({ a }: { a: Autopilot }) {
  if (!a.enough) return <p className="mt-2 text-[13px] leading-[1.45] text-ink-2">Too little data · {a.days} of {MIN_DAYS} days. F1 below is sample data until then.</p>;
  const lines: string[] = [];
  if (a.route && a.route.matched > 1) lines.push(`Route: ${claim(a.route)}${a.route.stopsDiffer ? '' : ` · ${a.route.stops.join(' → ')}`}`);
  if (a.samePlace) lines.push(`Place: ${claim(a.samePlace)} · ${a.samePlace.stops[0]} ${a.samePlace.window}`);
  if (!lines.length) lines.push('No route or place repeated at the same time.');
  if (a.newPlaces) lines.push(a.newPlaces.length ? `New in the last 7 days: ${a.newPlaces.join(', ')}` : 'No new places in the last 7 days.');
  return <div className="mt-2 flex flex-col gap-1.5 text-[13px] leading-[1.45] text-ink-2">{lines.map((l) => <p key={l}>{l}</p>)}</div>;
}

export function LocationPanel({ s, a }: { s: StaysState; a: Autopilot | null }) {
  const has = s.stays.length > 0 && s.at != null;
  return (
    <section aria-label="Location" className="mt-6 border-t border-line pt-3.5">
      <div className="label flex justify-between gap-3 text-ink-3">
        <span>Location · Akatsuki</span>
        {s.account === 'in' && has && <span className="normal-case">{s.failed ? 'Saved copy · ' : ''}read {when(s.at!)}</span>}
      </div>
      {s.account === 'in' && (has && a ? <Reading a={a} /> : <p className="mt-2 text-[13px] text-ink-2">{s.loading ? 'Reading…' : 'No location yet'}</p>)}
      {s.account === 'in' && (
        <div className="mt-2 flex gap-5 text-[13px] text-ink-2">
          <button type="button" disabled={s.loading} onClick={s.refresh} className="min-h-11 disabled:text-ink-3">{s.loading ? 'Reading…' : 'Read again'}</button>
          <button type="button" onClick={s.signOut} className="min-h-11">Sign out</button>
        </div>
      )}
    </section>
  );
}
