import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true; dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
await build({ stdin: { contents: `export * from './src/lib/budget'; export * from './src/lib/sync'; export { KEY, dayKey } from './src/lib/habits'; export { Budget } from './src/screens/Budget'; export { Log } from './src/screens/Log';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.budget-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
const M = await import('./.budget-test.mjs'); await unlink('tests/.budget-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const t = (day, id = day, note) => ({ id, day, at: `${day}T03:00:00.000Z`, ...(note ? { note } : {}) });
const plain = (x) => JSON.parse(JSON.stringify(x));

await test('a number counts until it is changed; earlier months keep theirs; nothing carries over', () => {
  let l = M.setTarget([], '2027-01', 8, '2026-12-26');
  assert.equal(M.targetFor(l, '2026-12'), null); assert.equal(M.targetFor(l, '2027-06'), 8);
  l = M.setTarget(l, '2027-03', 5, '2027-03-02'); assert.deepEqual(['2027-02', '2027-03', '2027-04'].map((m) => M.targetFor(l, m)), [8, 5, 5]);
  l = [...l, t('2027-01-05'), t('2027-01-31'), t('2027-02-01')];
  assert.equal(M.monthView(l, '2027-02-10').left, 7); assert.equal(M.monthView(l, '2027-03-10').left, 5);
  assert.deepEqual(M.pastMonths(l, '2027-03-10').map((m) => [m.month, m.target, m.tried.length]), [['2027-02', 8, 1], ['2027-01', 8, 2]]);
  assert.equal(M.setTarget(l, '2027-03', 99, 'x').find((x) => x.month === '2027-03').n, M.MAX);
});
await test('before the start, pace, more than planned, last day', () => {
  let l = [...M.setTarget([], '2027-01', 8, '2026-12-26'), t('2026-12-27')], v = M.monthView(l, '2026-12-28');
  assert.deepEqual([v.target, v.next.month, v.tried.length], [null, '2027-01', 1]); assert.deepEqual(M.monthView(l, '2027-01-01').next, null);
  v = M.monthView(l, '2027-01-31'); assert.equal(v.from, 1); assert.ok(Math.abs(v.pace) < 1e-9); assert.match(v.note, /8 more left than an even pace, last day/);
  assert.equal(M.monthView(M.setTarget([], '2027-02', 4, '2027-02-10'), '2027-02-10').from, 10, 'a budget begun mid-month is paced from that day');
  l = [...l, ...Array.from({ length: 9 }, (_, i) => t(`2027-01-0${i + 1}`))]; v = M.monthView(l, '2027-01-10');
  assert.equal(v.left, 0); assert.match(v.note, /^1 more than planned, 21 days to go/);
  assert.doesNotMatch(v.note, /fail|miss|behind|wast/i);
});
await test('damaged items are left out', () => {
  assert.ok(M.isBudgetItem(t('2027-01-01')) && M.isBudgetItem(M.setTarget([], '2027-01', 3, '2027-01-01')[0]));
  for (const x of [null, 5, {}, { ...t('2027-01-01'), day: 'x' }, { ...t('2027-01-01'), at: 'x' }, { id: 'target|2027-01', month: '2027-01', n: 0, day: '2027-01-01' }, { id: 'a', month: '2027-01', n: 3, day: '2027-01-01' }]) assert.ok(!M.isBudgetItem(x));
});

// Two devices and a pretend server. `kinds` = what the table accepts.
const server = () => { const rows = new Map(); let c = Date.parse('2027-01-01T00:00:00Z'); const s = { rows, kinds: ['habit', 'entry', 'event', 'log', 'flag', 'budget'], tick: () => { c += 3600000; },
  pull: async (since) => structuredClone([...rows.values()].filter((r) => !since || Date.parse(r.updated_at) >= Date.parse(since))),
  push: async (list) => { if (list.some((r) => !s.kinds.includes(r.kind))) throw Object.assign(Error('check'), { code: '23514' }); c += 1000; for (const r of list) rows.set(`${r.kind}/${r.id}`, { ...plain(r), updated_at: new Date(c).toISOString() }); } }; return s; };
const real = globalThis.localStorage;
const device = () => { const m = new Map([[M.KEY, JSON.stringify({ habits: [{ id: 'w', name: 'Walk', alias: 'R', kind: 'making', issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} }] })]]);
  const on = (f) => { globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; return f(); };
  return { m, list: () => JSON.parse(m.get(M.BUDGET_KEY) ?? '[]'), change: (f) => on(() => M.changeBudget(f)), sync: (s) => on(() => M.syncOnce(s, 'me')) }; };
await test('two devices add up; edits and removals reach the other one', async () => {
  const s = server(), a = device(), b = device();
  a.change((l) => M.setTarget(M.add(l, t('2027-01-02', 'x', 'soup')), '2027-01', 8, '2027-01-01')); b.change((l) => M.add(l, t('2027-01-03', 'y')));
  await a.sync(s); await b.sync(s); await a.sync(s); assert.equal(a.list().length, 3); assert.deepEqual(a.list(), b.list());
  a.change((l) => M.edit(M.remove(l, 'y'), 'x', { note: 'ramen' })); await a.sync(s); await b.sync(s);
  assert.deepEqual(b.list(), a.list()); assert.equal(b.list().find((x) => x.id === 'x').note, 'ramen');
  const n = s.rows.size; await a.sync(s); await b.sync(s); assert.equal(s.rows.size, n);
});
await test('before R4: habits still sync, the budget waits, and is sent after R4', async () => {
  const s = server(), a = device(); s.kinds.pop(); a.change((l) => M.add(l, t('2027-01-02', 'x')));
  await assert.rejects(a.sync(s), M.BudgetNotSetUp); assert.ok(s.rows.has('habit/w')); assert.equal(a.list().length, 1);
  s.kinds.push('budget'); await a.sync(s); assert.ok(s.rows.has('budget/x'));
});
await test('a device updated from the version without a budget reads everything once', async () => {
  const s = server(), a = device(), b = device(); await b.sync(s); a.change((l) => M.add(l, t('2027-01-02', 'x'))); await a.sync(s); for (let i = 0; i < 5; i++) s.tick(); await b.sync(s);
  const c = device(); await c.sync(s); const meta = JSON.parse(c.m.get(M.META)); c.m.set(M.BUDGET_KEY, '[]'); delete meta.base['budget/x']; c.m.set(M.META, JSON.stringify({ ...meta, kinds: 2, cursor: '2028-01-01T00:00:00Z' }));
  await c.sync(s); assert.equal(c.list().length, 1); assert.ok(!s.rows.get('budget/x').deleted);
});
globalThis.localStorage = real;

let root; const show = async (C, p) => { if (root) await act(() => root.unmount()); root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(C, p))); };
const button = (s) => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(s) || b.getAttribute('aria-label') === s);
const click = async (s) => { assert.ok(button(s), s); await act(() => button(s).click()); };
const type = (el, v) => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
const now = M.dayKey(), saved = () => JSON.parse(localStorage.getItem(M.BUDGET_KEY) ?? '[]');
await test('set a number, log with a note, undo, correct, remove; kept after a reload', async () => {
  localStorage.setItem('astrocyte.budget', '[{"at":"10:00"}]');
  await show(M.Budget); assert.ok(!document.body.textContent.includes('Sample data')); assert.ok(!document.body.textContent.includes('Hanoi'));
  await click('One fewer'); await click('Start'); assert.equal(saved()[0].n, 7);
  await click('Tried something new'); await type(document.querySelector('[role=status] input'), 'new route'); assert.equal(saved().find((x) => x.at).note, 'new route');
  await click('Tried something new'); assert.equal(saved().length, 3); await click('Undo the last one'); assert.equal(saved().length, 2);
  await show(M.Budget); assert.ok(document.body.textContent.includes('new route'));
  await act(() => [...document.querySelectorAll('li button')].find((b) => b.textContent.includes('new route')).click());
  await type(document.querySelector('input[type=date]'), '2999-01-01'); assert.equal(saved().find((x) => x.at).day, now, 'no future day');
  await click('Change the number'); await click('One more'); await click('Save number'); assert.equal(saved().find((x) => x.month).n, 8);
  await click('Remove this one'); assert.equal(saved().length, 1);
});
await test('"Spend unit" in Log counts, and undo there takes it back', async () => {
  await show(M.Log); for (const b of ['Decision', 'Unfamiliar', 'Spend unit', 'Save']) await click(b); assert.equal(saved().filter((x) => x.at).length, 1);
  await click('undo'); assert.equal(saved().filter((x) => x.at).length, 0);
  for (const b of ['Decision', 'Familiar', 'No', 'Save']) await click(b); assert.equal(saved().filter((x) => x.at).length, 0);
});
await test('a budget synced with another account is not shown', async () => {
  localStorage.setItem(M.META, JSON.stringify({ user: 'someone', cursor: null, base: {} })); await show(M.Budget, { userId: 'me' });
  assert.ok(document.body.textContent.includes('different account')); assert.equal(button('Tried something new'), undefined);
});
process.exit(0);
