import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/habits'; export * from './src/lib/ideas'; export { Habits } from './src/screens/Habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.quick-log-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const M = await import('./.quick-log-test.mjs');
await unlink('tests/.quick-log-test.mjs');
const base = { alias: 'R', issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} };
const sweets = { ...base, id: 's', name: 'Sweets', kind: 'breaking' }, walk = { ...base, id: 'w', name: 'Walk', kind: 'making' };
const e = (status, events) => ({ status, early: '', note: '', ...(events ? { events } : {}) });
const day = (n) => `2026-12-${String(n).padStart(2, '0')}`;

// Record rules
const ev = (outcome) => M.newEvent(sweets, new Date(), outcome);
let h = M.addEvent(sweets, day(1), ev()); assert.equal(h.entries[day(1)].status, '', 'a craving alone sets no outcome');
h = M.editEvent(h, day(1), h.entries[day(1)].events[0].id, { outcome: 'held' }); assert.equal(h.entries[day(1)].status, 'Resisted');
h = M.addEvent(h, day(1), ev('gave')); assert.equal(h.entries[day(1)].status, 'Lapse');
h = M.removeEvent(h, day(1), h.entries[day(1)].events[1].id); assert.equal(h.entries[day(1)].status, 'Resisted');
h = M.removeEvent(h, day(1), h.entries[day(1)].events[0].id); assert.deepEqual(h.entries, {});
const manual = M.addEvent({ ...walk, entries: { [day(1)]: e('Partial') } }, day(1), M.newEvent(walk, new Date())); assert.equal(manual.entries[day(1)].status, 'Partial', 'a chosen outcome is kept');

const w = { ...walk, entries: { [day(1)]: e('Full'), [day(2)]: e('Rest'), [day(3)]: e('Partial'), [day(4)]: e('Full'), [day(6)]: e('Full') } };
let s = M.stats(w, day(7)); assert.deepEqual([s.current, s.best], [1, 3]); assert.equal(s.week.length, 7); assert.equal(s.week[1].mark, 'neutral');
s = M.stats({ ...sweets, entries: { [day(1)]: e('Resisted'), [day(5)]: e('Lapse'), [day(7)]: e('', [ev('held'), ev('held'), ev()]) } }, day(8));
assert.deepEqual([s.current, s.best, s.heldOff, s.sinceLapse], [3, 4, 3, true]);
assert.equal(M.stats(sweets, day(8)).current, null);
const seven = { ...sweets, entries: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [day(n), e(n % 2 ? 'Lapse' : '', [ev()])])) };
const [r] = M.runs(seven, day(8)); assert.equal(M.runLine(sweets, r), 'Sweets logged 7 days in a row · 1–7 Dec'); assert.ok(M.isCurrent(r, day(8)) && !M.isCurrent(r, day(9)));
assert.equal(M.runs({ ...seven, entries: Object.fromEntries(Object.entries(seven.entries).slice(0, 4)) }, day(8)).length, 0);
const month = M.runs({ ...sweets, entries: { '2026-11-28': e('Lapse'), '2026-11-29': e('Lapse'), '2026-11-30': e('Lapse'), [day(1)]: e('Lapse'), [day(2)]: e('Lapse') } }, day(2))[0];
assert.equal(M.runLine(sweets, month), 'Sweets logged 5 days in a row · 28 Nov–2 Dec');
assert.deepEqual(M.parseHabits(JSON.parse(JSON.stringify({ habits: [seven] }))).habits[0].entries, seven.entries, 'backup round trip keeps events');
assert.throws(() => M.parseHabits({ habits: [{ ...sweets, entries: { [day(1)]: e('', [{ id: 'x', at: 'nope', kind: 'craving' }]) } }] }));
for (const name of ['New habit to build', 'New habit to break', 'My first habit', ' ']) { assert.ok(M.isUnnamed({ ...walk, name })); assert.ok(!M.isUnnamed({ ...walk, name, entries: { [day(1)]: e('Full') } }), 'logged ones stay'); }
assert.ok(!M.isUnnamed(walk));
console.log('PASS: outcomes from taps, streaks, held off, runs with dates, backup round trip.');

// The month squares
const now = day(10), T = (x, n) => ({ ...x, entries: { ...x.entries, ...Object.fromEntries(Object.entries(n).map(([d, v]) => [day(d), e(v)])) } });
const a = T(walk, { 1: 'Full', 2: 'Full', 3: 'Rest', 5: 'Full' }), b = T({ ...sweets }, { 2: 'Resisted', 4: 'Lapse', 5: 'Lapse' });
const at = (n, l = [a, b]) => M.dayState(l, day(n), now);
assert.equal(at(1), 'all', 'the second habit had not started'); assert.equal(at(2), 'all'); assert.equal(at(3), 'none'); assert.equal(at(5), 'some'); assert.equal(at(4), 'none'); assert.equal(at(10), 'none');
assert.equal(M.dayState([T(walk, { 10: 'Full' }), sweets], now, now), 'some', 'today waits for a habit without a record');
const weekly = { ...M.ideaHabit(M.IDEAS.find((i) => i.weekly)) }; assert.equal(at(2, [a, weekly]), 'all', 'a weekly habit is not waited for'); assert.equal(at(4, [T(weekly, { 4: 'Full' })]), 'all');
assert.equal(M.dayState([{ ...T(walk, { 1: 'Full' }), plan: { start: day(1), duration: 7, weekdaysOnly: true } }, T(sweets, { 1: 'Resisted', 5: 'Resisted' })], day(5), now), 'all', '5 Dec 2026 is a Saturday off');
// One tap on a tick
const noon = new Date(2026, 11, 10, 12), tapped = M.tapHabit(walk, now, noon); assert.equal(tapped.entries[now].events.length, 1, 'today keeps the time'); assert.deepEqual(M.tapHabit(tapped, now, noon).entries, {});
assert.equal(M.tapHabit(walk, day(9), noon).entries[day(9)].events, undefined, 'an earlier day makes up no time');
for (const x of ['Partial', 'Rest', 'Missed']) assert.equal(M.tapHabit(T(walk, { 9: x }), day(9), noon), null); assert.equal(M.tapHabit(T(sweets, { 9: 'Lapse' }), day(9), noon), null, 'other answers open instead');
console.log('PASS: month squares and one-tap rules.');

// The habit page reads the same record, and its answers keep the taps.
const t = M.today(), stored = () => JSON.parse(localStorage.getItem(M.KEY));
localStorage.setItem(M.KEY, JSON.stringify({ habits: [{ ...sweets, entries: { [t]: e('Resisted', [ev('held'), ev()]) } }] }));
dom.window.scrollTo = () => {}; dom.window.HTMLElement.prototype.scrollIntoView = () => {};
const root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(M.Habits)));
const click = (x) => { const b = [...document.querySelectorAll('button')].find((n) => n.textContent.startsWith(x)); assert.ok(b, x); return act(() => b.click()); };
await click('Sweets'); await click('Not today');
const entry = stored().habits[0].entries[t]; assert.equal(entry.status, 'Not applicable'); assert.equal(entry.events.length, 2);
await act(() => root.unmount());
console.log('PASS: a chosen answer keeps the taps.');
