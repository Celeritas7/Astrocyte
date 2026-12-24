import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Flag } from '../types';
import { FLAGS_KEY, answer, findFlag, isFlagItem, record, tidy, type Answer, type FlagItem } from './flags';
import { load, save } from './store';
import { CHANGED, META, SYNCED } from './sync';

const read = (): FlagItem[] => { const l = load<unknown>(FLAGS_KEY, []); return Array.isArray(l) ? tidy(l.filter(isFlagItem)) : []; };
export interface FlagsState {
  list: FlagItem[];
  /** The record's item for the flag showing now. */
  current: FlagItem | null;
  say: (id: string, a: Answer | null, shown?: Flag) => void;
}

/** Keeps the record. `flag` is the one from the user's own stays, `day` the Tokyo day they were read. */
export function useFlags(userId: string | null, flag: Flag | null, day: string | null): FlagsState {
  const [list, setList] = useState<FlagItem[]>(read);
  // What is on this device was synced with another account: neither show it nor add to it.
  const owner = load<{ user?: string } | null>(META, null)?.user;
  const mine = !userId || !owner || owner === userId;

  // Always from storage, so a sync or another tab is never overwritten.
  const change = useCallback((f: (l: FlagItem[]) => FlagItem[]) => {
    const before = read(), next = f(before);
    if (next !== before) { save(FLAGS_KEY, next); window.dispatchEvent(new Event(CHANGED)); }
    setList(next);
  }, []);

  useEffect(() => {
    const pulled = () => setList(read());
    window.addEventListener(SYNCED, pulled);
    return () => window.removeEventListener(SYNCED, pulled);
  }, []);
  useEffect(() => { if (mine && flag && day) change((l) => record(l, flag, day)); }, [mine, flag, day, change]);

  const say = useCallback((id: string, a: Answer | null, shown?: Flag) => change((l) => answer(l, id, a, new Date().toISOString(), shown)), [change]);
  const shown = useMemo(() => (mine ? list : []), [mine, list]);
  return { list: shown, current: flag && day ? findFlag(shown, flag.id, day) ?? null : null, say };
}
