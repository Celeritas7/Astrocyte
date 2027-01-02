export type Dim = 'F1' | 'F2' | 'F3' | 'F4' | 'F5';
export type Tab = 'today' | 'habits' | 'explore' | 'mirror';

export interface TrackRecord { flags: number; right: number; wrong: number; open: number }

export interface Point { v: number; lo: number; hi: number }

/** One line over time, with how unsure it is. */
export interface Trajectory { points: Point[]; /** Label of the first day. */ axis: string[] }

export interface RouteDay { day: string; time: string | null; gapAfter?: number; note?: string; /** Short stops on the way that day, left out of `stops`. */ short?: number }

export interface Evidence { stops: string[]; days: RouteDay[] }

/** Something that repeats enough to be shown. */
export interface Flag {
  /** Stable per pattern. */
  id: number;
  dim: Dim;
  claim: string;
  summary?: string;
  confidence: number;
  sampleNote: string;
  caveat?: string;
  evidence: Evidence;
}
