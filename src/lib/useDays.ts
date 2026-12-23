import { useEffect, useMemo, useState } from 'react';
import { addDays, tokyoDay, type Stay } from './autopilot';
import { summarise, type DaySummary } from './days';
import { syncDays, type DaysRemote } from './daysSync';
import { load, save } from './store';
import { getClient } from './supabase';
import type { StaysState } from './useStays';

const CACHE = 'astrocyte.days.v1';
interface Cache { user: string; days: DaySummary[] }
export type DaysStatus = 'loading' | 'saved' | 'failed' | 'setup';
export interface DaysState { days: DaySummary[]; status: DaysStatus }

const PAGE = 1000;
async function remoteFor(user: string): Promise<DaysRemote> {
  const sb = await getClient();
  const all = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) => {
    const rows: T[] = [];
    for (let at = 0; ; at += PAGE) {
      const { data, error } = await page(at, at + PAGE - 1);
      if (error) throw error;
      rows.push(...(data as T[]));
      if ((data as T[]).length < PAGE) return rows;
    }
  };
  return {
    saved: () => all<DaySummary>((a, b) => sb.from('astrocyte_days').select('day,recorded,novelty,f1,claim,places').eq('user_id', user).order('day').range(a, b)),
    // The view has no coordinates in it.
    stays: (since) => all<Stay>((a, b) => {
      const q = sb.from('astrocyte_stays').select('since,until,place_id,place_label,class,anchor_label,source_app');
      return (since ? q.gte('since', since) : q).order('since').order('device').range(a, b);
    }),
    save: async (days) => {
      const { error } = await sb.from('astrocyte_days').upsert(days.map((d) => ({ ...d, user_id: user })), { onConflict: 'user_id,day' });
      if (error) throw error;
    },
  };
}

/** Saved summaries plus the last days worked out from the stays on this device, today included. */
export function useDays(s: StaysState): DaysState {
  const [cache, setCache] = useState<Cache | null>(() => load<Cache | null>(CACHE, null));
  const [status, setStatus] = useState<DaysStatus>('loading');
  const { account, userId, at, stays } = s;

  useEffect(() => {
    if (account !== 'out') return;
    try { localStorage.removeItem(CACHE); } catch { /* storage blocked */ }
    setCache(null); setStatus('loading');
  }, [account]);

  // After each good read of the stays.
  useEffect(() => {
    if (!userId || at == null) return;
    let on = true;
    (async () => {
      try {
        const remote = await remoteFor(userId);
        const round = () => syncDays(remote, Date.now());
        const days = await (navigator.locks ? navigator.locks.request(CACHE, round) : round());
        if (!on) return;
        const next = { user: userId, days };
        save(CACHE, next); setCache(next); setStatus('saved');
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (on) setStatus(code === 'PGRST205' || code === '42P01' ? 'setup' : 'failed');
      }
    })();
    return () => { on = false; };
  }, [userId, at]);

  const today = tokyoDay(Date.now());
  const days = useMemo(() => {
    // Another account's copy is never shown. Offline there is no user id yet, and sign-out has already cleared it.
    const kept = cache && (!userId || cache.user === userId) && Array.isArray(cache.days) ? cache.days : [];
    const all = new Map(kept.map((d) => [d.day, d]));
    if (at != null && stays.length) for (const d of summarise(stays, addDays(today, -13), today, at)) if (d.day === today || !all.has(d.day)) all.set(d.day, d);
    return [...all.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
  }, [cache, userId, stays, at, today]);
  return { days, status };
}
