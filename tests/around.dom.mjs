import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
await build({ stdin: { contents: `export * from './src/lib/around'; export { Explore } from './src/screens/Explore'; export { Interests } from './src/screens/Interests'; export { ComingUp } from './src/components/ComingUp'; export { aroundPrompt, readPrompts } from './src/lib/prompts'; export { readBudget } from './src/lib/budget'; export { today } from './src/lib/habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.around-test.mjs', bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' } });
const M = await import('./.around-test.mjs'); await unlink('tests/.around-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const T = '2027-01-10', it = (title, p = {}) => ({ id: title, added: T, title, ...p });

await test('reads the list from a whole answer, plain or as a table', () => {
  const plain = `Here are 3 things | maybe.\n\n\`\`\`\n${M.FORMAT}\nRobot course | 2027-01-20 | 2027-02-20 | 2027-01-12 | Town hall | ¥2,000 | https://example.org/r?a=1\n- **Fire festival** | 2027-01-15 | - | - | Shrine | Free | https://example.org/f\nMeteors | 2027-01-14 | | unknown | n/a | - | -\n\`\`\``;
  const a = M.parse(plain); assert.deepEqual(a.map((x) => x.title), ['Robot course', 'Fire festival', 'Meteors']);
  assert.deepEqual(a[0], { title: 'Robot course', date: '2027-01-20', end: '2027-02-20', deadline: '2027-01-12', place: 'Town hall', price: '¥2,000', link: 'https://example.org/r?a=1' });
  assert.deepEqual(a[2], { title: 'Meteors', date: '2027-01-14' });
  const table = `| Title | first day | last day | deadline | place | price | link |\n|---|---|---|---|---|---|---|\n| 1. Game night | 2027-01-15 | - | - | Cafe | Free | [page](https://example.org/g) |\n| 1. Game night | 2027-01-15 | - | - | Cafe | Free | - |`;
  assert.deepEqual(M.parse(table), [{ title: 'Game night', date: '2027-01-15', place: 'Cafe', price: 'Free', link: 'https://example.org/g' }]);
  assert.deepEqual(M.parse('Nothing found.'), []);
});
await test('unsafe links, impossible dates and damaged data are left out', () => {
  assert.equal(M.safeLink('javascript:alert(1)'), undefined); assert.equal(M.safeLink('data:text/html,x'), undefined);
  assert.deepEqual(M.clean({ title: ' A ', date: '2027-02-31', end: '2027-01-01', link: 'x' }), { title: 'A' }); assert.equal(M.clean({ title: ' ' }), null);
  for (const x of [null, 5, [], { list: 3 }, { list: [null, {}, { id: 'a', title: 'no day' }] }]) assert.deepEqual(M.readAround(x), { list: [] });
});
await test('groups and order: nearest deadline or date first', () => {
  const l = [it('Later', { date: '2027-02-01' }), it('No date'), it('Course', { date: '2027-03-01', deadline: '2027-01-12' }), it('Running', { date: '2027-01-01', end: '2027-01-30' }), it('Was there', { date: '2027-01-09', say: 'going' }), it('Passed', { date: '2027-01-09' }), it('No', { date: '2027-02-01', say: 'no' }), it('Plan', { date: '2027-01-11', say: 'going' })];
  const g = M.groups(l, T), n = (x) => x.map((i) => i.title);
  assert.deepEqual([n(g.ask), n(g.open), n(g.going), n(g.rest).sort()], [['Was there'], ['Running', 'Course', 'Later', 'No date'], ['Plan'], ['No', 'Passed']]);
  assert.deepEqual(M.soon(l, T).map((s) => [s.item.title, s.what, s.days]), [['Plan', 'go', 1], ['Course', 'apply', 2]]);
  assert.deepEqual(M.soon([it('C', { deadline: '2027-01-12', applied: true }), it('D', { deadline: '2027-01-18' }), it('E', { deadline: '2027-01-12', say: 'no' })], T), []);
});
await test('the prompt asks for that list, and carries the latest answers', () => {
  const a = M.readPrompts(null).around, t = M.aroundPrompt(a, T, { liked: ['Kites'], not: ['Golf', 'Wine'] });
  assert.ok(t.includes(M.FORMAT)); assert.match(t, /already chose: Kites\. Not for me: Golf; Wine\./); assert.doesNotMatch(M.aroundPrompt(a, T), /taste|Not for me|\n\n\n/);
  const many = Array.from({ length: 12 }, (_, i) => it(`n${i}`, { say: 'no' })); assert.deepEqual(M.taste(many).not, many.slice(4).map((i) => i.title));
});

const $ = (s) => document.querySelector(s), button = (t) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).startsWith(t));
const click = (t) => act(async () => { button(t).click(); });
const type = (el, v) => act(() => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
let pasted = 0, root; const mount = async (userId = 'u1', C = M.Explore) => { if (root) await act(() => root.unmount()); root = createRoot($('#root')); await act(() => root.render(React.createElement(C, { userId, onBack() {}, onPrompts() {}, onOpen() {}, onBudget() {}, onTried() {}, onInterests() {}, onPasted() { pasted++; } }))); };
const tags = () => [...document.querySelectorAll('span')].filter((s) => s.textContent === 'New').length;
const list = () => M.readAround().list, now = M.today(), plus = (n) => new Date(Date.parse(`${now}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

await test('paste, look, choose, add; a second paste adds nothing twice', async () => {
  const answer = `Course | ${plus(20)} | - | ${plus(3)} | Hall | - | https://example.org/c\nFair | ${plus(5)} | - | - | Park | Free | -`;
  await mount('u1', M.Interests); await click('Search by hand now'); await click('2. Paste answer'); await type($('textarea'), 'no list here'); await click('Read it'); assert.match(document.body.textContent, /No list found/);
  await type($('textarea'), answer); await click('Read it'); assert.equal(list().length, 0, 'nothing is added before the second tap');
  await act(async () => document.querySelectorAll('input[type=checkbox]')[1].click()); await click('Add 1'); assert.deepEqual(list().map((i) => i.title), ['Course']);
  await mount('u1', M.Interests); await click('Search by hand now'); await click('2. Paste answer'); await type($('textarea'), answer); await click('Read it'); await click('Add 1'); assert.deepEqual(list().map((i) => i.title), ['Course', 'Fair']); assert.equal(pasted, 2); await mount();
  const a = $('a'); assert.equal(a.href, 'https://example.org/c'); assert.match(a.rel, /noopener/);
});
await test('Today shows a near deadline until Applied', async () => {
  await mount('u1', M.ComingUp); assert.match(document.body.textContent, /CourseApply by \w+, 3 days left/);
  await mount(); await click('Applied'); assert.equal(list()[0].say, 'going'); await mount('u1', M.ComingUp); assert.equal($('#root').textContent, '');
});
await test('I went counts once in the budget, with Undo; editing keeps the answers', async () => {
  const day = plus(-1); M.changeAround((l) => [...l, { id: 'x', added: day, title: 'Old fair', date: day, say: 'going' }], 'u1', now);
  await mount(); await click('I went'); assert.deepEqual(M.readBudget().map((t) => [t.note, t.day]), [['Old fair', day]]);
  await click('Earlier and not for me'); await click('Undo'); await act(async () => {});
  if (M.readBudget().length) { const li = [...document.querySelectorAll('li')].find((x) => x.textContent.includes('You went')); await act(async () => [...li.querySelectorAll('button')].find((b) => b.textContent === 'Undo').click()); }
  assert.equal(M.readBudget().length, 0); assert.ok(button('I went'));
  await click('Edit Old fair'); await type($('li input'), 'Older fair'); await click('Save'); assert.deepEqual(list().filter((i) => i.id === 'x').map((i) => [i.title, i.say, i.date]), [['Older fair', 'going', day]]);
});
await test('add by hand, remove with a second tap, old things are dropped', async () => {
  await click('Add one'); assert.ok(button('Save').disabled); await type($('input'), 'Walk'); await click('Save'); assert.ok(list().some((i) => i.title === 'Walk'));
  await click('Edit Walk'); await click('Remove from the list'); await click('Tap again'); assert.ok(!list().some((i) => i.title === 'Walk'));
  M.changeAround((l) => [...l, { id: 'o', added: plus(-400), title: 'Ancient', date: plus(-300) }], 'u1', now); assert.ok(!list().some((i) => i.id === 'o'));
});
await test('finds from Akatsuki: counted on Today, marked new on the first visit only', async () => {
  const before = list(); M.changeAround(() => [{ id: 'akatsuki|1', added: now, title: 'Kites', date: plus(20) }, { id: 'own', added: now, title: 'Mine', date: plus(21) }], 'u1', now);
  await mount('u1', M.ComingUp); assert.match(document.body.textContent, /1 new found for you/); 
  await mount('u2'); await mount('u1', M.ComingUp); assert.match(document.body.textContent, /1 new/, 'another account does not clear it');
  await mount(); assert.equal(tags(), 1); assert.match(document.body.textContent, /new every Friday/);
  await click('Going'); assert.equal(tags(), 1, 'still marked during this visit');
  await mount(); assert.equal(tags(), 0); await mount('u1', M.ComingUp); assert.equal($('#root').textContent, ''); M.changeAround(() => before, 'u1', now);
});
await test('another account sees nothing', async () => {
  await mount('u2'); assert.match(document.body.textContent, /different account/); assert.doesNotMatch(document.body.textContent, /Course|Fair/); await mount('u2', M.ComingUp); assert.equal($('#root').textContent, '');
});
await act(() => root.unmount());
