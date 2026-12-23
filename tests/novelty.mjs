import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { addDays, days, jst, stay, workday } from './fake-stays.mjs';
await build({ entryPoints: ['src/lib/novelty.ts'], outfile: 'tests/.novelty-test.mjs', bundle: true, platform: 'node', format: 'esm' });
const N = await import('./.novelty-test.mjs');
await unlink('tests/.novelty-test.mjs');
const test = (name, fn) => { fn(); console.log('PASS:', name); };
const FRI = '2026-11-20', night = Date.parse(jst(FRI, '23:59'));
const read = (stays, now = night, at = now) => N.novelty(stays, at, now);
/** The same day every day, `last` replaced by `then`. */
const same = (n, then = workday(FRI)) => [...Array.from({ length: n }, (_, i) => addDays(FRI, i - n)).flatMap((d) => workday(d)), ...then];

test('repeat day: the same places at the same times read 0', () => {
  const r = read(same(27));
  assert.equal(r.today.value, 0); assert.equal(r.today.base, 14); assert.equal(r.median, 0);
  assert.deepEqual(r.days.map((d) => d.value), Array(14).fill(0)); assert.equal(r.days.at(-1).day, FRI);
  assert.equal(read(same(27, workday(FRI, { leave: '18:30', out: '7:50' }))).today.value, 0, '20 minutes off is still the same');
});
test('normal day: weeks with weekends and small changes read low, not 0', () => {
  const vias = [['shop'], [], ['cafe'], ['shop'], ['gym']];
  const r = read(days(FRI, 28, (d, i) => ({ via: vias[i % 5], leave: ['18:02', '18:40', '19:20', '18:11', '20:00'][i % 5] })));
  assert.ok(r.today.value > 0.05 && r.today.value < 0.4, String(r.today.value)); assert.ok(r.days.every((d) => d.value != null));
});
test('a day somewhere else reads high, half a day in between', () => {
  const out = read(same(20, [stay(FRI, '6:00', '15:00', 'park'), stay(FRI, '15:30', '23:59', 'gym')])).today.value;
  assert.equal(out, 1);
  // Office until 15:00 as usual, then the park until midnight.
  const half = read(same(20, [stay(FRI, '6:00', '8:10', 'home'), stay(FRI, '9:00', '15:00', 'office'), stay(FRI, '15:00', '23:59', 'park')])).today.value;
  assert.ok(half > 0.45 && half < 0.6, String(half));
});
test('missing day: no reading, never a low number, and not compared with later', () => {
  const gone = '2026-11-17';
  const r = read(same(27).filter((s) => !(s.since >= jst(gone, '0:00') && s.since < jst(gone, '24:00'))));
  const day = r.days.find((d) => d.day === gone);
  assert.deepEqual([day.value, day.why, day.recorded], [null, 'recordings', 0]);
  assert.equal(r.today.value, 0); assert.equal(r.today.base, 13);
  const now = read(same(27, []));
  assert.equal(now.today.value, null); assert.equal(now.last.label, 'Thu 19');
  assert.equal(N.whyNot(now.today), 'Nothing recorded since 06:00. A reading needs 9 h.');
});
test('a day with only an evening recorded has no reading', () => {
  const r = read(same(20, [stay(FRI, '19:40', '23:59', 'home')])).today;
  assert.deepEqual([r.value, r.recorded], [null, 260]); assert.equal(N.whyNot(r), '4 h 20 min recorded since 06:00. A reading needs 9 h.');
});
test('hours without a recording don\'t change the number', () => {
  assert.equal(read(same(20, [stay(FRI, '6:00', '8:10', 'home'), stay(FRI, '9:00', '18:10', 'office')])).today.value, 0);
});
test('a stay that was never closed does not pass for a day at home', () => {
  const stays = [...same(20, []).filter((s) => s.since < jst('2026-11-18', '18:00')), stay('2026-11-18', '18:45', null, 'home')];
  const r = read(stays);
  assert.equal(r.days.find((d) => d.day === '2026-11-19').value, null); assert.equal(r.today.value, null);
});
test('today so far: needs half the time so far, at least 4 hours', () => {
  const at = (t, rows) => read(same(20, rows), Date.parse(jst(FRI, t))).today;
  const am = [stay(FRI, '0:00', '8:10', 'home')];
  assert.deepEqual([at('9:30', am).value, at('9:30', am).needed], [null, 240]);
  assert.equal(at('14:00', [...am, stay(FRI, '9:00', null, 'office')]).value, 0);
});
test('fewer than 5 days to compare with: no reading, and it says so', () => {
  const r = read(same(4)); assert.equal(r.today.why, 'comparison'); assert.equal(N.whyNot(r.today), '4 of the 14 days before have enough recordings. A reading needs 5.');
  assert.equal(read(same(5)).today.value, 0); assert.equal(read([]).today.value, null);
});
test('an old saved copy does not pass yesterday off as today', () => {
  const r = read(same(20, []), Date.parse(jst(FRI, '12:00')), Date.parse(jst('2026-11-19', '22:00')));
  assert.equal(r.today.day, FRI); assert.equal(r.today.value, null); assert.equal(r.last.label, 'Thu 19');
});
test('unnamed stops are one place; wording stays neutral', () => {
  const u = (d) => [stay(d, '6:00', '23:59', null)];
  assert.equal(read([...Array.from({ length: 10 }, (_, i) => addDays(FRI, i - 10)).flatMap(u), ...u(FRI)]).today.value, 0);
  assert.doesNotMatch(N.whyNot(read([]).today), /should|bad|better|fail/i);
});
