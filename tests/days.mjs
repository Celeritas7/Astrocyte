import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { addDays, days, jst, stay, workday } from './fake-stays.mjs';
await build({ stdin: { contents: `export * from './src/lib/days'; export * from './src/lib/daysSync'; export { novelty } from './src/lib/novelty';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.days-test.mjs', bundle: true, platform: 'node', format: 'esm', external: ['react'] });
const D = await import('./.days-test.mjs');
await unlink('tests/.days-test.mjs');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const FRI = '2026-11-20', THU = '2026-11-19', night = Date.parse(jst(FRI, '23:59'));
const same = (last, n) => Array.from({ length: n }, (_, i) => addDays(last, i - n + 1)).flatMap((d) => workday(d));
const without = (stays, day) => stays.filter((s) => !(s.since >= jst(day, '0:00') && s.since < jst(day, '24:00')));
const sum = (stays, day) => D.summarise(stays, day, day, night)[0];

// A pretend server: returns fresh copies with the JSON keys in another order, like Postgres.
const server = (stays) => {
  const rows = new Map(), s = { rows, all: stays, asked: [], sent: 0, down: false, limit: Infinity,
    saved: async () => { if (s.down) throw Error('offline'); return [...rows.values()].map((r) => Object.fromEntries(Object.entries(structuredClone(r)).reverse())); },
    stays: async (since) => { s.asked.push(since); return s.all.filter((x) => !since || x.since >= since); },
    save: async (list) => { for (const d of list) { if (rows.size >= s.limit) throw Error('lost'); rows.set(d.day, structuredClone(d)); s.sent++; } } };
  return s;
};

await test('normal day: hours per named place, novelty and what F1 saw', () => {
  const d = sum(same(FRI, 40), THU);
  assert.deepEqual(Object.keys(d).sort(), ['claim', 'day', 'f1', 'novelty', 'places', 'recorded']);
  assert.deepEqual(d.places.map((p) => [p.n, p.m]), [['Home', 490 + 315], ['Office', 550], ['Corner shop', 10]]);
  assert.equal(d.novelty, 0); assert.equal(d.f1, 1); assert.match(d.claim, /^Same stops, same window, 7 of 7 days$/);
  assert.ok(!/lat|lng|coord/i.test(JSON.stringify(d)));
});
await test('gap day: kept as a day without a reading, not as a quiet day', () => {
  const stays = without(same(FRI, 40), '2026-11-17');
  const d = sum(stays, '2026-11-17');
  assert.equal(d.novelty, null); assert.equal(d.recorded, 0); assert.deepEqual(d.places, []);
  assert.equal(sum(stays, THU).novelty, 0, 'the days after it are not affected');
});
await test('first-visit place: on its first day only, and only after 14 days of records', () => {
  const plan = (d) => ({ via: d === '2026-10-14' ? ['gym'] : d === '2026-11-11' || d === '2026-11-18' ? ['book'] : ['shop'] });
  const all = D.summarise(days(FRI, 40, plan), addDays(FRI, -39), FRI, night);
  assert.deepEqual([...D.firstVisits(all)], [['2026-11-11', ['Book shop']]]);
  // The same place saved again under a new id is not new, nor is a stop without a name.
  const moved = all.map((d) => (d.day === THU ? { ...d, places: [...d.places, { k: 'p:other', n: 'corner shop ', m: 20 }] } : d));
  assert.equal(D.firstVisits(moved).size, 1);
  assert.deepEqual(D.summarise([stay(FRI, '9:00', '12:00', null)], FRI, FRI, night)[0].places, []);
  assert.equal(D.firstVisits([]).size, 0);
});
await test('one-time backfill starts at the oldest stay and stops at yesterday', async () => {
  const s = server(same(FRI, 75)); const { days: out } = await D.syncDays(s, night);
  assert.deepEqual(s.asked, [null]); assert.equal(out.length, 74); assert.equal(out[0].day, addDays(FRI, -74)); assert.equal(out.at(-1).day, THU);
  await D.syncDays(s, night); assert.equal(s.sent, 74, 'nothing is sent twice');
  assert.equal(s.asked[1], jst(addDays(THU, -29 - 31), '0:00'), 'afterwards only recent stays are read');
});
await test('a backfilled day equals the same day saved later on', async () => {
  const stays = days(FRI, 75, (d, i) => ({ via: [['shop'], [], ['gym'], ['cafe']][i % 4], leave: `${17 + (i % 3)}:10` }));
  const a = server(stays); await D.syncDays(a, night);
  const b = server(stays);
  for (let i = 40; i >= 0; i--) await D.syncDays({ ...b, stays: async (since) => stays.filter((x) => (!since || x.since >= since) && x.since <= jst(addDays(FRI, -i), '23:59')) }, night - i * 864e5);
  assert.deepEqual([...b.rows.values()].sort((x, y) => (x.day < y.day ? -1 : 1)), [...a.rows.values()]);
  assert.equal(a.rows.get(THU).novelty, D.novelty(stays, night, night).days.at(-2).value, 'the same number Today shows');
});
await test('an interrupted backfill, or weeks away, continues where it stopped', async () => {
  const s = server(same(FRI, 120)); s.limit = 20; await assert.rejects(D.syncDays(s, night)); assert.equal(s.rows.size, 20);
  s.limit = Infinity; assert.equal((await D.syncDays(s, night)).days.length, 119);
});
await test('recordings that arrive late fill the gap; memory is never emptied', async () => {
  const full = same(FRI, 60), s = server(without(full, '2026-11-12')); await D.syncDays(s, night);
  assert.equal(s.rows.get('2026-11-12').novelty, null);
  s.all = full; await D.syncDays(s, night); assert.equal(s.rows.get('2026-11-12').novelty, 0);
  s.all = without(full, '2026-11-12'); await D.syncDays(s, night); assert.equal(s.rows.get('2026-11-12').novelty, 0);
});
await test('no stays, or offline: nothing is written', async () => {
  const s = server([]); assert.deepEqual((await D.syncDays(s, night)).days, []); assert.equal(s.sent, 0);
  s.down = true; await assert.rejects(D.syncDays(s, night));
});
await test('months: Monday first, places by days then time', () => {
  assert.equal(D.monthDays('2026-11').blanks, 6); assert.equal(D.monthDays('2026-11').days.length, 30); assert.equal(D.monthDays('2028-02').days.length, 29);
  assert.equal(D.addMonths('2026-12', 1), '2027-01'); assert.equal(D.addMonths('2026-01', -1), '2025-12');
  const t = D.topPlaces(D.summarise(days(FRI, 14, () => ({})), addDays(FRI, -13), FRI, night));
  assert.deepEqual(t.map((p) => [p.name, p.days]), [['Home', 14], ['Office', 10], ['Corner shop', 10]]);
});
await test('one-time recompute: overwrites each saved day, doubles none, lists what changed', async () => {
  const CUT = '2026-11-12', full = [...same(FRI, 60).map((x) => ({ ...x, device: 'a' })), { ...stay(CUT, '20:00', '20:06', 'cafe'), device: 'b' }];
  const s = server(full); await D.syncDays(s, night);
  const right = new Map(structuredClone([...s.rows]));
  // As the old version saved it: the evening after the short stay is missing.
  const old = s.rows.get(CUT); s.rows.set(CUT, { ...old, recorded: old.recorded - 230, novelty: 0.09 }); s.sent = 0;
  const r = await D.syncDays(s, night, true);
  assert.deepEqual(r.changed.map((c) => [c.day, c.after.recorded - c.before.recorded, c.before.novelty]), [[CUT, 230, 0.09]]);
  assert.equal(s.sent, 59, 'every saved day is written once'); assert.equal(s.rows.size, 59); assert.equal(r.days.length, 59);
  assert.deepEqual(new Map(s.rows), right);
  assert.deepEqual((await D.syncDays(s, night, true)).changed, [], 'a second run changes nothing');
});
await test('recompute: a recorded day whose stays are gone is kept', async () => {
  const full = same(FRI, 60), s = server(full); await D.syncDays(s, night);
  s.all = without(full, '2026-10-20'); await D.syncDays(s, night, true); assert.ok(s.rows.get('2026-10-20').recorded > 0);
  s.all = []; assert.equal((await D.syncDays(s, night, true)).days.length, 59);
});
