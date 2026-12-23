import { useCallback, useEffect, useRef, useState } from 'react';
import type { Stay } from './autopilot';
import { AUTH_KEY, getClient, hasAuthTrace, hasSession, redirectTo } from './supabase';
import { load, save } from './store';

const CACHE = 'astrocyte.stays.v1';
// Exactly these. No coordinates. Older stays are read by useDays.ts, through astrocyte_stays.
const COLUMNS = 'device,since,until,dur,place_id,place_label,class,anchor_label,source_app';

interface Cache { user: string; at: number; stays: Stay[] }
const readCache = () => {
  const c = load<Cache | null>(CACHE, null);
  return c && Array.isArray(c.stays) && typeof c.at === 'number' ? c : null;
};
const dropCache = () => { try { localStorage.removeItem(CACHE); } catch { /* storage blocked */ } };

/** 'in' from the first frame when a session is stored; 'checking' only while a sign-in link is being read. */
export type Account = 'checking' | 'out' | 'in';
export interface StaysState {
  account: Account;
  /** null until Supabase has confirmed the session, so also when starting offline with an expired one. */
  userId: string | null;
  /** Newest first, from the last good read. */
  stays: Stay[];
  /** When that read happened. */
  at: number | null;
  loading: boolean;
  /** The last read failed; `stays` may be the cached copy. */
  failed: boolean;
  message: string;
  google: () => void;
  magicLink: (email: string) => void;
  signOut: () => void;
  refresh: () => void;
}

export function useStays(): StaysState {
  const [account, setAccount] = useState<Account>(() => (hasSession() ? 'in' : hasAuthTrace() ? 'checking' : 'out'));
  const [cache, setCache] = useState<Cache | null>(() => (hasAuthTrace() ? readCache() : null));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const user = useRef<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const mounted = useRef(true);

  const read = useCallback(async () => {
    const id = user.current;
    if (!id) return;
    setLoading(true);
    try {
      const sb = await getClient();
      const { data, error } = await sb.from('akatsuki_visits_recent').select(COLUMNS).order('since', { ascending: false }).limit(1000);
      if (error) throw error;
      if (user.current !== id) return; // signed out or switched while reading
      const next: Cache = { user: id, at: Date.now(), stays: (data ?? []) as unknown as Stay[] };
      save(CACHE, next); setCache(next); setFailed(false);
    } catch {
      if (user.current === id) setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  /** Start following the session. Runs once, and only when there is one or one is wanted. */
  const connect = useCallback(async () => {
    const sb = await getClient();
    if (stop.current || !mounted.current) return sb;
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      if (session) {
        const id = session.user.id;
        setAccount('in'); setMessage('');
        if (user.current === id) return; // token refresh
        user.current = id; setUserId(id);
        setCache((c) => { if (c && c.user !== id) { dropCache(); return null; } return c ?? readCache(); });
        // Supabase holds its auth lock during this callback; query after it returns.
        setTimeout(() => void read(), 0);
      } else if (event === 'SIGNED_OUT') {
        user.current = null; setUserId(null); dropCache(); setCache(null); setFailed(false); setAccount('out');
      }
    });
    stop.current = () => data.subscription.unsubscribe();
    return sb;
  }, [read]);

  useEffect(() => {
    mounted.current = true;
    if (hasAuthTrace()) {
      const denied = new URLSearchParams(window.location.hash.slice(1)).get('error_description');
      if (denied) {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        setMessage(`Sign-in did not finish: ${denied}`);
      }
      (async () => {
        try {
          const sb = await connect();
          const { data, error } = await sb.auth.getSession();
          if (data.session || !mounted.current) return;
          // Offline with an expired token there is no session yet, but the account is still here: stay in, with the cached stays.
          if (error && hasSession()) { setAccount('in'); setFailed(true); } else { dropCache(); setCache(null); setAccount('out'); if (error) setMessage('Sign-in did not finish. Try again.'); }
        } catch {
          if (!mounted.current) return;
          if (hasSession()) { setAccount('in'); setFailed(true); } else { setMessage('Could not reach the sign-in service.'); setAccount('out'); }
        }
      })();
    }
    return () => { mounted.current = false; stop.current?.(); stop.current = null; };
  }, [connect]);

  const google = async () => {
    setMessage('Opening Google…');
    try {
      const { error } = await (await connect()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
      if (error) setMessage(error.message);
    } catch { setMessage('Could not reach the sign-in service.'); }
  };
  const magicLink = async (email: string) => {
    setMessage('Sending…');
    try {
      const { error } = await (await connect()).auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
      setMessage(error ? error.message : `Link sent to ${email}. Open it in this browser.`);
    } catch { setMessage('Could not reach the sign-in service.'); }
  };
  const signOut = async () => {
    // 'local' ends this app's session only; Akatsuki and the other apps stay signed in.
    // Offline this would retry for half a minute, so it gets 3 seconds before the local copy goes.
    const ended = connect().then((sb) => sb.auth.signOut({ scope: 'local' })).catch(() => {});
    await Promise.race([ended, new Promise((done) => setTimeout(done, 3000))]);
    // Offline, Supabase keeps the stored session after an error, so remove it here too.
    try { localStorage.removeItem(AUTH_KEY); } catch { /* storage blocked */ }
    user.current = null; setUserId(null); dropCache(); setCache(null); setFailed(false); setMessage(''); setAccount('out');
  };
  const refresh = async () => {
    if (user.current) return read();
    // Offline start: ask for the session again. A restored one arrives through onAuthStateChange.
    setLoading(true);
    try { const { data } = await (await connect()).auth.getSession(); if (data.session && !user.current) { user.current = data.session.user.id; setUserId(user.current); await read(); } }
    catch { /* still offline */ } finally { setLoading(false); }
  };

  return { account, userId, stays: cache?.stays ?? [], at: cache?.at ?? null, loading, failed, message, google, magicLink, signOut, refresh };
}
