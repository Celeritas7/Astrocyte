export type LogKind = 'Decision' | 'Claim accepted' | 'Adopted';
/** `at` is the time shown on screen. `ts` orders entries; ones saved before it existed get a tiny number, not a date. */
export interface LogEntry { kind: LogKind; a: string; b: string; about: string; ms: number; at: string; id?: string; ts?: number }
export const LOG_KEY = 'astrocyte.log';
export const LOG_MAX = 5000;
