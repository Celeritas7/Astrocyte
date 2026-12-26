import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
dom.window.scrollTo = () => {}; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/review'; export { BUDGET_KEY, setTarget } from './src/lib/budget'; export { META } from './src/lib/sync'; export { KEY, dayKey } from './src/lib/habits'; export { MonthReview } from './src/screens/MonthReview';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.review-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external' });
const M = await import('./.review-test.mjs'); await unlink('tests/.review-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const e = (status, note = '', events) => ({ status, early: '', note, ...(events ? { events } : {}) });
const habit = (id, kind, entries, more = {}) => ({ id, name: id, alias: 'R', kind, issue: '', trigger: '', action: '', suggestion: '', office: false, entries, ...more });
const D = (n, m = '2027-01') => `${m}-${String(n).padStart(2, '0')}`;
const many = (days, s, m) => Object.fromEntries(days.map((n) => [D(n, m), e(s)]));

// January 2027 starts on a Friday: weekends are 2, 3, 9, 10, 16, 17, 23, 24, 30, 31.
await test('building: done, partial, missed, rest and not logged add up, split by weekend', () => {
  const r = M.reviewHabit(habit('w', 'making', { ...many([1, 2, 3, 4], 'Full'), ...many([5], 'Partial'), ...many([6], 'Missed'), ...many([7], 'Rest') }), '2027-01', '2027-02-10');
  assert.deepEqual(r.all, { done: 5, of: 30 }); assert.deepEqual([r.partial, r.missed, r.rest, r.blank], [1, 1, 1, 24]);
  assert.deepEqual(r.weekend, { done: 2, of: 10 }); assert.deepEqual(r.weekday, { done: 3, of: 20 }); assert.equal(r.days.length, 31);
});
await test('it counts from the first record; a blank today and the future do not count', () => {
  const h = habit('w', 'making', many([10, 11], 'Full')); let r = M.reviewHabit(h, '2027-01', D(14));
  assert.deepEqual(r.all, { done: 2, of: 4 }); assert.equal(r.days[8].mark, null); assert.equal(r.days[14].mark, null);
  r = M.reviewHabit({ ...h, entries: { ...h.entries, [D(14)]: e('Full') } }, '2027-01', D(14)); assert.deepEqual(r.all, { done: 3, of: 5 });
});
await test('a weekdays-only plan leaves blank weekends out, but counts one that was done', () => {
  const plan = { start: '', duration: 28, weekdaysOnly: true }, h = habit('w', 'making', many([1, 2], 'Full'), { plan });
  assert.deepEqual(M.reviewHabit(h, '2027-01', '2027-02-10').all, { done: 2, of: 22 });
});
await test('breaking: held off out of days with an outcome; a craving alone is not one', () => {
  const tap = (o) => [{ id: 'x' + o, at: '2027-01-04T03:00:00Z', kind: 'craving', ...(o ? { outcome: o } : {}) }];
  const r = M.reviewHabit(habit('s', 'breaking', { [D(1)]: e('Resisted'), [D(2)]: e('Replacement used'), [D(3)]: e('Lapse', '', tap('gave')), [D(4)]: e('', '', tap()) }), '2027-01', D(6));
  assert.deepEqual(r.all, { done: 2, of: 3 }); assert.deepEqual([r.lapse, r.blank, r.cravings], [1, 2, 2]);
});
await test('a running month is compared with the same days of the month before', () => {
  const h = habit('w', 'making', { ...many([1, 2, 20, 21, 22], 'Full', '2026-12'), ...many([1, 2, 3], 'Full') });
  const b = [{ id: 'a', day: '2026-12-02', at: '2026-12-02T03:00:00Z' }, { id: 'b', day: '2026-12-25', at: '2026-12-25T03:00:00Z' }];
  let v = M.monthReview([h], b, '2027-01', D(5)); assert.equal(v.upTo, 5); assert.deepEqual(v.habits[0].before.all, { done: 2, of: 5 }); assert.equal(v.budget.before, 1);
  v = M.monthReview([h], b, '2027-01', '2027-02-01'); assert.equal(v.upTo, null); assert.deepEqual(v.habits[0].before.all, { done: 5, of: 31 }); assert.equal(v.budget.before, 2);
});
await test('habits without a record in either month are left out; months start at the first record', () => {
  const old = habit('old', 'making', many([1], 'Full', '2026-06')), v = M.monthReview([old, habit('new', 'making', {})], [], '2027-01', D(5));
  assert.equal(v.habits.length, 0); assert.equal(v.recorded, 0); assert.equal(M.firstMonth([old], [], D(5)), '2026-06'); assert.equal(M.firstMonth([], [], D(5)), '2027-01');
  assert.equal(M.openingMonth('2026-06', D(2)), '2026-12'); assert.equal(M.openingMonth('2027-01', D(2)), '2027-01'); assert.equal(M.openingMonth('2026-06', D(4)), '2027-01');
});
await test('a weekly idea is marked; notes of days and taps come in order', () => {
  assert.ok(M.reviewHabit(habit('idea-offline', 'making', many([3], 'Full')), '2027-01', D(9)).weekly);
  const h = habit('w', 'making', { [D(5)]: e('Full', 'later'), [D(4)]: e('Full', '', [{ id: '1', at: '2027-01-04T03:00:00Z', kind: 'done', note: 'tap' }]), [D(3, '2026-12')]: e('Full', 'other month') });
  assert.deepEqual(M.monthReview([h], [], '2027-01', D(9)).notes.map((n) => n.text), ['tap', 'later']);
});

let root; const show = async (p) => { if (root) await act(() => root.unmount()); root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(M.MonthReview, { onBack() {}, ...p }))); };
const body = () => document.body.textContent;
await test('the page shows it, changes nothing that is saved, and hides another account\'s budget', async () => {
  const now = M.dayKey(); await show({}); assert.match(body(), /Nothing recorded/);
  localStorage.setItem(M.KEY, JSON.stringify({ habits: [habit('Walk', 'making', { [now]: e('Full', 'by the river') })] })); localStorage.setItem(M.BUDGET_KEY, JSON.stringify([{ id: 'a', day: now, at: new Date().toISOString(), note: 'new soup' }]));
  const before = JSON.stringify(localStorage); await show({});
  // In the first days of a month it can open on the one before only if that has a record; here it has none.
  for (const t of ['Walk', '1 of 1 days', 'by the river', 'new soup']) assert.ok(body().includes(t), t);
  assert.doesNotMatch(body(), /fail|streak|score|bad/i); assert.equal(JSON.stringify(localStorage), before);
  localStorage.setItem(M.META, JSON.stringify({ user: 'someone', cursor: null, base: {} })); await show({ userId: 'me' }); assert.ok(!body().includes('new soup'));
});
process.exit(0);
