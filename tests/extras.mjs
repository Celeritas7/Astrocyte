import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
await build({ stdin: { contents: `export * from './src/lib/sync'; export * as A from './src/lib/around'; export * as P from './src/lib/prompts'; export * as B from './src/lib/breaks'; export { KEY } from './src/lib/habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.extras-test.mjs', bundle: true, platform: 'node', format: 'esm', external: ['react'] });
const M = await import('./.extras-test.mjs'); await unlink('tests/.extras-test.mjs'); const { A, P, B } = M;
globalThis.window = new EventTarget();
const T = '2027-01-10', OLD = ['habit', 'entry', 'event', 'log', 'flag', 'budget'], ALL = [...OLD, 'around', 'prompt', 'break'];
const shuffle = (v) => (Array.isArray(v) ? v.map(shuffle) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort().reverse().map(([k, x]) => [k, shuffle(x)])) : v);
const server = (kinds = ALL) => {
  const rows = new Map(); let t = Date.parse('2027-01-10T00:00:00Z');
  const s = { rows, kinds, pushes: 0, tick: () => { t += 3600000; }, live: (k) => [...rows.values()].filter((r) => !r.deleted && r.kind === k).map((r) => r.id),
    pull: async (since) => structuredClone([...rows.values()].filter((r) => !since || Date.parse(r.updated_at) >= Date.parse(since))),
    push: async (list) => { if (list.some((r) => !s.kinds.includes(r.kind))) throw Object.assign(Error('check'), { code: '23514' }); s.pushes++; t += 1000; for (const r of list) { assert.equal(r.deleted, r.data === null); rows.set(`${r.kind}/${r.id}`, { ...shuffle(JSON.parse(JSON.stringify(r))), updated_at: new Date(t).toISOString() }); } } };
  return s;
};
const device = (user = 'me') => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, use = () => { globalThis.localStorage = store; };
  return { m, sync: (s, u = user) => { use(); return M.syncOnce(s, u); },
    around: (f) => { use(); return f ? A.changeAround(f, user, T) : A.readAround().list; }, prompts: (f) => { use(); return f ? P.changePrompts(f, user) : P.readPrompts(); }, breaks: (f) => { use(); return f ? B.changeBreaks(f, user, T) : B.readBreaks(); } };
};
const fair = { id: 'f', added: T, title: 'Fair', date: '2027-01-20', link: 'https://example.org/f' }, course = { id: 'c', added: T, title: 'Course', deadline: '2027-01-15', say: 'going' };
const fill = (d) => {
  d.around((l) => [...l, fair, course]); d.prompts((p) => ({ around: { ...p.around, near: 'Sample Station', interests: ['Games', 'Courses'] }, own: [{ id: 'z', title: 'Z', text: 'one' }, { id: 'a', title: 'A', text: 'two' }] }));
  d.breaks((b) => B.answer({ ...b, off: ['dark', 'cook'], own: [{ id: 'o', text: 'Juggle' }] }, T, { id: 'hand', text: 'Other hand' }, 'done'));
};
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };

await test('a new phone gets all three lists back; nothing is sent twice', async () => {
  const s = server(), a = device(); fill(a); await a.sync(s);
  const b = device(); await b.sync(s);
  assert.deepEqual(b.around(), a.around()); assert.deepEqual(b.prompts(), a.prompts()); assert.deepEqual(b.breaks(), a.breaks()); assert.equal(b.around().length, 2); assert.equal(b.breaks().days[T].state, 'done');
  const n = s.pushes; let fired = 0; const on = () => fired++; window.addEventListener(M.SYNCED, on);
  await a.sync(s); await b.sync(s); s.tick(); await a.sync(s); window.removeEventListener(M.SYNCED, on); assert.equal(s.pushes, n); assert.equal(fired, 0, 'quiet syncs redraw nothing');
});
await test('additions on two devices add up; edits, removals and switches travel', async () => {
  const s = server(), a = device(), b = device(); fill(a); await a.sync(s); await b.sync(s);
  a.around((l) => [...l, { id: 'x', added: T, title: 'X' }]); b.around((l) => [...l.filter((i) => i.id !== 'f'), { id: 'y', added: T, title: 'Y' }].map((i) => (i.id === 'c' ? { ...i, applied: true } : i)));
  b.prompts((p) => ({ ...p, own: p.own.slice(0, 1) })); b.breaks((x) => ({ ...B.undo(x, T), on: false, off: ['cook'], own: [] }));
  await a.sync(s); await b.sync(s); await a.sync(s);
  assert.deepEqual(a.around().map((i) => i.id).sort(), ['c', 'x', 'y']); assert.deepEqual(b.around().map((i) => i.id).sort(), ['c', 'x', 'y']); assert.equal(a.around().find((i) => i.id === 'c').applied, true);
  assert.deepEqual(a.prompts().own.map((o) => o.id), ['z']); const k = a.breaks(); assert.deepEqual([k.on, k.off, k.own, k.days], [false, ['cook'], [], {}]);
  assert.ok([...s.rows.values()].filter((r) => r.deleted).every((r) => r.data === null), 'removed items leave no content behind');
});
await test('untouched settings on a new device never replace real ones', async () => {
  const s = server(), b = device(); await b.sync(s); assert.equal(s.rows.size, 0, 'nothing to send from an empty device');
  const a = device(); fill(a); await a.sync(s); await b.sync(s); assert.equal(b.prompts().around.near, 'Sample Station');
});
await test('before the SQL: the rest syncs, the lists stay, and they follow once it has been run', async () => {
  const s = server([...OLD]), a = device(); fill(a); a.m.set(M.KEY, JSON.stringify({ habits: [{ id: 'w', name: 'Walk', alias: 'R', kind: 'making', issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} }] }));
  await assert.rejects(a.sync(s), M.ExtrasNotSetUp); assert.deepEqual(s.live('habit'), ['w']); assert.equal(a.around().length, 2); await assert.rejects(a.sync(s), M.ExtrasNotSetUp); assert.equal(a.around().length, 2);
  s.kinds = ALL; await a.sync(s); assert.equal(s.live('around').length, 2); assert.ok(s.live('prompt').includes('settings'));
});
await test('a list lost or damaged on the device comes back; an emptied one stays empty', async () => {
  const s = server(), a = device(); fill(a); await a.sync(s); s.tick(); s.tick();
  a.m.delete(A.AROUND_KEY); a.m.set(P.PROMPTS_KEY, '{broken'); await a.sync(s); assert.equal(a.around().length, 2); assert.equal(a.prompts().own.length, 2); assert.equal(s.live('around').length, 2);
  a.around(() => []); await a.sync(s); assert.equal(s.live('around').length, 0); const b = device(); await b.sync(s); assert.equal(b.around().length, 0);
});
await test('updating from the older version reads everything once', async () => {
  const s = server(), a = device(), b = device(); fill(a); await a.sync(s); await b.sync(s); s.tick(); s.tick();
  const meta = JSON.parse(b.m.get(M.META)); meta.kinds = 3; for (const k of Object.keys(meta.base)) if (/^(around|prompt|break)\//.test(k)) delete meta.base[k]; b.m.set(M.META, JSON.stringify({ ...meta, cursor: '2027-01-12T00:00:00Z' })); for (const k of [A.AROUND_KEY, P.PROMPTS_KEY, B.BREAKS_KEY]) b.m.delete(k);
  await b.sync(s); assert.deepEqual(b.around(), a.around());
});
await test('lists of another account are neither sent nor changed', async () => {
  const s = server(), a = device('someone'); fill(a); const before = a.m.get(A.AROUND_KEY); await a.sync(s, 'me'); await a.sync(s, 'me');
  assert.equal(s.live('around').length, 0); assert.equal(a.m.get(A.AROUND_KEY), before);
});
await test('finds from Akatsuki arrive as they are, count as new once, and stay removed', async () => {
  const s = server(), a = device(); fill(a); await a.sync(s);
  const id = 'akatsuki|1a2b', add = async () => { if (!s.rows.has(`around/${id}`)) await s.push([{ kind: 'around', id, data: { id, title: 'Kite day', added: T, date: '2027-01-24', link: 'https://example.org/k' }, deleted: false }]); };
  await add(); const n = s.pushes; await a.sync(s); assert.equal(s.pushes, n, 'nothing is written back');
  const l = a.around(); assert.deepEqual(A.unseen(l, T).map((i) => i.title), ['Kite day']); assert.deepEqual(A.unseen(l, '2027-01-25'), []); assert.deepEqual(A.unseen(l.map((i) => ({ ...i, say: 'no' })), T), []);
  A.markSeen(l); assert.deepEqual(A.unseen(l, T), []);
  a.around((x) => x.filter((i) => i.id !== id)); await a.sync(s); await add(); await a.sync(s); assert.ok(!a.around().some((i) => i.id === id)); assert.equal(s.rows.get(`around/${id}`).deleted, true);
});
await test('rows this version cannot read are ignored, not deleted', async () => {
  const s = server(); await s.push([{ kind: 'around', id: 'odd', data: { name: 5 }, deleted: false }, { kind: 'prompt', id: 'later|1', data: { a: 1 }, deleted: false }, { kind: 'around', id: 'bad', data: { title: 'B', added: T, link: 'javascript:alert(1)' }, deleted: false }]);
  const a = device(); await a.sync(s); await a.sync(s); assert.deepEqual(a.around().map((i) => [i.id, i.link]), [['bad', undefined]]); assert.ok(!s.rows.get('around/odd').deleted && !s.rows.get('prompt/later|1').deleted);
});
