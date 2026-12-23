import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/habits'; export { QuickLog } from './src/components/QuickLog'; export { Habits } from './src/screens/Habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.quick-log-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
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

// Taps on screen
const stored = () => JSON.parse(localStorage.getItem(M.KEY)); const t = M.today();
localStorage.setItem(M.KEY, JSON.stringify({ habits: [sweets, { ...walk, id: 'blank', name: 'New habit to build' }, { ...walk, entries: { [t]: e('Missed') } }] }));
const App = () => { const store = M.useHabits(); return React.createElement(M.QuickLog, { store }); };
const root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(App)));
const button = (x, at = 0) => [...document.querySelectorAll('button')].filter((b) => b.textContent.startsWith(x) || b.getAttribute('aria-label') === x)[at];
const click = (x) => { const b = button(x); assert.ok(b, x); return act(() => b.click()); };
assert.equal(document.querySelectorAll('.ql-row').length, 2); assert.ok(document.body.textContent.includes('1 unnamed habit in Habits'));
await click('Sweets'); let entry = stored().habits[0].entries[t];
assert.equal(entry.events.length, 1); assert.equal(entry.events[0].kind, 'craving'); assert.ok(Math.abs(Date.parse(entry.events[0].at) - Date.now()) < 5000);
await click('Undo'); assert.equal(stored().habits[0].entries[t], undefined);
await click('Walk'); assert.equal(stored().habits[2].entries[t].events[0].kind, 'done'); await click('Undo'); assert.deepEqual(stored().habits[2].entries[t], e('Missed'));
await click('More for Sweets'); await click('Held off'); entry = stored().habits[0].entries[t]; assert.equal(entry.events[0].outcome, 'held'); assert.equal(entry.status, 'Resisted');
await click('Gave in'); entry = stored().habits[0].entries[t]; assert.equal(entry.events.length, 1); assert.equal(entry.status, 'Lapse');
await click('Sweets'); assert.ok(button('Undo')); await act(() => new Promise((ok) => setTimeout(ok, 5100))); assert.ok(!button('Undo'), 'Undo leaves after 5 seconds'); assert.equal(stored().habits[0].entries[t].events.length, 2);
await act(() => root.unmount());
// The Habits screen reads the same record, and its outcome buttons keep the taps.
dom.window.matchMedia = () => ({ matches: false }); dom.window.HTMLElement.prototype.scrollIntoView = () => {};
const second = createRoot(document.getElementById('root')); await act(() => second.render(React.createElement(M.Habits)));
await act(() => [...document.querySelectorAll('.habit-statuses button')].find((b) => b.textContent === 'Not applicable').click());
entry = stored().habits[0].entries[t]; assert.equal(entry.status, 'Not applicable'); assert.equal(entry.events.length, 2);
await act(() => second.unmount());
console.log('PASS: one tap, undo within 5 s, held off / gave in, chosen outcome keeps the taps.');
