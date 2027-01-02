import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/habits'; export { readBudget } from './src/lib/budget'; export { META } from './src/lib/sync'; export { Today } from './src/screens/Today'; export { AddSheet } from './src/components/AddSheet';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.today-test.mjs', bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' } });
const M = await import('./.today-test.mjs'); await unlink('tests/.today-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const habit = (id, name, kind) => ({ id, name, alias: '', kind, issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} });
const seed = () => localStorage.setItem(M.KEY, JSON.stringify({ ...M.initial, habits: [habit('a', 'Stretch', 'making'), habit('b', 'Phone in bed', 'breaking')] }));
const $ = (s) => document.querySelector(s), button = (t) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.replace(/^[✓·]/, '')).startsWith(t));
const click = (t) => act(async () => { assert.ok(button(t), t); button(t).click(); });
const type = (el, v) => act(() => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
let root, opened = [], logged = [], closed = 0;
const mount = async (C, p = {}) => { if (root) await act(() => root.unmount()); root = createRoot($('#root')); await act(() => root.render(React.createElement(C, { userId: 'u1', pattern: null, onHabits: () => opened.push('habits'), onExplore() {}, onLog: (k) => logged.push(k), onClose: () => closed++, ...p }))); };
const entry = (id) => JSON.parse(localStorage.getItem(M.KEY)).habits.find((h) => h.id === id).entries[M.today()];
const count = () => $('section[aria-label=Habits] h2').textContent;

await test('a tick saves the habit with its time; a second tap takes it back', async () => {
  seed(); await mount(M.Today); assert.equal(count(), 'Habits0 of 2');
  await click('Stretch'); assert.equal(entry('a').status, 'Full'); assert.equal(entry('a').events.length, 1); assert.ok(Date.now() - Date.parse(entry('a').events[0].at) < 60000);
  assert.equal(count(), 'Habits1 of 2'); assert.equal(button('Stretch').getAttribute('aria-pressed'), 'true');
  await click('Stretch'); assert.equal(entry('a'), undefined); assert.equal(count(), 'Habits0 of 2');
});
await test('a tap with a note is not removed by a second tap; it opens', async () => {
  await click('Stretch'); await click('More for Stretch'); await type($('section[aria-label=Habits] input'), 'after work'); await click('More for Stretch');
  await click('Stretch'); assert.equal(entry('a').events[0].note, 'after work'); assert.equal($('section[aria-label=Habits] input').value, 'after work');
  await click('Did it again'); assert.equal(entry('a').events.length, 2); assert.match(document.body.textContent, /2 times/);
});
await test('breaking: a tick means held off and makes up no craving; a real craving gets the answer', async () => {
  await click('Phone in bed'); assert.equal(entry('b').status, 'Resisted'); assert.equal(entry('b').events, undefined); await click('Phone in bed'); assert.equal(entry('b'), undefined);
  await click('More for Phone in bed'); await click('Craving now'); assert.equal(M.markOf({ kind: 'breaking', entries: { [M.today()]: entry('b') } }, M.today()), 'logged'); assert.equal(count(), 'Habits1 of 2');
  await click('Phone in bed'); assert.equal(entry('b').events[0].outcome, 'held'); assert.equal(count(), 'Habits2 of 2');
  await click('Phone in bed'); assert.equal(entry('b').events.length, 1, 'the craving stays'); assert.equal(entry('b').events[0].outcome, undefined);
  await click('Gave in'); assert.equal(entry('b').status, 'Lapse'); assert.match(document.body.textContent, /Gave in/); assert.doesNotMatch(document.body.textContent, /fail/i);
});
await test('no habits yet: one button to the Habits tab', async () => {
  localStorage.setItem(M.KEY, JSON.stringify({ ...M.initial, habits: [] })); await mount(M.Today); await click('+ Add your first habit'); assert.deepEqual(opened, ['habits']);
});
await test('Add: a new thing is counted once, with a note and Undo; the rest opens the log', async () => {
  await mount(M.AddSheet); await click('I tried something new'); await type($('input'), 'new route'); assert.deepEqual(M.readBudget().map((t) => t.note), ['new route']);
  await click('Undo'); assert.equal(M.readBudget().length, 0); assert.equal(closed, 1);
  await mount(M.AddSheet, { start: true }); assert.equal(M.readBudget().length, 1); assert.match($('[role=status]').textContent, /1 new thing this month/); await click('Undo');
  await mount(M.AddSheet); await click('Something I was told'); assert.deepEqual(logged, ['Claim accepted']);
});
await test('a budget of another account is left alone', async () => {
  localStorage.setItem(M.META, JSON.stringify({ user: 'someone' })); await mount(M.AddSheet, { start: true }); assert.equal(M.readBudget().length, 0); assert.equal(button('I tried something new'), undefined);
});
await act(() => root.unmount());
