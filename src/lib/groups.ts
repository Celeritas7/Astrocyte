// Habit groups (Study › Languages › Japanese): the list, the filter, and changes to it. Pure.
import { GROUP_DEPTH, validGroup, type Data, type Habit } from './habits';

export const SEP = ' › ';
export const groupName = (path: string[]) => path.join(SEP);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
/** `path` is `under` or inside it. */
export const startsWith = (path: string[] | undefined, under: string[]) => !!path && path.length >= under.length && under.every((x, i) => path[i] === x);

/** Every group: the user's list, the groups habits are in, and the groups above them. Sorted by name. */
export function allGroups(data: Pick<Data, 'habits' | 'groups'>): string[][] {
  const seen = new Map<string, string[]>();
  const add = (p: string[]) => { for (let i = 1; i <= p.length; i++) { const q = p.slice(0, i); seen.set(groupName(q), q); } };
  for (const g of data.groups ?? []) if (validGroup(g)) add(g);
  for (const h of data.habits) if (h.group && validGroup(h.group)) add(h.group);
  return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, p]) => p);
}
export const topGroups = (data: Pick<Data, 'habits' | 'groups'>) => allGroups(data).filter((p) => p.length === 1);
export const childGroups = (data: Pick<Data, 'habits' | 'groups'>, path: string[]) => allGroups(data).filter((p) => p.length === path.length + 1 && startsWith(p, path));

/** What is shown: null = all, [] = habits with no group, otherwise a group and everything inside it. */
export type Filter = string[] | null;
export const inFilter = (h: Habit, f: Filter) => f === null || (f.length === 0 ? !h.group?.length : startsWith(h.group, f));
export function readFilter(x: unknown): Filter {
  if (Array.isArray(x) && x.length === 0) return [];
  return validGroup(x) ? x : null;
}
/** A saved filter whose group is gone shows everything. */
export const liveFilter = (data: Pick<Data, 'habits' | 'groups'>, f: Filter): Filter =>
  f === null || f.length === 0 || allGroups(data).some((p) => same(p, f)) ? f : null;

/** Tidy a typed name: trimmed, no ›, at most 60 characters. '' = not usable. */
export const cleanName = (s: string) => s.replace(/›/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

export function addGroup(data: Data, path: string[]): Data {
  if (!validGroup(path) || (data.groups ?? []).some((p) => same(p, path))) return data;
  return { ...data, groups: [...(data.groups ?? []), path] };
}
const swap = (p: string[], from: string[], to: string[]) => (startsWith(p, from) ? [...to, ...p.slice(from.length)] : p);
/** Renames a group; habits and groups inside it follow. Records are not touched. */
export function renameGroup(data: Data, from: string[], to: string[]): Data {
  if (!validGroup(to) || same(from, to)) return data;
  const moved = allGroups(data).filter((p) => startsWith(p, from)).map((p) => swap(p, from, to));
  if (!moved.every(validGroup) || moved.some((p) => p.length > GROUP_DEPTH)) return data;
  const groups = (data.groups ?? []).map((p) => swap(p, from, to));
  const keyed = new Map(groups.map((p) => [groupName(p), p]));
  return { ...data, groups: [...keyed.values()], habits: data.habits.map((h) => (startsWith(h.group, from) ? { ...h, group: swap(h.group!, from, to) } : h)) };
}
/** Removes a group and the groups inside it. Its habits are kept, with no group, and keep all their records. */
export function removeGroup(data: Data, path: string[]): Data {
  return {
    ...data,
    groups: (data.groups ?? []).filter((p) => !startsWith(p, path)),
    habits: data.habits.map((h) => { if (!startsWith(h.group, path)) return h; const { group: _gone, ...rest } = h; return rest; }),
  };
}
/** Puts one habit in a group, or in none. */
export function setGroup(h: Habit, path: string[] | null): Habit {
  if (!path || !path.length) { const { group: _gone, ...rest } = h; return rest; }
  return validGroup(path) ? { ...h, group: path } : h;
}

/** A habit with a plan is a finite training; without one it goes on. */
export const isTraining = (h: Habit) => !!h.plan;

/* ---------- The January setup: only added when the button is tapped ---------- */
export const JAN = {
  study: ['Study', 'Languages', 'Japanese'],
  office: ['Office'],
  japanese: 'jan-japanese-speaking',
  monitor: 'jan-monitor-off',
};
/** An office habit already kept, so the setup files it under Office instead of making a second one. */
export const officeHabit = (habits: Habit[]) => habits.find((h) => h.office && h.kind === 'making');
export const hasJanuary = (habits: Habit[]) => habits.some((h) => h.id === JAN.japanese) && !!officeHabit(habits)?.group?.length;
/** What the button adds. No marks for any day, and no habit is changed apart from the group (and a 21-day plan if it had none). */
export function addJanuary(data: Data): Data {
  let habits = data.habits;
  if (!habits.some((h) => h.id === JAN.japanese)) habits = [...habits, {
    id: JAN.japanese, name: 'Japanese speaking', alias: 'Speaking', kind: 'making', office: false, group: JAN.study,
    issue: '', trigger: '', action: 'One short voice role-play, or one spoken sentence, counts as done.', suggestion: '', entries: {},
  }];
  const office = officeHabit(habits);
  if (office) habits = habits.map((h) => (h.id === office.id ? { ...h, group: h.group?.length ? h.group : JAN.office, plan: h.plan ?? { start: '', duration: 21, weekdaysOnly: true } } : h));
  else habits = [...habits, {
    id: JAN.monitor, name: 'Monitor off before leaving', alias: 'Screen off', kind: 'making', office: true, group: JAN.office,
    plan: { start: '', duration: 21, weekdaysOnly: true },
    issue: 'The monitor’s faint light is easy to miss.', trigger: 'Before leaving the office', action: 'Turn the monitor off.', suggestion: '', entries: {},
  }];
  let next: Data = { ...data, habits };
  next = addGroup(next, JAN.study);
  next = addGroup(next, JAN.office);
  return next;
}
