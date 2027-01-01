import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let board = null, allow = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: '', clipboard: { writeText: async (t) => { if (!allow) throw new Error('no'); board = t; } } } });
await build({ stdin: { contents: `export * from './src/lib/prompts'; export { Prompts } from './src/screens/Prompts';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.prompts-test.mjs', bundle: true, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' } });
const M = await import('./.prompts-test.mjs'); await unlink('tests/.prompts-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const empty = M.readPrompts(null);

await test('the prompt uses what is filled in and leaves the rest out', () => {
  const t = M.aroundPrompt({ near: ' Sample Station ', interests: ['Games', 'Courses'], days: 14, minutes: 90, free: 'Weekends', budget: '¥3,000' }, '2027-01-02');
  assert.match(t, /^Today is 2 January 2027\. Find things happening around Sample Station in the next 14 days that match my interests: Games, Courses\./);
  for (const r of [/up to 90 minutes/, /free on: Weekends\./, /about ¥3,000 per event/, /Don't invent events/, /deadline/]) assert.match(t, r);
  const bare = M.aroundPrompt(empty.around, '2027-01-02');
  assert.match(bare, /\[my station or city\]/); assert.doesNotMatch(bare, /interests|free on|budget|undefined/);
});
await test('damaged data becomes defaults; an interest is never there twice', () => {
  for (const x of [null, 5, 'x', [], { around: 3, own: 'x' }]) assert.deepEqual(M.readPrompts(x), empty);
  const p = M.readPrompts({ around: { near: 4, interests: ['Games', 'games ', 7, ''], days: 999 }, own: [null, { id: 'a' }, { id: 'b', title: 'T', text: 'x' }] });
  assert.deepEqual([p.around.near, p.around.interests, p.around.days, p.own.length], ['', ['Games'], 30, 1]);
});

const $ = (s) => document.querySelector(s), button = (t) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).startsWith(t));
const click = (t) => act(async () => { button(t).click(); });
const type = (el, v) => act(() => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
let root; const mount = async (userId = 'u1') => { if (root) await act(() => root.unmount()); root = createRoot($('#root')); await act(() => root.render(React.createElement(M.Prompts, { userId, onBack() {} }))); };
const stored = () => JSON.parse(localStorage.getItem(M.PROMPTS_KEY));

await test('fill in, copy, and find it again later', async () => {
  await mount(); await type($('input[placeholder="Station or city"]'), 'Sample Station');
  await click('Add Festivals'); await type($('input[aria-label="Another interest"]'), 'Robotics'); await act(async () => $('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
  await click('Copy prompt'); assert.match(board, /around Sample Station.*Festivals, Robotics\./); assert.equal(board, $('[data-prompt]').textContent); assert.ok(button('Copied'));
  await mount(); assert.equal($('input[placeholder="Station or city"]').value, 'Sample Station'); await click('Remove Festivals');
  assert.deepEqual(stored().around.interests, ['Robotics']); assert.ok(button('Add Festivals'), 'it is offered again');
});
await test('own prompts: add, copy, edit, cancel, and remove with a second tap', async () => {
  await click('+ New prompt'); assert.ok(button('Save prompt').disabled);
  await type($('input[aria-label="Name of the prompt"]'), 'Deadlines'); await type($('textarea'), 'Find <b>courses</b>\nsoon'); await click('Save prompt');
  await click('Copy Deadlines'); assert.equal(board, 'Find <b>courses</b>\nsoon');
  await click('Deadlines'); await type($('textarea'), 'Changed'); await click('Cancel'); assert.equal(stored().own[0].text, 'Find <b>courses</b>\nsoon');
  await click('Deadlines'); await type($('textarea'), 'Changed'); await click('Save prompt'); assert.deepEqual(stored().own.map((o) => o.text), ['Changed']);
  await click('Deadlines'); await click('Remove this prompt'); assert.equal(stored().own.length, 1); await click('Tap again'); assert.equal(stored().own.length, 0);
});
await test('a typed interest is added on leaving the field or the screen, once', async () => {
  const box = () => $('input[aria-label="Another interest"]'), list = () => stored().around.interests, before = list();
  box().focus(); await type(box(), 'Kites'); await act(async () => box().blur()); assert.deepEqual(list(), [...before, 'Kites']); assert.equal(box().value, '');
  box().focus(); await type(box(), 'kites'); await act(async () => box().blur()); assert.deepEqual(list(), [...before, 'Kites'], 'not twice'); assert.equal(box().value, '');
  box().focus(); await type(box(), 'Half'); await act(async () => box().dispatchEvent(new dom.window.FocusEvent('focusout', { bubbles: true }))); assert.deepEqual(list(), [...before, 'Kites'], 'another app: the field stays active');
  await act(() => root.unmount()); root = null; assert.deepEqual(list(), [...before, 'Kites', 'Half']); await mount();
  await click('Remove Half'); await click('Remove Kites'); assert.deepEqual(list(), before);
});
await test('when copying is refused, the whole text is shown to select', async () => {
  allow = false; await click('Copy prompt'); assert.match(document.body.textContent, /Copying did not work here/); assert.ok(!$('[data-prompt]').className.includes('line-clamp')); allow = true;
});
await test('another account sees nothing and changes nothing', async () => {
  const before = localStorage.getItem(M.PROMPTS_KEY); await mount('u2');
  assert.match(document.body.textContent, /different account/); assert.doesNotMatch(document.body.innerHTML, /Sample Station|Robotics/); assert.equal(localStorage.getItem(M.PROMPTS_KEY), before);
});
await test('a browser that cannot save says so', async () => {
  await mount(); const P = dom.window.Storage.prototype, real = P.setItem; P.setItem = () => { throw new Error('full'); };
  await type($('input[placeholder="Station or city"]'), 'Elsewhere'); P.setItem = real;
  assert.match($('[role=alert]').textContent, /not saving/); assert.equal($('input[placeholder="Station or city"]').value, 'Elsewhere');
});
await act(() => root.unmount());
