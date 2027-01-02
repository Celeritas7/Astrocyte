import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import { days, jst, stay } from './fake-stays.mjs';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
dom.window.scrollTo = () => {}; globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/words'; export { analyse, toFlag, claim } from './src/lib/autopilot'; export { novelty } from './src/lib/novelty'; export { summarise } from './src/lib/days'; export { Mirror } from './src/screens/Mirror'; export { FlagDetail } from './src/screens/FlagDetail'; export { NotRightSheet } from './src/components/NotRightSheet';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.words-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external' });
const W = await import('./.words-test.mjs'); await unlink('tests/.words-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const body = () => document.body.textContent, buttons = () => [...document.querySelectorAll('button')];
let root; const show = async (C, p) => { if (root) await act(() => root.unmount()); root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(C, p))); };

const FRI = '2026-11-20', now = Date.parse(jst(FRI, '23:30'));
const line = (...v) => v.map((value, i) => ({ day: `2026-11-${String(7 + i).padStart(2, '0')}`, value })); // starts on Sat 7

await test('every kind of claim reads as plain words, and an unknown one is left as it is', () => {
  assert.equal(W.sayClaim('Same stops, same window, 4 of 5 days', 'Left 18:10 · Office → My flat', true), 'Same way home, 4 of 5 days');
  assert.equal(W.sayClaim('Same stops, same window, 4 of 5 days'), 'Same way, 4 of 5 days');
  assert.equal(W.sayClaim('Same stops, same window, 4 of 5 days', 'Left 18:10 · Office → Home'), 'Same way home, 4 of 5 days');
  assert.equal(W.sayClaim('Same stops, same window, 4 of 5 days', 'Left 08:10 · Home → Office'), 'Same way to Office, 4 of 5 days');
  assert.equal(W.sayClaim('Same place, same window, 8 of 14 days', 'Arrived 12:05 · Cafe'), 'Cafe, 8 of 14 days');
  assert.equal(W.sayClaim('Office → Home, same window, 5 of 7 days'), 'Office to Home, 5 of 7 days');
  assert.equal(W.sayClaim('Same place, same window, 1 of 1 day'), 'Same place, 1 of 1 day');
  assert.equal(W.sayClaim('Something older'), 'Something older');
  assert.deepEqual(W.saySummary('Left 18:10–18:25 · A → B'), ['Left between 18:10 and 18:25', 'A → B']);
  assert.deepEqual(W.saySummary('Arrived 19:00 · Gym'), ['Arrived at 19:00']);
  assert.deepEqual(W.saySummary('Left 18:10 · short stops not compared'), ['Left at 18:10', 'Short stops on the way are not compared']);
  assert.deepEqual(W.saySummary(), []);
  assert.deepEqual(['other stops', 'no data', 'same stops, left 20:30', 'left 20:30', 'not in this window'].map(W.sayDay), ['Another way', 'Nothing recorded', 'The same, but left at 20:30', 'The same, but left at 20:30', 'Not at that time']);
});
await test('what the app really writes is understood by the plain wording', () => {
  const f = W.toFlag(W.analyse(days(FRI, 28, () => ({})), now));
  assert.match(W.sayClaim(f.claim, f.summary), /^Same way home, \d of \d days$/); assert.match(W.saySummary(f.summary)[0], /^Left (between|at) /);
});
await test('out of the usual: one sentence, never about today', () => {
  assert.equal(W.unusual(line(null, null, .2, .9)).text, 'Too few days recorded to compare yet.');
  assert.deepEqual(W.unusual(line(.1, 0, .2, .1, 1)), { text: 'Every day looked much like the days before it.', top: [] }, 'today is high, but it is not over');
  assert.deepEqual(W.unusual(line(.1, .1, .1, .1, .7, .1, 0)), { text: 'Wednesday 11 November was the least like your usual days.', top: ['2026-11-11'] });
  assert.deepEqual(W.unusual(line(.8, .7, .1, .1, .1, 0)), { text: 'The weekend of 7 November was the least like your usual days.', top: ['2026-11-07', '2026-11-08'] });
  assert.match(W.unusual(line(.1, .9, .8, .1, 0)).text, /^Sunday 8 November/, 'Sunday and Monday are not a weekend');
  const many = W.unusual(line(.6, .7, .8, .9, .1, 0)); assert.equal(many.text, '4 of 5 days were mostly out of the usual.'); assert.equal(many.top.length, 4);
});
await test('recording: an open stay or a recent one, otherwise the last day', () => {
  const shut = [stay(FRI, '9:00', '18:00', 'office')];
  assert.equal(W.recording([], null), 'Nothing yet'); assert.equal(W.recording([stay(FRI, '9:00', null, 'office')], now), 'Recording');
  assert.equal(W.recording(shut, now), 'Recording'); assert.equal(W.recording(shut, now + 2 * 864e5), 'Last on 20 Nov');
});
const noop = () => {}, on = Object.fromEntries(['onFlag', 'onRight', 'onWrong', 'onRecord', 'onDays', 'onReview', 'onPatterns', 'onLocation', 'onAccount'].map((k) => [k, noop]));
await test('Mirror shows the record, asks once, and has no sample data', async () => {
  const stays = days(FRI, 28, () => ({})), reading = W.analyse(stays, now), flag = W.toFlag(reading);
  const item = { id: 'x', dim: 'F1', pattern: flag.id, claim: flag.claim, confidence: .8, first: FRI, last: FRI };
  let right = 0;
  const p = { ...on, flag, item, record: [item], reading, novelty: W.novelty(stays, now, now), stays: { stays, at: now, loading: false }, days: W.summarise(stays, '2026-10-24', FRI, now), onRight: () => right++ };
  await show(W.Mirror, p);
  for (const t of ['Same way home', 'Left ', 'Out of the usual', 'What Astrocyte noticed', '1 without your answer', 'Location', 'Recording', 'Account']) assert.ok(body().includes(t), t);
  assert.doesNotMatch(body(), /sample|F1|flag|confidence|novelty|bad|should/i);
  await act(() => buttons().find((b) => b.textContent === 'That is right').click()); assert.equal(right, 1);
  await show(W.Mirror, { ...p, item: { ...item, said: 'wrong' } });
  assert.ok(body().includes('You said: not right')); assert.ok(!buttons().some((b) => b.textContent === 'That is right'));
});
await test('Mirror without any location says so, and everything else still opens', async () => {
  await show(W.Mirror, { ...on, flag: null, item: null, record: [], reading: null, novelty: null, stays: { stays: [], at: null, loading: false }, days: [] });
  assert.equal(body().split('No location yet.').length, 3); assert.ok(body().includes('Nothing yet')); assert.equal(buttons().length, 6);
});
await test('Not right saves the same reasons as before, or none', async () => {
  const saved = []; const p = { claim: 'Same way home, 4 of 5 days', onClose: noop, onSave: (a) => saved.push(a) };
  await show(W.NotRightSheet, p);
  await act(() => buttons().find((b) => b.textContent === 'I had planned it').click()); await act(() => buttons().find((b) => b.textContent === 'Save').click());
  await show(W.NotRightSheet, p); await act(() => buttons().find((b) => b.textContent === 'Save').click());
  assert.deepEqual(saved, [{ ground: 'Plan predates it', text: undefined }, { ground: undefined, text: undefined }]);
});
process.exit(0);
