import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/breaks'; export { BreakPattern } from './src/components/BreakPattern'; export { readBudget, BUDGET_KEY } from './src/lib/budget'; export { today } from './src/lib/habits'; export { META } from './src/lib/sync';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.breaks-test.mjs', bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' } });
const M = await import('./.breaks-test.mjs'); await unlink('tests/.breaks-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const empty = M.readBreaks(null), route = { kind: 'route', stops: ['Office', 'Home'], toHome: true }, days = (n, from = 1) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2027, 0, from + i)).toISOString().slice(0, 10));

await test('the same suggestion all day, a varied one over days, none again within 14 days', () => {
  let b = empty; const seen = [];
  for (const d of days(60)) { const i = M.pick(b, d, null); assert.deepEqual(M.pick(b, d, null), i); assert.ok(!seen.slice(-14).includes(i.id), d); seen.push(i.id); b = M.answer(b, d, i, 'done'); assert.equal(M.pick(b, d, null).id, i.id); }
  assert.ok(new Set(seen).size >= 18, `${new Set(seen).size} different`);
});
await test('weekday ones stay off the weekend', () => {
  for (const d of days(200)) { let b = empty; if (![0, 6].includes(new Date(`${d}T12:00:00`).getDay())) continue; for (let n = 0; n < 6; n++) { const i = M.pick(b, d, null); assert.ok(!i.weekday, d); b = M.another(b, d, i); } }
});
await test('another one goes through all of them, then starts again with the oldest', () => {
  let b = empty; const d = '2027-01-04', seen = [];
  for (let n = 0; n < M.BREAKS.length; n++) { const i = M.pick(b, d, null); seen.push(i.id); b = M.another(b, d, i); }
  assert.equal(new Set(seen).size, M.BREAKS.length); assert.equal(M.pick(b, d, null).id, seen[0]);
  b = M.another(b, d, M.pick(b, d, null)); assert.equal(M.pick(b, d, null).id, seen[1]);
});
await test('a repeated route comes first, then rests for three days', () => {
  let b = empty; const i = M.pick(b, '2027-01-04', route); assert.match(i.id, /^route-/); assert.match(i.text, /home/);
  assert.doesNotMatch(M.pick(M.another(b, '2027-01-04', i), '2027-01-04', route).id, /^route-/);
  b = M.answer(b, '2027-01-04', i, 'skip');
  assert.deepEqual(['05', '06', '07', '08'].map((d) => M.pick(b, `2027-01-${d}`, route).id.startsWith('route-')), [false, false, false, true]);
  assert.ok(M.routeBreaks({ kind: 'route', stops: ['Home', 'unnamed stop'] }).every((x) => x.text.includes('the usual place')));
  assert.ok(M.routeBreaks({ kind: 'place', stops: ['Cafe'] }).every((x) => x.text.includes('Cafe')));
});
await test('all switched off gives none; damaged data becomes defaults', () => {
  assert.equal(M.pick({ ...empty, off: M.BREAKS.map((i) => i.id) }, '2027-01-04', null), null);
  for (const x of [null, 5, [], { days: 3, own: 'x', off: 4 }, { days: { x: {}, '2027-01-01': 5 } }]) assert.deepEqual(M.readBreaks(x), empty);
  assert.deepEqual(M.readBreaks({ days: { '2027-01-01': { state: 'done' } } }).days['2027-01-01'], { turned: [] });
});

const $ = (s) => document.querySelector(s), button = (t) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).startsWith(t));
const click = (t) => act(async () => { button(t).click(); });
let root; const mount = async (userId = 'u1') => { if (root) await act(() => root.unmount()); root = createRoot($('#root')); await act(() => root.render(React.createElement(M.BreakPattern, { pattern: null, userId }))); };
const shown = () => $('section p').textContent, tried = () => M.readBudget();

await test('Done counts once in the budget; Undo takes it back; the answer is kept', async () => {
  await mount(); const first = shown(); await click('Another'); const second = shown(); assert.notEqual(second, first);
  await click('Done'); assert.deepEqual(tried().map((t) => [t.note, t.day]), [[second, M.today()]]); assert.match($('[role=status]').textContent, /That is 1 new thing this month/);
  await mount(); assert.equal(shown(), second); assert.equal(button('Done'), undefined); await click('Undo'); assert.equal(tried().length, 0); assert.equal(shown(), second);
});
await test('Not today adds nothing and blames nobody', async () => {
  await click('Not today'); assert.equal(tried().length, 0); assert.match($('[role=status]').textContent, /A new one comes tomorrow/); assert.doesNotMatch(document.body.textContent, /fail|miss|streak/i); await click('Undo');
});
await test('own suggestions and the switch', async () => {
  await click('Choose suggestions'); const el = $('input[aria-label="Your own suggestion"]');
  await act(() => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ' Juggle '); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
  await act(async () => $('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  assert.deepEqual(M.readBreaks().own.map((o) => o.text), ['Juggle']); await click('Remove Juggle'); assert.equal(M.readBreaks().own.length, 0);
  await act(async () => $('input[type=checkbox]').click()); assert.equal(M.readBreaks().on, false); assert.equal(button('Done'), undefined); await act(async () => $('input[type=checkbox]').click()); assert.ok(button('Done'));
});
await test('another account: no answers shown, and its budget is left alone', async () => {
  await mount('u2'); assert.equal($('#root').textContent, '');
  localStorage.setItem(M.META, JSON.stringify({ user: 'someone' })); await mount(); await click('Done'); assert.equal(tried().length, 0); assert.equal($('[role=status]').textContent, 'Done.');
});
await act(() => root.unmount());
