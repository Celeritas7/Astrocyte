import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
await build({ stdin: { contents: `export * from './src/lib/sync'; export * from './src/lib/habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.sync-test.mjs', bundle: true, platform: 'node', format: 'esm', external: ['react'] });
const M = await import('./.sync-test.mjs');
await unlink('tests/.sync-test.mjs');
globalThis.window = new EventTarget();

// A pretend server: one row per item, its own clock, JSON keys in another order like Postgres.
const server = () => {
  const rows = new Map(); let t = Date.parse('2026-12-01T00:00:00Z');
  const shuffle = (v) => (Array.isArray(v) ? v.map(shuffle) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort().reverse().map(([k, x]) => [k, shuffle(x)])) : v);
  const s = { rows, down: false, pushes: 0, live: () => [...rows.values()].filter((r) => !r.deleted), tick: (min) => { t += min * 60000; },
    pull: async (since) => { if (s.down) throw Error('offline'); return structuredClone([...rows.values()].filter((r) => !since || Date.parse(r.updated_at) >= Date.parse(since))); },
    push: async (list) => { if (s.down) throw Error('offline'); s.pushes++; t += 1000; for (const r of list) { assert.equal(r.deleted, r.data === null); rows.set(`${r.kind}/${r.id}`, { ...shuffle(JSON.parse(JSON.stringify(r))), updated_at: new Date(t).toISOString() }); } } };
  return s;
};
const device = (habits, log) => {
  const m = new Map(); if (habits) m.set(M.KEY, JSON.stringify({ habits })); if (log) m.set('astrocyte.log', JSON.stringify(log));
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const d = { m, data: () => M.parseHabits(JSON.parse(m.get(M.KEY))), log: () => JSON.parse(m.get('astrocyte.log') ?? '[]'), habit: (id) => d.data().habits.find((h) => h.id === id),
    edit: (id, f) => { const x = d.data(); m.set(M.KEY, JSON.stringify({ ...x, habits: x.habits.map((h) => (h.id === id ? f(h) : h)) })); },
    sync: (s, user = 'me') => { globalThis.localStorage = store; return M.syncOnce(s, user); } };
  return d;
};
const habit = (id, name, kind = 'making', entries = {}) => ({ id, name, alias: 'R', kind, issue: '', trigger: '', action: '', suggestion: '', office: false, entries });
const e = (status, note = '') => ({ status, early: '', note });
const day = '2026-12-10';
const tap = (d, id, at = '2026-12-10T01:00:00Z', o) => { const ev = M.newEvent(d.habit(id), new Date(at), o); d.edit(id, (h) => M.addEvent(h, day, ev)); return ev; };
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };

await test('a new device receives everything; nothing is sent twice', async () => {
  const s = server(), a = device([habit('s', 'Sweets', 'breaking', { [day]: e('Lapse', 'cake') }), habit('x', 'New habit to build')], [{ kind: 'Decision', a: 'Familiar', b: 'No', about: '', ms: 900, at: '10:00' }, { kind: 'Adopted', a: 'A', b: 'Older', about: '', ms: 800, at: '09:00' }]);
  tap(a, 's'); await a.sync(s);
  assert.equal(s.live().filter((r) => r.kind === 'habit').length, 1, 'unnamed habits stay on the device'); assert.equal(a.data().habits.length, 2);
  const b = device(); await b.sync(s);
  assert.deepEqual(b.data().habits, [a.habit('s')]); assert.deepEqual(b.log(), a.log()); assert.deepEqual(b.log().map((l) => l.at), ['10:00', '09:00']);
  const n = s.pushes; await a.sync(s); await b.sync(s); s.tick(60); await a.sync(s); assert.equal(s.pushes, n);
});
await test('taps on two devices on the same day add up', async () => {
  const s = server(), a = device([habit('s', 'Sweets', 'breaking')]); await a.sync(s);
  const b = device(); await b.sync(s);
  tap(a, 's', '2026-12-10T01:00:00Z'); tap(b, 's', '2026-12-10T00:30:00Z', 'held');
  await a.sync(s); await b.sync(s); await a.sync(s);
  assert.equal(a.habit('s').entries[day].events.length, 2); assert.equal(a.habit('s').entries[day].status, 'Resisted');
  assert.deepEqual(a.habit('s'), b.habit('s'));
});
await test('undo, clear and delete reach the other device', async () => {
  const s = server(), a = device([habit('s', 'Sweets', 'breaking'), habit('w', 'Walk', 'making', { [day]: e('Full') })]); const ev = tap(a, 's'); await a.sync(s);
  const b = device(); await b.sync(s);
  a.edit('s', (h) => M.removeEvent(h, day, ev.id)); a.m.set(M.KEY, JSON.stringify({ ...a.data(), habits: [a.habit('s')] })); await a.sync(s);
  tap(b, 'w'); await b.sync(s); await a.sync(s);
  assert.deepEqual(b.data().habits.map((h) => h.id), ['s']); assert.deepEqual(b.habit('s').entries, {}); assert.deepEqual(a.data().habits, b.data().habits);
  assert.ok([...s.rows.values()].filter((r) => r.deleted).every((r) => r.data === null), 'removed items leave no content behind');
});
await test('offline changes wait and are sent later', async () => {
  const s = server(), a = device([habit('w', 'Walk')]); await a.sync(s);
  s.down = true; tap(a, 'w'); await assert.rejects(a.sync(s)); assert.equal(a.habit('w').entries[day].events.length, 1);
  s.down = false; await a.sync(s); assert.equal(s.live().filter((r) => r.kind === 'event').length, 1);
});
await test('a failed send is repeated, a tap made while sending is kept', async () => {
  const s = server(), a = device([habit('w', 'Walk')]); await a.sync(s); tap(a, 'w');
  const push = s.push; s.push = async () => { tap(a, 'w', '2026-12-10T02:00:00Z'); throw Error('lost'); }; await assert.rejects(a.sync(s));
  s.push = push; await a.sync(s); assert.equal(s.live().filter((r) => r.kind === 'event').length, 2);
});
await test('joining with habits on both sides keeps both, and a copy from before', async () => {
  const s = server(), a = device([habit('starter', 'Sweets', 'breaking', { [day]: e('Lapse') })]); await a.sync(s);
  const b = device([habit('starter', 'Read', 'making', { [day]: e('Full') })]); await b.sync(s); await a.sync(s);
  assert.deepEqual(b.data().habits.map((h) => h.name).sort(), ['Read', 'Sweets']); assert.deepEqual(a.data().habits.map((h) => h.name).sort(), ['Read', 'Sweets']);
  assert.equal(b.data().habits.find((h) => h.name === 'Read').entries[day].status, 'Full'); assert.equal(b.data().habits.find((h) => h.name === 'Sweets').entries[day].status, 'Lapse');
  assert.ok(JSON.parse(b.m.get(M.BEFORE)).habits.includes('Read'));
  const c = device([habit('starter', 'My first habit')]); await c.sync(s); assert.equal(c.data().habits.length, 2, 'an untouched starter steps aside');
});
await test('the same day changed on both: the last to sync wins, on both devices', async () => {
  const s = server(), a = device([habit('w', 'Walk')]); await a.sync(s); const b = device(); await b.sync(s);
  a.edit('w', (h) => ({ ...h, entries: { [day]: e('Full') } })); b.edit('w', (h) => ({ ...h, entries: { [day]: e('Partial') } }));
  await a.sync(s); await b.sync(s); await a.sync(s);
  assert.equal(a.habit('w').entries[day].status, 'Partial'); assert.equal(b.habit('w').entries[day].status, 'Partial');
});
await test('two accounts are never mixed', async () => {
  const s = server(), a = device([habit('w', 'Walk')]); await a.sync(s); const other = server();
  await assert.rejects(a.sync(other, 'someone else'), M.OtherAccount); assert.equal(other.rows.size, 0);
});
await test('rows this version cannot read are ignored, not deleted', async () => {
  const s = server(); await s.push([{ kind: 'habit', id: 'odd', data: { name: 5 }, deleted: false }, { kind: 'event', id: 'z', data: { habit: 'odd', date: day, at: 'x' }, deleted: false }]);
  const a = device([habit('w', 'Walk')]); await a.sync(s); await a.sync(s);
  assert.deepEqual(a.data().habits.map((h) => h.id), ['w']); assert.ok(!s.rows.get('habit/odd').deleted && !s.rows.get('event/z').deleted);
});
await test('a full page of years of taps', async () => {
  const s = server(), a = device([habit('s', 'Sweets', 'breaking', Object.fromEntries(Array.from({ length: 900 }, (_, i) => { const d = M.dayKey(new Date(2024, 0, 1 + i, 12)); return [d, { ...e('Resisted'), events: [1, 2, 3].map((n) => ({ id: `${d}-${n}`, at: `${d}T0${n}:00:00Z`, kind: 'craving' })) }]; })))]);
  const t = Date.now(); await a.sync(s); const b = device(); await b.sync(s);
  assert.deepEqual(b.habit('s'), a.habit('s')); assert.equal(s.rows.size, 3601); assert.ok(Date.now() - t < 8000, 'quick enough');
});
