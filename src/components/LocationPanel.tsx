import { useState, type FormEvent } from 'react';
import { MIN_DAYS, claim, ideas, weekOf, type Autopilot } from '../lib/autopilot';
import { load, save } from '../lib/store';
import type { StaysState } from '../lib/useStays';

const BTN = 'min-h-11 border border-line-2 px-3.5 text-[13px] font-medium';
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function SignIn({ s }: { s: StaysState }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const send = (e: FormEvent) => { e.preventDefault(); if (email.trim()) s.magicLink(email.trim()); };
  return (
    <>
      <div className="mt-2 flex items-center justify-between gap-4">
        <p className="text-[13px] leading-[1.45] text-ink-2">Not signed in. Sign in to read your own stays from Akatsuki.</p>
        {!open && <button type="button" onClick={() => setOpen(true)} className={`${BTN} flex-none`}>Sign in</button>}
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-2.5">
          <button type="button" onClick={s.google} className={`${BTN} w-full`}>Continue with Google</button>
          <form onSubmit={send} className="flex gap-2.5">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email for a sign-in link" autoComplete="email"
              className="h-11 min-w-0 flex-1 border border-line-2 bg-transparent px-3 text-base text-ink-1 placeholder:text-ink-3 focus:border-violet focus:outline-none" />
            <button type="submit" className={BTN}>Email a link</button>
          </form>
          <p className="font-mono text-[11px] leading-[1.4] text-ink-3">Same account as your other apps.</p>
        </div>
      )}
    </>
  );
}

/** One idea at a time, off until switched on. Dismissing it is quiet until next week. */
function Suggest({ a, now }: { a: Autopilot; now: number }) {
  const [st, setSt] = useState(() => ({ on: false, turn: 0, quiet: '', ...load<{ on?: boolean; turn?: number; quiet?: string }>('astrocyte.suggest', {}) }));
  const set = (patch: Partial<typeof st>) => { const next = { ...st, ...patch }; setSt(next); save('astrocyte.suggest', next); };
  const list = a.flagged && a.pattern ? ideas(a.pattern) : [];
  const week = weekOf(now);
  return (
    <div className="mt-1">
      <button type="button" role="switch" aria-checked={st.on} onClick={() => set({ on: !st.on })}
        className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-[13px] text-ink-2">
        Suggest a change
        <span className={`label border px-2 py-1.5 text-[10px] ${st.on ? 'border-violet text-violet-ink' : 'border-line-2 text-ink-3'}`}>{st.on ? 'On' : 'Off'}</span>
      </button>
      {st.on && (list.length > 0 && st.quiet !== week ? (
        <div className="flex items-center justify-between gap-4 border border-line-2 py-1 pl-3.5">
          <p className="text-[13px] leading-[1.45]">{list[st.turn % list.length]}</p>
          <button type="button" onClick={() => set({ quiet: week, turn: st.turn + 1 })} className="min-h-11 flex-none px-3.5 text-[13px] text-ink-2">Dismiss</button>
        </div>
      ) : <p className="font-mono text-[11px] leading-[1.4] text-ink-3">{list.length ? 'Nothing more this week.' : 'Nothing to suggest right now.'}</p>)}
    </div>
  );
}

function Reading({ a }: { a: Autopilot }) {
  if (!a.enough) return <p className="mt-2 text-[13px] leading-[1.45] text-ink-2">Too little data · {a.days} of {MIN_DAYS} days. F1 above is sample data until then.</p>;
  const lines: string[] = [];
  if (a.route && a.route.matched > 1) lines.push(`Route: ${claim(a.route)} · ${a.route.stops.join(' → ')}`);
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
      {s.account === 'out' && <SignIn s={s} />}
      {s.account === 'in' && (has && a ? <Reading a={a} /> : <p className="mt-2 text-[13px] text-ink-2">{s.loading ? 'Reading…' : 'No location yet'}</p>)}
      {s.account === 'in' && has && a?.enough && <Suggest a={a} now={s.at!} />}
      {s.message && <p role="status" className="mt-2 text-[13px] leading-[1.45] text-ink-2">{s.message}</p>}
      {s.account === 'in' && (
        <div className="mt-2 flex gap-5 text-[13px] text-ink-2">
          <button type="button" disabled={s.loading} onClick={s.refresh} className="min-h-11 disabled:text-ink-3">{s.loading ? 'Reading…' : 'Read again'}</button>
          <button type="button" onClick={s.signOut} className="min-h-11">Sign out</button>
        </div>
      )}
    </section>
  );
}
