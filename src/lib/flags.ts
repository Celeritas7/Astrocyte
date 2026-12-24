// The flag record: every flag the app has shown, and whether the user said it was right. Pure: no React, storage or clock.
import type { Dim, Flag, TrackRecord } from '../types';
import { addDays } from './autopilot';

export const FLAGS_KEY = 'astrocyte.flags.v1';
/** The same pattern coming back within this many days is still the same flag. */
export const GAP = 14;

export interface Answer { said: 'right' | 'wrong'; ground?: string; text?: string }
export interface FlagItem {
  id: string;
  dim: Dim;
  /** Flag.id, stable per pattern. */
  pattern: number;
  /** As last shown, or as it stood when it was answered. */
  claim: string;
  summary?: string;
  confidence: number;
  /** Tokyo days it was first and last shown. */
  first: string;
  last: string;
  /** Missing = open. */
  said?: 'right' | 'wrong';
  /** ISO time of the last answer, also set when one is taken back. */
  saidAt?: string;
  ground?: string;
  text?: string;
}

const DATE = /^\d{4}-\d\d-\d\d$/;
const str = (x: unknown) => typeof x === 'string' && x.length <= 2000;
const maybe = (x: unknown) => x === undefined || str(x);
export function isFlagItem(x: unknown): x is FlagItem {
  const f = x as FlagItem | null;
  return !!f && typeof f === 'object' && [f.id, f.dim, f.claim, f.first, f.last].every(str) && [f.summary, f.saidAt, f.ground, f.text].every(maybe)
    && DATE.test(f.first) && DATE.test(f.last) && Number.isFinite(f.pattern) && Number.isFinite(f.confidence) && (f.said === undefined || f.said === 'right' || f.said === 'wrong');
}

/** Two copies of one flag. The latest answer wins, so a device that only saw the flag again can't undo it. Same result in either order. */
export function mergeFlag(a: FlagItem, b: FlagItem): FlagItem {
  const order = (x: FlagItem) => [x.last, x.claim, x.summary ?? '', x.confidence, x.said ?? '', x.ground ?? '', x.text ?? ''].join('\n');
  const newer = order(a) >= order(b) ? a : b;
  const at = (x: FlagItem) => x.saidAt ?? '';
  const answered = at(a) === at(b) ? newer : at(a) > at(b) ? a : b;
  const shown = answered.said ? answered : newer;
  const first = a.first < b.first || (a.first === b.first && a.id <= b.id) ? a : b;
  const { said, saidAt, ground, text } = answered;
  return clean({ ...shown, id: first.id, first: first.first, last: a.last >= b.last ? a.last : b.last, said, saidAt, ground, text });
}
/** Without undefined fields, so a saved copy and a fresh one are equal. */
const clean = (f: FlagItem) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as unknown as FlagItem;

const near = (a: FlagItem, b: FlagItem) => a.pattern === b.pattern && a.first <= addDays(b.last, GAP) && b.first <= addDays(a.last, GAP);
/** Newest first. Two devices can each have started the same flag before they synced; those become one. */
export function tidy(list: FlagItem[]): FlagItem[] {
  const out: FlagItem[] = [];
  for (const f of [...list].sort((a, b) => (a.first === b.first ? (a.id < b.id ? -1 : 1) : a.first < b.first ? -1 : 1))) {
    const i = out.findIndex((x) => near(x, f));
    if (i < 0) out.push(f); else out[i] = mergeFlag(out[i], f);
  }
  return out.sort((a, b) => (a.last === b.last ? (a.id < b.id ? 1 : -1) : a.last < b.last ? 1 : -1));
}

/** The record's item for a flag shown on `day`. */
export const findFlag = (list: FlagItem[], pattern: number, day: string) => list.find((f) => f.pattern === pattern && f.first <= addDays(day, GAP) && day <= addDays(f.last, GAP));

/** Note that `flag` was shown on `day`. Returns the same list when there is nothing to add. */
export function record(list: FlagItem[], flag: Flag, day: string): FlagItem[] {
  const now = { claim: flag.claim, summary: flag.summary, confidence: flag.confidence };
  const hit = findFlag(list, flag.id, day);
  if (!hit) return tidy([...list, clean({ id: `${flag.dim}|${flag.id}|${day}`, dim: flag.dim, pattern: flag.id, ...now, first: day, last: day })]);
  if (hit.last >= day) return list;
  return tidy(list.map((f) => (f === hit ? clean({ ...f, ...(f.said ? {} : now), last: day }) : f)));
}

/** Save an answer, or take it back with null. `shown` is what the user was looking at. */
export function answer(list: FlagItem[], id: string, a: Answer | null, at: string, shown?: Flag): FlagItem[] {
  return list.map((f) => {
    if (f.id !== id) return f;
    const now = shown && a ? { claim: shown.claim, summary: shown.summary, confidence: shown.confidence } : {};
    return clean({ ...f, ...now, said: a?.said, ground: a?.ground, text: a?.text, saidAt: at });
  });
}

export function tally(list: FlagItem[]): TrackRecord {
  const n = (s?: string) => list.filter((f) => f.said === s).length;
  return { flags: list.length, right: n('right'), wrong: n('wrong'), open: n() };
}
