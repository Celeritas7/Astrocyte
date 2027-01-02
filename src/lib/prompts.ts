// Prompts to copy into an AI app that can search the web. Kept on this device, and synced. Pure apart from `changePrompts`.
import { FORMAT } from './around';
import { load } from './store';

export const PROMPTS_KEY = 'astrocyte.prompts.v1';
/** What fills the standard prompt. Empty fields are left out of it. */
export interface Around { near: string; interests: string[]; days: number; minutes: number; free: string; budget: string }
export interface Own { id: string; title: string; text: string }
export interface Prompts { /** The account that saved them. */ user?: string; around: Around; own: Own[] }

/** General starting points, offered as one-tap interests. */
export const TOPICS = ['Courses', 'Robotics', 'Festivals', 'Sky events', 'Games', 'Exhibitions', 'Music', 'Food', 'Nature', 'Workshops', 'Sports', 'Talks'];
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
  window.dispatchEvent(new Event('astrocyte:changed'));
  return next;
}
const alike = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const hasInterest = (l: string[], text: string) => l.some((i) => alike(i, text));
/** Trimmed, and never twice. */
export const addInterest = (l: string[], text: string): string[] => (!text.trim() || hasInterest(l, text) ? l : [...l, text.trim()]);
export const dropInterest = (l: string[], text: string) => l.filter((i) => !alike(i, text));

/** `taste` = titles the user said yes or no to, from Around you. */
export function aroundPrompt(a: Around, today: string, taste: { liked: string[]; not: string[] } = { liked: [], not: [] }): string {
  const date = new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const near = a.near.trim() || '[my station or city]', free = a.free.trim(), budget = a.budget.trim();
  const limits = [`I can travel up to ${a.minutes} minutes.`, free && `I'm free on: ${free}.`, budget && `My budget is about ${budget} per event.`].filter(Boolean).join(' ');
  return [
    `Today is ${date}. Find things happening around ${near} in the next ${a.days} days${a.interests.length ? ` that match my interests: ${a.interests.join(', ')}` : ''}.`,
    a.interests.length ? 'Also include 2 things outside my interests that I have probably never tried.' : 'Include 2 unusual things that I have probably never tried.',
    limits,
    [taste.liked.length && `I already chose: ${taste.liked.join('; ')}.`, taste.not.length && `Not for me: ${taste.not.join('; ')}.`, (taste.liked.length || taste.not.length) && "Use this to understand my taste, and don't list these again."].filter(Boolean).join(' '),
    'For each one, give:\n- name, date and time\n- place and travel time\n- price\n- application deadline and number of seats, if any\n- official link\n- one line on why I might like it',
    "Search current sources, including ones in the local language. Answer in English. Put anything with a close deadline or limited seats first. If you can't confirm a date or detail from an official page, say so. Don't invent events.",
    'Finish by picking one at random for me, with one small way to break my routine on the way there.',
    `At the very end, list everything once more in a code block, one line for each, in exactly this form:\n${FORMAT}\nWrite dates as YYYY-MM-DD, and - for anything you don't know. No other | signs.`,
  ].filter(Boolean).join('\n\n');
}
