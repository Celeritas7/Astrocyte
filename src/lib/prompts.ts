// Prompts to copy into an AI app that can search the web. Kept on this device only. Pure apart from `changePrompts`.
import { load } from './store';

export const PROMPTS_KEY = 'astrocyte.prompts.v1';
/** What fills the standard prompt. Empty fields are left out of it. */
export interface Around { near: string; interests: string[]; days: number; minutes: number; free: string; budget: string }
export interface Own { id: string; title: string; text: string }
export interface Prompts { /** The account that saved them. */ user?: string; around: Around; own: Own[] }

/** General starting points, offered as one-tap interests. */
export const SUGGESTED = ['Festivals', 'Courses', 'Sky events', 'Games', 'Exhibitions'];
export const DAYS = [7, 14, 30, 60] as const;
export const MINUTES = [30, 60, 90, 120] as const;
export const TEXT_MAX = 8000;

const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
const one = (list: readonly number[], x: unknown, d: number) => (list.includes(x as number) ? (x as number) : d);
/** Anything damaged becomes a default instead of an error. */
export function readPrompts(x: unknown = load<unknown>(PROMPTS_KEY, null)): Prompts {
  const p = (x && typeof x === 'object' ? x : {}) as Partial<Prompts>, a = (p.around && typeof p.around === 'object' ? p.around : {}) as Partial<Around>;
  return {
    ...(typeof p.user === 'string' ? { user: p.user } : {}),
    around: {
      near: str(a.near, 100), interests: Array.isArray(a.interests) ? a.interests.reduce<string[]>((l, i) => addInterest(l, str(i, 60)), []) : [],
      days: one(DAYS, a.days, 30), minutes: one(MINUTES, a.minutes, 60), free: str(a.free, 100), budget: str(a.budget, 60),
    },
    own: Array.isArray(p.own) ? p.own.filter((o): o is Own => !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.title === 'string' && typeof o.text === 'string') : [],
  };
}
/** Always from storage, so another tab is not overwritten. null = this browser did not save it. */
export function changePrompts(f: (p: Prompts) => Prompts, user: string | null): Prompts | null {
  const next = f(readPrompts());
  try { localStorage.setItem(PROMPTS_KEY, JSON.stringify(user ? { ...next, user } : next)); } catch { return null; }
  return next;
}
/** Trimmed, and never twice. */
export function addInterest(l: string[], text: string): string[] {
  const t = text.trim();
  return !t || l.some((i) => i.toLowerCase() === t.toLowerCase()) ? l : [...l, t];
}

export function aroundPrompt(a: Around, today: string): string {
  const date = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const near = a.near.trim() || '[my station or city]', free = a.free.trim(), budget = a.budget.trim();
  const limits = [`I can travel up to ${a.minutes} minutes.`, free && `I'm free on: ${free}.`, budget && `My budget is about ${budget} per event.`].filter(Boolean).join(' ');
  return [
    `Today is ${date}. Find things happening around ${near} in the next ${a.days} days${a.interests.length ? ` that match my interests: ${a.interests.join(', ')}` : ''}.`,
    a.interests.length ? 'Also include 2 things outside my interests that I have probably never tried.' : 'Include 2 unusual things that I have probably never tried.',
    limits,
    'For each one, give:\n- name, date and time\n- place and travel time\n- price\n- application deadline and number of seats, if any\n- official link\n- one line on why I might like it',
    "Search current sources, including ones in the local language. Answer in English. Put anything with a close deadline or limited seats first. If you can't confirm a date or detail from an official page, say so. Don't invent events.",
    'Finish by picking one at random for me, with one small way to break my routine on the way there.',
  ].join('\n\n');
}
