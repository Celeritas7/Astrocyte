// Around you, Prompts and Break the pattern as single items, so they sync like the rest. Used by sync.ts only.
import { AROUND_KEY, readAround, type Around, type Found } from './around';
import { BREAKS_KEY, readBreaks, type Breaks } from './breaks';
import { PROMPTS_KEY, readPrompts, type Prompts } from './prompts';
import { load } from './store';

export const EXTRA_KINDS = ['around', 'prompt', 'break'];
export const EXTRA_KEYS = [AROUND_KEY, PROMPTS_KEY, BREAKS_KEY];
export interface Extras { around: Around; prompts: Prompts; breaks: Breaks }
type Items = Map<string, unknown>;

const raw = () => EXTRA_KEYS.map((k) => load<unknown>(k, null));
/** A list that is missing or not readable. Emptying a list leaves an empty list, so this is never the user's own doing after a sync. */
export const extrasMissing = () => raw().some((x) => !x || typeof x !== 'object');
export function readExtras(): Extras {
  const [a, p, b] = raw();
  return { around: readAround(a), prompts: readPrompts(p), breaks: readBreaks(b) };
}
/** Saved by another account on this device: left alone. */
export const belongsToOther = (e: Extras, user: string) => [e.around, e.prompts, e.breaks].some((x) => x.user && x.user !== user);
export function writeExtras(e: Extras, user: string) {
  [e.around, e.prompts, e.breaks].forEach((x, i) => localStorage.setItem(EXTRA_KEYS[i], JSON.stringify({ ...x, user })));
}

const EMPTY = JSON.stringify(readPrompts(null).around);
/** Settings that were never changed are not items, so a new device can't replace real ones with them. */
export function extraItems({ around, prompts, breaks }: Extras): Items {
  const out: Items = new Map();
  for (const i of around.list) out.set(`around/${i.id}`, i);
  if (JSON.stringify(prompts.around) !== EMPTY) out.set('prompt/settings', prompts.around);
  for (const o of prompts.own) out.set(`prompt/own|${o.id}`, { title: o.title, text: o.text });
  if (!breaks.on) out.set('break/settings', { on: false });
  for (const id of breaks.off) out.set(`break/off|${id}`, { off: true });
  for (const o of breaks.own) out.set(`break/own|${o.id}`, { text: o.text });
  for (const [day, d] of Object.entries(breaks.days)) if (d.state || d.turned.length) out.set(`break/day|${day}`, d);
  return out;
}

/** The local shape again, in the order of this device; things from elsewhere follow. Unreadable items are left out. */
export function buildExtras(items: Items, local: Extras): Extras {
  const under = (prefix: string, order: string[]) => {
    const ids = [...items.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
    return [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))].map((id) => ({ id, item: items.get(prefix + id) as object | undefined }));
  };
  const withId = ({ id, item }: { id: string; item?: object }) => ({ ...item, id });
  const at = (k: string) => items.get(k) as { on?: boolean } | undefined;
  const list: Found[] = under('around/', local.around.list.map((i) => i.id)).map(withId) as Found[];
  return {
    around: readAround({ list }),
    prompts: readPrompts({ around: at('prompt/settings'), own: under('prompt/own|', local.prompts.own.map((o) => o.id)).map(withId) }),
    breaks: readBreaks({
      on: at('break/settings')?.on !== false, off: under('break/off|', local.breaks.off).map((o) => o.id), own: under('break/own|', local.breaks.own.map((o) => o.id)).map(withId),
      days: Object.fromEntries(under('break/day|', Object.keys(local.breaks.days)).map((d) => [d.id, d.item])),
    }),
  };
}
