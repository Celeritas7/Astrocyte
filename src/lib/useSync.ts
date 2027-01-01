import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getClient } from './supabase';
import { BudgetNotSetUp, CHANGED, ExtrasNotSetUp, FlagsNotSetUp, META, OtherAccount, syncOnce, type Remote, type Row } from './sync';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'failed' | 'setup' | 'other' | 'flags' | 'budget' | 'extras';
export interface SyncState { status: SyncStatus; at: number | null; now: () => void }
const Context = createContext<SyncState>({ status: 'off', at: null, now: () => {} });
export const SyncProvider = Context.Provider;
export const useSyncState = () => useContext(Context);

const time = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const syncLabel = (s: SyncState) => (['synced', 'flags', 'budget', 'extras'].includes(s.status) && s.at ? `Synced ${time(s.at)}` : s.status === 'syncing' ? 'Syncing…' : s.status === 'off' ? 'This device' : 'Not synced');
export const syncText = (s: SyncState) => ({
  off: 'Habits are saved on this device. They sync when you are signed in and online.',
  syncing: 'Syncing habits and logs with your account…',
  synced: 'Habits, logs and lists are saved on this device and in your account.',
  flags: 'Habits and logs are saved in your account. The flag record and the explore budget are on this device only: run sql/astrocyte_items_extras_R5.sql in Supabase.',
  budget: 'Habits and logs are saved in your account. The explore budget is on this device only: run sql/astrocyte_items_extras_R5.sql in Supabase.',
  extras: 'Habits, logs and the budget are saved in your account. Around you, Prompts and daily suggestions are on this device only: run sql/astrocyte_items_extras_R5.sql in Supabase.',
  failed: 'Saved on this device. The last sync did not go through; it will try again.',
  setup: 'Saved on this device only. Sync is not set up yet: run sql/astrocyte_items_R1.sql in Supabase.',
  other: 'Saved on this device only. These habits were synced with a different account, so they are not mixed with this one.',
}[s.status]);

/** For Around you, Prompts and the daily suggestions. */
export const listsLabel = (s: SyncState) => (s.status === 'synced' ? 'In your account' : 'On this device');
export const listsText = (s: SyncState) => (s.status === 'synced' ? 'Saved on this device and in your account.' : s.status === 'extras' ? 'Saved on this device only. To keep a copy in your account, run sql/astrocyte_items_extras_R5.sql in Supabase.' : 'Saved on this device. It goes to your account with the next sync.');

const PAGE = 1000;
async function remoteFor(user: string): Promise<Remote> {
  const sb = await getClient();
  return {
    pull: async (since) => {
      const rows: Row[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = sb.from('astrocyte_items').select('kind,id,data,deleted,updated_at').eq('user_id', user);
        if (since) q = q.gte('updated_at', since);
        const { data, error } = await q.order('updated_at').order('kind').order('id').range(from, from + PAGE - 1);
        if (error) throw error;
        rows.push(...(data as Row[]));
        if (data.length < PAGE) return rows;
      }
    },
    push: async (rows) => {
      const { error } = await sb.from('astrocyte_items').upsert(rows.map((r) => ({ ...r, user_id: user })), { onConflict: 'user_id,kind,id' });
      if (error) throw error;
    },
  };
}

/** Syncs on sign-in, shortly after each change, and when the app comes back to the front or online. */
export function useSync(user: string | null): SyncState {
  const [status, setStatus] = useState<SyncStatus>('off');
  const [at, setAt] = useState<number | null>(null);
  const busy = useRef(false), again = useRef(false);
  const current = useRef(user);
  current.current = user;

  const run = useCallback(async () => {
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    do {
      again.current = false;
      const id = current.current;
      if (!id) break;
      setStatus((s) => (s === 'synced' ? s : 'syncing'));
      try {
        const remote = await remoteFor(id);
        const round = () => syncOnce(remote, id);
        // One tab at a time.
        await (navigator.locks ? navigator.locks.request(META, round) : round());
        if (current.current === id) { setStatus('synced'); setAt(Date.now()); }
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (current.current === id && (e instanceof FlagsNotSetUp || e instanceof BudgetNotSetUp || e instanceof ExtrasNotSetUp)) { setStatus(e instanceof ExtrasNotSetUp ? 'extras' : e instanceof BudgetNotSetUp ? 'budget' : 'flags'); setAt(Date.now()); }
        else if (current.current === id) setStatus(e instanceof OtherAccount ? 'other' : code === 'PGRST205' || code === '42P01' ? 'setup' : 'failed');
      }
    } while (again.current);
    busy.current = false;
  }, []);

  useEffect(() => {
    if (!user) { setStatus('off'); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void run(), 1500); };
    const front = () => { if (document.visibilityState === 'visible') void run(); };
    window.addEventListener(CHANGED, soon);
    window.addEventListener('online', soon);
    document.addEventListener('visibilitychange', front);
    void run();
    return () => { clearTimeout(timer); window.removeEventListener(CHANGED, soon); window.removeEventListener('online', soon); document.removeEventListener('visibilitychange', front); };
  }, [user, run]);

  const now = useCallback(() => void run(), [run]);
  return { status, at, now };
}
