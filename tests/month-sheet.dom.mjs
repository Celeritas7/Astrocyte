import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true; dom.window.matchMedia = () => ({ matches: false });
await build({ stdin: { contents: `export * from './src/lib/ideas'; export { Habits } from './src/screens/Habits'; export { KEY, stats } from './src/lib/habits';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.month-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
const M = await import('./.month-test.mjs'); await unlink('tests/.month-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');

for (let y = 2026; y < 2029; y++) for (let m = 1; m <= 12; m++) {
  const month = `${y}-${String(m).padStart(2, '0')}`, spans = M.weekSpans(month), n = new Date(y, m, 0).getDate();
  assert.equal(M.sheetDays(month).length, n); assert.equal(spans.reduce((a, b) => a + b, 0), n, month);
  assert.ok(spans.every((s) => s >= 4 && s <= 10), month);
  let at = 0; for (const s of spans.slice(0, -1)) { at += s; assert.ok(M.sheetDays(month)[at].monday, `${month}: weekly boxes start on Monday`); }
}
assert.equal(M.sheetDays('2027-01')[0].letter, 'F');
assert.equal(M.sheetStart('2026-12-26'), '2027-01'); assert.equal(M.sheetStart('2026-12-10'), '2026-12'); assert.equal(M.sheetStart('2027-02-28'), '2027-03');
assert.equal(new Set(M.IDEAS.map((i) => i.id)).size, M.IDEAS.length);
assert.deepEqual(M.readChoice('broken'), { ideas: [], off: [], notes: true, layout: 'rows', theme: 'plain', size: 'a4', custom: [297, 210], weekends: 'show' });
console.log('PASS: days, weekly boxes and month choice for three years.');

const h = (id, name, alias, kind = 'making') => ({ id, name, alias, kind, issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {} });
localStorage.setItem(M.KEY, JSON.stringify({ habits: [h('a', 'Secret name', 'Routine A'), h('b', 'Sweets', 'Routine B', 'breaking'), h('c', 'New habit to build', 'X')] }));
const before = localStorage.getItem(M.KEY);
const mount = async () => { const r = createRoot(document.getElementById('root')); await act(() => r.render(React.createElement(M.Habits))); return r; };
const card = () => document.querySelector('.month-card');
const box = (t) => [...card().querySelectorAll('label')].find((l) => l.textContent.startsWith(t)).querySelector('input');
const button = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(t));
let root = await mount();
assert.ok(!card().textContent.includes('New habit to build'), 'unnamed habits are not offered');
await act(() => box('Drink water').click()); await act(() => box('One night fully offline').click());
await act(() => button('Preview calendar · 4 habits').click());
const paper = () => document.querySelector('.month-paper'), rows = () => [...paper().querySelectorAll('tbody tr')];
assert.deepEqual(rows().map((r) => r.querySelector('th').firstChild.textContent), ['Routine A', 'Routine B', 'Drink water before coffee', 'One night fully offline']);
assert.ok(!paper().textContent.includes('Secret name'), 'aliases unless real names are asked for');
const days = paper().querySelectorAll('thead th').length - 1;
assert.equal(rows()[2].querySelectorAll('td').length, days); assert.equal([...rows()[3].querySelectorAll('td')].reduce((n, c) => n + c.colSpan, 0), days);
assert.ok(rows().every((r) => [...r.querySelectorAll('td')].every((c) => c.textContent === '')), 'boxes are empty');
assert.equal(paper().querySelectorAll('.month-notes li').length, 4); assert.equal(paper().querySelectorAll('button').length, 0);
await act(() => button('Close preview').click());
assert.equal(localStorage.getItem(M.KEY), before, 'ideas do not become habits and nothing is logged');
await act(() => root.unmount()); root = await mount();
assert.ok(box('Drink water').checked, 'choices are kept'); await act(() => box('Secret name').click()); await act(() => box('Add the 4 mindset notes').click()); await act(() => box('Print the real names').click());
await act(() => button('Preview calendar · 3 habits').click());
assert.equal(rows()[0].querySelector('th').firstChild.textContent, 'Sweets'); assert.equal(paper().querySelector('.month-notes'), null);
console.log('PASS: chosen habits and ideas on one page, private by default, empty boxes, choices kept.');

await act(() => button('Close preview').click()); await act(() => button('Calendar').click()); await act(() => button('Preview calendar').click());
assert.equal(paper().querySelectorAll('.wall-key li').length, 3); assert.equal(paper().querySelectorAll('td strong').length, days); assert.equal(paper().querySelectorAll('.wall-boxes span').length, days * 3);
await act(() => button('Close preview').click());

const css = () => document.querySelector('.month-overlay style').textContent;
assert.equal(M.readChoice({ theme: 'neon', size: 'a9' }).theme, 'plain'); assert.equal(M.readChoice({ size: 'a9' }).size, 'a4');
for (const s of M.SIZES) { const [w, t] = s.page.split(' ').map(parseFloat), n = s.id === 'a5x2' ? 2 : 1; assert.ok(277 * s.scale <= w - 20 * s.scale + 0.5 && 190 * s.scale * n <= t - 20 * s.scale + 0.5, `${s.id} fits`); }
await act(() => button('Preview calendar').click());
const inPreview = (t) => [...document.querySelectorAll('.month-overlay button')].find((b) => b.textContent === t);
assert.match(css(), /297mm 210mm/); await act(() => inPreview('Garden').click()); await act(() => inPreview('A3').click());
assert.match(css(), /420mm 297mm/); assert.ok(document.querySelector('.month-stack.theme-garden'));
await act(() => inPreview('2 on A4').click()); assert.match(css(), /210mm 297mm/); assert.equal(document.querySelectorAll('.month-paper').length, 2);
assert.equal(JSON.parse(localStorage.getItem('astrocyte.sheet.v1')).theme, 'garden');

await act(() => inPreview('A4').click());
const heads = () => [...paper().querySelectorAll('thead th')].map((x) => x.textContent);
assert.equal(heads().length, 7); await act(() => inPreview('Hide').click()); assert.deepEqual(heads(), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
const work = M.sheetDays(JSON.parse(JSON.stringify(document.title.slice(-7)))).filter((d) => !d.weekend).length;
assert.equal(paper().querySelectorAll('td strong').length, work);
await act(() => inPreview('Close preview').click()); await act(() => button('Rows').click()); await act(() => button('Preview calendar').click());
assert.ok(rows().every((r) => [...r.querySelectorAll('td')].reduce((n, c) => n + c.colSpan, 0) === work), 'daily and weekly rows match the weekday columns');
await act(() => inPreview('Light').click()); assert.equal(heads().length, days + 1); assert.ok(document.querySelector('.weekends-light'));
await act(() => inPreview('Custom').click());
const width = document.querySelector('.month-overlay .month-custom input'), type = async (v) => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(width, v); width.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
await type('5'); assert.match(css(), /297mm 210mm/, 'an impossible size is ignored while typing'); await type('364'); assert.match(css(), /364mm 210mm/);
for (const c of [[210, 297], [364, 257], [216, 279], [100, 148], [300, 300], [600, 200]]) { const x = M.paperOf(M.readChoice({ size: 'custom', custom: c })), W = Math.max(...c), H = Math.min(...c); assert.ok((x.wide + 20) * x.scale <= W + 0.01 && (210 + x.extra) * x.scale <= H + 0.01 && x.wide >= 277, `${c} fits`); }
for (let y = 2026; y < 2029; y++) for (let m = 1; m <= 12; m++) { const k = `${y}-${String(m).padStart(2, '0')}`, n = M.sheetDays(k).filter((d) => !d.weekend).length; assert.equal(M.weekdaySpans(k).reduce((a, b) => a + b), n); assert.ok(M.weekdaySpans(k).every((x) => x > 0)); assert.equal(M.monthWeeks(k, false).flat().filter(Boolean).length, n); }
await act(() => inPreview('Close preview').click());

// Ticking in the app
for (const m of ['2026-02', '2027-01', '2027-08']) { const c = M.monthCells(m); assert.equal(c.length % 7, 0); assert.equal(new Date(`${m}-01T12:00:00`).getDay(), (c.indexOf(1) + 1) % 7); }
const D = '2026-12-10', mk = h('a', 'Walk', 'A'), br = h('b', 'Sweets', 'B', 'breaking');
const e = (status, more) => ({ status, early: '', note: '', ...more }), at = (x, entry) => ({ ...x, entries: { [D]: entry } });
assert.equal(M.toggleTick(mk, D).entries[D].status, 'Full'); assert.equal(M.toggleTick(br, D).entries[D].status, 'Resisted');
assert.deepEqual(M.toggleTick(M.toggleTick(mk, D), D), mk, 'untick leaves nothing behind');
assert.equal(M.toggleTick(at(mk, e('Full', { note: 'rain' })), D).entries[D].note, 'rain');
for (const x of [at(br, e('Lapse')), at(mk, e('Partial')), at(mk, e('Rest')), at(mk, e('Full', { events: [{ id: 'q', at: `${D}T01:00:00Z`, kind: 'done' }] }))]) assert.equal(M.toggleTick(x, D), x, 'other records are never replaced');
const craving = at(br, e('', { events: [{ id: 'q', at: `${D}T01:00:00Z`, kind: 'craving' }] }));
assert.deepEqual(M.toggleTick(M.toggleTick(craving, D), D), craving);
const cal = () => document.querySelector('.habit-month'), stored = () => JSON.parse(localStorage.getItem(M.KEY)).habits;
const tick = (t) => [...cal().querySelectorAll('.hm-day-list button')].find((b) => b.textContent.includes(t));
assert.equal(cal().querySelectorAll('.hm-day-list button').length, 4, 'own habits and the two chosen ideas');
assert.ok(!stored().some((x) => x.id === 'idea-water'));
await act(() => tick('Drink water').click());
const water = () => stored().find((x) => x.id === 'idea-water');
assert.equal(Object.values(water().entries)[0].status, 'Full'); assert.equal(tick('Drink water').getAttribute('aria-pressed'), 'true');
assert.match(cal().querySelector('[aria-current=date]').getAttribute('aria-label'), /1 of 4 done/);
await act(() => tick('Drink water').click()); assert.deepEqual(water().entries, {}); assert.equal(stored().filter((x) => x.id === 'idea-water').length, 1);
assert.equal(card().querySelectorAll('fieldset .habit-check').length, 3, 'a ticked idea is not listed twice');
assert.equal(new Set(M.sheetRows(stored(), M.readChoice({ ideas: ['water'] }), true).map((r) => r.key)).size, 3);
console.log('PASS: weekends, themes, preset and custom paper sizes, wall calendar page, ticks in the app, other records kept, an idea becomes a habit on its first tick.');

// The one-habit sheet uses the same choices.
await act(() => button('Print sheet').click());
const format = [...document.querySelectorAll('label')].find((l) => l.textContent.startsWith('Sheet format')).querySelector('select');
const pick = (v) => act(() => { format.value = v; format.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
await pick('calendar'); await act(() => button('Preview printable sheet').click());
const one = (t) => [...document.querySelectorAll('.habit-print-toolbar button')].find((b) => b.textContent === t), stack = () => document.querySelector('.habit-paper-stack');
await act(() => one('Sea').click()); await act(() => one('Hide').click()); await act(() => one('A5').click());
assert.ok(stack().classList.contains('theme-sea') && stack().classList.contains('weekends-hide'));
assert.match(document.querySelector('.habit-print-overlay style').textContent, /size: A5 landscape/);
const cells = [...stack().querySelectorAll('.print-calendar-grid > *')]; assert.equal(cells.length % 7, 0);
cells.forEach((c, i) => assert.equal(c.classList.contains('weekend'), i % 7 > 4));
await act(() => one('Close preview').click()); await pick('table'); await act(() => button('Preview printable sheet').click());
for (const r of stack().querySelectorAll('tbody tr')) assert.equal(r.classList.contains('weekend'), new Date(`${r.firstChild.textContent}T12:00:00`).getDay() % 6 === 0);
const saved = JSON.parse(localStorage.getItem('astrocyte.sheet.v1')); assert.deepEqual([saved.theme, saved.weekends, saved.size], ['sea', 'hide', 'a5']);
await act(() => one('Close preview').click());
const page = document.querySelector('.habit-page'); assert.ok(page.classList.contains('theme-sea'), 'the page follows the sheet');
await act(() => [...page.querySelector(':scope > .month-look').children].find((b) => b.textContent === 'Plain').click());
assert.ok(page.classList.contains('theme-plain')); assert.equal(JSON.parse(localStorage.getItem('astrocyte.sheet.v1')).theme, 'plain');
console.log('PASS: the Habits page and the one-habit sheet share the themes, sizes and weekend choice.');
process.exit(0);
