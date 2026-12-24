import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { addDays, days, jst } from './fake-stays.mjs';
await build({ stdin: { contents: `export * from './src/lib/flags'; export * from './src/lib/sync'; export { KEY } from './src/lib/habits'; export { analyse, toFlag } from './src/lib/autopilot';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.flags-test.mjs', bundle: true, platform: 'node', format: 'esm', external: ['react'] });
const M = await import('./.flags-test.mjs');
await unlink('tests/.flags-test.mjs');
globalThis.window = new EventTarget();
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const D = '2026-11-20', at = (n) => `2026-11-${n}T10:00:00.000Z`;
const flag = (id = 7, claim = 'Same stops, same window, 5 of 7 days') => ({ id, dim: 'F1', claim, summary: 'Left 18:04', confidence: 0.78 });
const plain = (x) => JSON.parse(JSON.stringify(x));

await test('a real F1 flag is recorded once, however often it is read', () => {
  const now = Date.parse(jst(D, '23:00')), f = M.toFlag(M.analyse(days(D, 21, () => ({})), now));
  let l = M.record([], f, D); const same = M.record(l, f, D);
  assert.equal(same, l, 'the same day changes nothing');
  l = M.record(l, { ...f, claim: 'later claim' }, addDays(D, 1));
  assert.equal(l.length, 1); assert.deepEqual([l[0].first, l[0].last, l[0].claim], [D, addDays(D, 1), 'later claim']);
  assert.ok(M.isFlagItem(plain(l[0]))); assert.deepEqual(Object.keys(l[0]).sort(), ["claim", "confidence", "dim", "first", "id", "last", "pattern", "summary"], "no coordinates");
});
await test('back within 14 days is the same flag, later or another pattern is a new one', () => {
  const l = M.record([], flag(), D);
  assert.equal(M.record(l, flag(), addDays(D, 14)).length, 1); assert.equal(M.record(l, flag(), addDays(D, 15)).length, 2); assert.equal(M.record(l, flag(8), D).length, 2);
});
await test('right, wrong and open are counted; an answer can be changed or taken back', () => {
  let l = [flag(1), flag(2), flag(3)].reduce((a, f) => M.record(a, f, D), []);
  const id = (p) => l.find((f) => f.pattern === p).id;
  l = M.answer(l, id(1), { said: 'right' }, at(20)); l = M.answer(l, id(2), { said: 'wrong', ground: 'Data gap', text: 'phone was off' }, at(20));
  assert.deepEqual(M.tally(l), { flags: 3, right: 1, wrong: 1, open: 1 });
  l = M.answer(l, id(2), { said: 'right' }, at(21)); assert.deepEqual(M.tally(l), { flags: 3, right: 2, wrong: 0, open: 1 }); assert.equal(l.find((f) => f.pattern === 2).ground, undefined);
  l = M.answer(l, id(2), null, at(22)); assert.deepEqual(M.tally(l), { flags: 3, right: 1, wrong: 0, open: 2 });
  assert.deepEqual(M.tally([]), { flags: 0, right: 0, wrong: 0, open: 0 });
});
await test('an answered flag keeps the wording that was answered', () => {
  let l = M.record([], flag(), D); l = M.answer(l, l[0].id, { said: 'right' }, at(20), flag(7, 'as shown'));
  l = M.record(l, flag(7, 'next day'), addDays(D, 1)); assert.deepEqual([l[0].claim, l[0].last, l[0].said], ['as shown', addDays(D, 1), 'right']);
});
await test('merging gives the same result in either order', () => {
  const a = M.record([], flag(), D)[0], b = M.record([], flag(7, 'other'), D)[0];
  const cases = [a, b, { ...a, said: 'right', saidAt: at(20) }, { ...a, said: 'wrong', saidAt: at(20), ground: 'Data gap' }, { ...b, saidAt: at(21) }, { ...b, last: addDays(D, 3) }];
  for (const x of cases) for (const y of cases) assert.deepEqual(M.mergeFlag(x, y), M.mergeFlag(y, x));
});

// A pretend server and devices. `ready` = R3 has been run.
const server = () => {
  const rows = new Map(); let t = Date.parse('2026-12-01T00:00:00Z');
  const s = { rows, ready: true, pushes: 0, tick: (m) => { t += m * 60000; }, flags: () => [...rows.values()].filter((r) => r.kind === 'flag' && !r.deleted).map((r) => r.data),
    pull: async (since) => structuredClone([...rows.values()].filter((r) => !since || Date.parse(r.updated_at) >= Date.parse(since))),
    push: async (list) => {
      if (!s.ready && list.some((r) => r.kind === 'flag')) throw Object.assign(Error('violates check constraint'), { code: '23514' });
      s.pushes++; t += 1000; for (const r of list) rows.set(`${r.kind}/${r.id}`, { ...plain(r), data: r.data && Object.fromEntries(Object.entries(plain(r.data)).reverse()), updated_at: new Date(t).toISOString() });
    } };
  return s;
};
const device = () => {
  const m = new Map(); m.set(M.KEY, JSON.stringify({ habits: [{ id: 'w', name: 'Walk', alias: 'R', kind: 'making', issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} }] }));
  const d = { m, list: () => JSON.parse(m.get(M.FLAGS_KEY) ?? '[]'), set: (l) => m.set(M.FLAGS_KEY, JSON.stringify(l)), see: (day, f = flag()) => d.set(M.record(d.list(), f, day)),
    say: (a, when) => d.set(M.answer(d.list(), d.list()[0].id, a, when)),
    sync: (s) => { globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; return M.syncOnce(s, 'me'); } };
  return d;
};
await test('an answer reaches the other device and seeing the flag again does not undo it', async () => {
  const s = server(), a = device(), b = device(); a.see(D); await a.sync(s); await b.sync(s);
  a.say({ said: 'right' }, at(21)); await a.sync(s);
  b.see(addDays(D, 1)); await b.sync(s); await a.sync(s);
  assert.equal(b.list()[0].said, 'right'); assert.equal(b.list()[0].last, addDays(D, 1)); assert.deepEqual(a.list(), b.list());
  b.say(null, at(22)); await b.sync(s); await a.sync(s); assert.equal(a.list()[0].said, undefined, 'taking it back travels too');
  const n = s.pushes; s.tick(60); await a.sync(s); await b.sync(s); assert.equal(s.pushes, n, 'nothing is sent twice');
});
await test('two devices that each started the same flag end with one', async () => {
  const s = server(), a = device(), b = device(); a.see(D); b.see(addDays(D, 1)); b.say({ said: 'wrong', ground: 'Data gap' }, at(21));
  await a.sync(s); await b.sync(s); await a.sync(s); await b.sync(s);
  for (const d of [a, b]) { assert.equal(d.list().length, 1); assert.deepEqual([d.list()[0].first, d.list()[0].said, d.list()[0].ground], [D, 'wrong', 'Data gap']); }
  const c = device(); await c.sync(s); assert.deepEqual(c.list(), a.list());
  const n = s.pushes; await a.sync(s); await b.sync(s); await a.sync(s); assert.equal(s.pushes, n, 'settles');
});
await test('before R3 is run, habits still sync and the flags wait', async () => {
  const s = server(), a = device(); s.ready = false; a.see(D);
  await assert.rejects(a.sync(s), M.FlagsNotSetUp); assert.ok(s.rows.has('habit/w')); assert.equal(a.list().length, 1);
  s.ready = true; await a.sync(s); assert.equal(s.flags().length, 1);
});
await test('a device that synced with the version before this one still gets every flag', async () => {
  const s = server(), a = device(), b = device(); a.see(D); await a.sync(s); await b.sync(s);
  // The old version moved its cursor past the flag rows and kept none of them.
  const { kinds, ...meta } = JSON.parse(b.m.get(M.META)); meta.base = Object.fromEntries(Object.entries(meta.base).filter(([k]) => !k.startsWith('flag/'))); b.m.set(M.META, JSON.stringify(meta)); b.m.delete(M.FLAGS_KEY);
  s.tick(600); await b.sync(s); assert.equal(b.list().length, 1); assert.equal(s.flags().length, 1);
});
await test('a flag row that cannot be read is ignored, not deleted', async () => {
  const s = server(); await s.push([{ kind: 'flag', id: 'odd', data: { claim: 5 }, deleted: false }]);
  const a = device(); await a.sync(s); await a.sync(s); assert.deepEqual(a.list(), []); assert.ok(!s.rows.get('flag/odd').deleted);
});
