import { useState, type FormEvent } from 'react';
import type { StaysState } from '../lib/useStays';
import { Screen, Wordmark } from '../components/ui';
import { DendriteField } from '../components/Neural';

/** Shown instead of the app until there is a session. */
export function SignIn({ s }: { s: StaysState }) {
  const [email, setEmail] = useState('');
  const send = (e: FormEvent) => { e.preventDefault(); if (email.trim()) s.magicLink(email.trim()); };
  return (
    <div className="flex min-h-dvh flex-col bg-bg font-sans text-ink-1">
      <main className="flex flex-1 flex-col pt-[max(env(safe-area-inset-top),24px)]">
        <Screen>
          <Wordmark />
          <h1 className="mt-[14vh] text-[28px] font-medium leading-tight">Sign in</h1>
          <p className="mt-2.5 text-[15px] leading-[1.5] text-ink-2 text-pretty">Use the same account as your other apps.</p>

          {s.account === 'checking' ? <p role="status" className="mt-8 text-[15px] text-ink-2">Finishing sign-in…</p> : (
            <>
              <button type="button" onClick={s.google} className="mt-8 h-14 w-full bg-violet text-[15px] font-semibold text-bg">Continue with Google</button>
              <div className="label my-6 flex items-center gap-3 text-ink-3"><span className="h-px flex-1 bg-line-2" />or<span className="h-px flex-1 bg-line-2" /></div>
              <form onSubmit={send}>
                <label className="label block text-ink-3" htmlFor="sign-in-email">Email</label>
                <input id="sign-in-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className="mt-2.5 h-12 w-full border border-line-2 bg-transparent px-3.5 text-base text-ink-1 focus:border-violet focus:outline-none" />
                <button type="submit" className="mt-2.5 h-12 w-full border border-line-2 text-sm font-medium">Email me a sign-in link</button>
              </form>
              <p role="status" className="mt-4 min-h-[22px] text-sm leading-[1.5]">{s.message}</p>
            </>
          )}

          <p className="mt-6 text-[13px] leading-[1.5] text-ink-3 text-pretty">Habits and logs already saved on this device are still here after you sign in, and sync with your account.</p>
          <DendriteField live={false} className="-mx-5 min-h-6" />
        </Screen>
      </main>
    </div>
  );
}
