import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true; dom.window.matchMedia = () => ({ matches: false });
dom.window.scrollTo = () => {}; dom.window.HTMLElement.prototype.scrollIntoView = () => {};
await build({ stdin: { contents: `export * from './src/lib/habits'; export * from './src/lib/groups'; export * from './src/lib/ideas'; export { flatten, assemble } from './src/lib/sync'; export { Habits } from './src/screens/Habits'; export { Today } from './src/screens/Today';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.groups-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
const M = await import('./.groups-test.mjs'); await unlink('tests/.groups-test.mjs');
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const test = async (name, fn) => { await fn(); console.log('PASS:', name); };
const habit = (id, name, extra = {}) => ({ id, name, alias: `Alias ${id}`, kind: 'making', issue: '', trigger: '', action: '', suggestion: '', office: false, entries: {}, ...extra });
const saved = () => JSON.parse(localStorage.getItem(M.KEY));

await test('an old habit file loads unchanged, with no groups', () => {
  const old = { habits: [habit('a', 'Walk', { entries: { '2026-12-01': { status: 'Full', early: '', note: 'x' } } })], privacy: M.initial.privacy, labels: { app: 'Astrocyte', team: '' } };
  const got = M.parseHabits(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(got, old);
  assert.ok(!('groups' in got) && !('group' in got.habits[0]));
  assert.equal(M.allGroups(got).length, 0);
  assert.equal(M.readFilter(undefined), null);
});

await test('a file with groups round-trips; a bad group is refused, a bad list entry dropped', () => {
  const file = { habits: [habit('a', 'Japanese speaking', { group: ['Study', 'Languages', 'Japanese'] }), habit('b', 'Monitor off', { office: true, group: ['Office'], plan: { start: '', duration: 21, weekdaysOnly: true } })], privacy: M.initial.privacy, labels: { app: 'Astrocyte', team: '' }, groups: [['Fitness'], ['Study', 'Coding', 'Python']] };
  const once = M.parseHabits(JSON.parse(JSON.stringify(file)));
  assert.deepEqual(M.parseHabits(JSON.parse(JSON.stringify(once))), once);
  assert.deepEqual(once, file);
  assert.deepEqual(M.allGroups(once).map(M.groupName), ['Fitness', 'Office', 'Study', 'Study › Coding', 'Study › Coding › Python', 'Study › Languages', 'Study › Languages › Japanese']);
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { group: ['A', 'B', 'C', 'D'] })] }), /group/);
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { group: 'Study' })] }), /group/);
  assert.deepEqual(M.parseHabits({ ...file, groups: [['ok'], [''], 'x', ['a›b']] }).groups, [['ok']]);
  // Sync stores each habit as one item, so its group travels with it.
  const back = M.assemble(M.flatten(once, []), { ...once, habits: [] }).data;
  assert.deepEqual(back.habits.map((h) => h.group), [['Study', 'Languages', 'Japanese'], ['Office']]);
});

await test('rename and remove: habits and their records are kept', () => {
  const entries = { '2027-01-02': { status: 'Full', early: '', note: '' } };
  let d = M.parseHabits({ habits: [habit('a', 'Japanese', { group: ['Study', 'Languages'], entries }), habit('b', 'Python', { group: ['Study', 'Coding'] }), habit('c', 'Walk')], groups: [['Study', 'Empty']] });
  d = M.renameGroup(d, ['Study'], ['Learning']);
  assert.deepEqual(d.habits.map((h) => h.group), [['Learning', 'Languages'], ['Learning', 'Coding'], undefined]);
  assert.deepEqual(d.groups, [['Learning', 'Empty']]);
  d = M.removeGroup(d, ['Learning', 'Languages']);
  assert.equal(d.habits.length, 3); assert.equal(d.habits[0].group, undefined); assert.deepEqual(d.habits[0].entries, entries);
  d = M.removeGroup(d, ['Learning']);
  assert.ok(d.habits.every((h) => !h.group)); assert.deepEqual(d.groups, []);
  assert.equal(M.inFilter(d.habits[0], []), true); assert.equal(M.inFilter(d.habits[0], ['Learning']), false);
  assert.deepEqual(M.parseHabits(JSON.parse(JSON.stringify(d))), d);
});

await test('the January setup adds nothing until asked, marks nothing, and does not duplicate', () => {
  const d0 = M.parseHabits({ habits: [habit('s', 'Screen off', { office: true, entries: { '2026-12-10': { status: 'Screen off confirmed', early: '', note: '' } } })] });
  assert.equal(M.hasJanuary(d0.habits), false);
  const d1 = M.addJanuary(d0);
  assert.equal(d1.habits.length, 2, 'the existing office habit is used, not a second one');
  const jp = d1.habits.find((h) => h.id === M.JAN.japanese), office = d1.habits.find((h) => h.id === 's');
  assert.deepEqual(jp.group, ['Study', 'Languages', 'Japanese']); assert.equal(M.isTraining(jp), false); assert.deepEqual(jp.entries, {});
  assert.deepEqual(office.group, ['Office']); assert.equal(M.isTraining(office), true); assert.deepEqual(office.entries, d0.habits[0].entries);
  assert.equal(M.hasJanuary(d1.habits), true);
  assert.deepEqual(M.addJanuary(d1).habits, d1.habits);
  const fresh = M.addJanuary(M.parseHabits({ habits: [habit('w', 'Walk')] }));
  const mon = fresh.habits.find((h) => h.id === M.JAN.monitor);
  assert.ok(mon.office && mon.plan.duration === 21 && mon.plan.weekdaysOnly && !mon.plan.start && !Object.keys(mon.entries).length);
  assert.equal(fresh.habits.find((h) => h.id === 'w').group, undefined, 'other habits are not touched');
});

await test('ranges: a week, 21 days, a month and a long span', () => {
  assert.equal(M.weekStart('2027-01-02'), '2027-01-04'); assert.equal(M.weekStart('2027-01-06'), '2027-01-04');
  assert.equal(M.rangeDays('2027-01-04', M.rangeEnd('week', '2027-01-04')).length, 7);
  const s21 = M.segments('2027-01-04', M.rangeEnd('days21', '2027-01-04'));
  assert.equal(s21.length, 1); assert.equal(s21[0].days.length, 21); assert.equal(s21[0].title, '4–24 January 2027');
  const jan = M.segments('2027-01-01', M.rangeEnd('month', '2027-01-01'));
  assert.equal(jan[0].title, 'January 2027'); assert.equal(jan[0].month, '2027-01');
  assert.deepEqual(M.spansOf(jan[0].days), M.weekSpans('2027-01'));
  const long = M.segments('2027-01-20', M.rangeEnd('custom', '2027-01-20', '2027-04-05'));
  assert.deepEqual(long.map((s) => s.days.length), [12, 28, 31, 5]);
  assert.equal(M.rangeEnd('custom', '2027-01-01', '2029-01-01'), '2028-01-01', 'custom ranges stop after a year');
  assert.equal(M.segments('2026-12-28', '2027-01-10')[0].title, '28 Dec 2026 – 10 Jan 2027');
});

// The screens.
const day = M.dayKey();
localStorage.clear();
localStorage.setItem(M.KEY, JSON.stringify({ habits: [habit('w', 'Walk'), habit('s', 'Secret office thing', { office: true, alias: 'Office routine' })] }));
let root;
const mount = async (C) => { root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(C, { userId: null, pattern: null, onHabits() {}, onExplore() {} }))); };
const button = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) ?? [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.replace(/^[✓·]/, '')).startsWith(t));
const click = async (t) => { const b = button(t); assert.ok(b, t); await act(() => b.click()); };
const select = async (el, value) => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
const input = async (el, value) => act(() => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });

await test('Habits: no chips before groups; the January button adds the setup on tap only', async () => {
  await mount(M.Habits);
  assert.equal(document.querySelector('[aria-label="Show habits of"]'), null);
  assert.equal(saved().habits.length, 2);
  await click('Add my January setup');
  const h = saved().habits;
  assert.equal(h.length, 3); assert.deepEqual(h.find((x) => x.id === 's').group, ['Office']);
  assert.ok(h.every((x) => !Object.keys(x.entries).length), 'no marks added');
  assert.equal(button('Add my January setup'), undefined);
  assert.deepEqual([...document.querySelectorAll('section h3')].map((x) => x.textContent), ['Office', 'Study › Languages › Japanese', 'No group']);
  assert.ok(document.body.textContent.includes('Training · 21 days') && document.body.textContent.includes('Ongoing'));
  await click('Study');
  assert.deepEqual([...document.querySelectorAll('section h3')].map((x) => x.textContent), ['Study › Languages › Japanese']);
  assert.ok(!document.body.textContent.includes('Walk'));
  await act(() => root.unmount());
});

await test('Today: the Study filter is remembered, and one tick lands on one habit and one day only', async () => {
  await mount(M.Today);
  const rows = () => [...document.querySelectorAll('section[aria-label="Habits"] li')].map((l) => l.textContent);
  assert.equal(rows().length, 1, 'the Study filter chosen on Habits is kept on this device');
  assert.ok(rows()[0].startsWith('Japanese speaking'));
  await click('Japanese speaking');
  await act(() => root.unmount());
  // A reload.
  await mount(M.Today);
  assert.equal(document.querySelector('section[aria-label="Habits"] li button[aria-pressed]').getAttribute('aria-pressed'), 'true');
  const h = saved().habits, jp = h.find((x) => x.id === M.JAN.japanese);
  assert.deepEqual(Object.keys(jp.entries), [day]); assert.equal(jp.entries[day].status, 'Full');
  assert.ok(h.filter((x) => x.id !== M.JAN.japanese).every((x) => !Object.keys(x.entries).length), 'no other habit changed');
  await click('All');
  assert.equal(rows().length, 3);
  await click('Office');
  assert.deepEqual(rows().map((r) => r.slice(0, 19)), ['Secret office thing']);
  await act(() => root.unmount());
});

await test('Print: a group prints only its habits; "With my marks" shows the one tick on its day', async () => {
  await mount(M.Habits);
  await click('Print a calendar');
  await click('Study');
  assert.ok(!document.body.textContent.includes('General ideas'), 'ideas are not offered for a group');
  await click('A month');
  const want = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  for (let i = 0; i < 24 && document.querySelector('.ps-month b').textContent !== want; i++) await click('Month before');
  assert.equal(document.querySelector('.ps-month b').textContent, want);
  await click('Empty boxes'); await click('Rows');
  assert.ok(button('Print or save as PDF · 1 habit'));
  assert.ok(document.querySelector('.ps-live .month-paper'), 'the sheet shows on the screen itself');
  await click('Full-size preview');
  const paper = () => document.querySelector('.month-overlay .month-paper');
  assert.ok(!paper().textContent.includes('Office routine') && !paper().textContent.includes('Secret office thing') && !paper().textContent.includes('Walk'));
  assert.ok(paper().textContent.includes('Speaking'), 'the printed name, not the real name');
  assert.ok([...paper().querySelectorAll('tbody td')].every((c) => c.textContent === ''), 'blank by default');
  await click('Close preview'); await click('With my ticks'); await click('Full-size preview');
  const cells = [...paper().querySelectorAll('tbody td')];
  assert.equal(cells.filter((c) => c.textContent === '✓').length, 1);
  assert.equal(cells.findIndex((c) => c.textContent === '✓'), Number(day.slice(8)) - 1, 'on its own date');
  assert.ok(paper().textContent.includes('✓ done'));
  await click('Close preview'); await click('Calendar'); await click('Full-size preview');
  assert.equal([...paper().querySelectorAll('.wall-boxes span.marked')].length, 1);
  await click('Close preview');
  // The Office 21-day sheet, blank.
  await click('Office'); await click('Empty boxes'); await click('Rows'); await click('A4 wide'); await click('21 days');
  const first = [...document.querySelectorAll('.ps-dates input')][0];
  await input(first, '2027-01-04');
  await click('Full-size preview');
  assert.equal(paper().querySelector('h1').textContent, '4–24 January 2027');
  assert.equal(paper().querySelectorAll('thead th').length, 22);
  assert.ok(paper().textContent.includes('Office routine') && !paper().textContent.includes('Speaking'));
  await click('Close preview');
  await click('Pick dates');
  const [a, b] = [...document.querySelectorAll('.ps-dates input')];
  await input(a, '2027-01-20'); await input(b, '2027-03-05');
  await click('Full-size preview');
  assert.deepEqual([...document.querySelectorAll('.month-overlay .month-paper h1')].map((x) => x.textContent), ['20–31 January 2027', 'February 2027', '1–5 March 2027']);
  await click('Close preview');
  await click('A week'); await click('Full-size preview');
  assert.equal(paper().querySelectorAll('thead th').length, 8);
  await click('Close preview');
  await act(() => root.unmount());
});

await test('Groups page: add, then remove keeps the habit and its record', async () => {
  await mount(M.Habits);
  await click('Groups');
  await input(document.querySelector('input[aria-label="Group name"]'), 'Fitness');
  await click('Add group');
  assert.deepEqual(saved().groups.map((g) => g.join('/')), ['Study/Languages/Japanese', 'Office', 'Fitness']);
  dom.window.confirm = () => true;
  const li = [...document.querySelectorAll('li')].find((l) => l.textContent.startsWith('Japanese'));
  await act(() => [...li.querySelectorAll('button')].find((b) => b.textContent === 'Remove').click());
  const jp = saved().habits.find((x) => x.id === M.JAN.japanese);
  assert.equal(jp.group, undefined); assert.equal(jp.entries[day].status, 'Full');
  await act(() => root.unmount());
});

await test('Groups page: tick several habits into one group at once', async () => {
  await mount(M.Habits);
  await click('Groups');
  const li = () => [...document.querySelectorAll('li')].find((l) => l.textContent.startsWith('Fitness'));
  await act(() => [...li().querySelectorAll('button')].find((b) => b.textContent === 'Habits').click());
  const boxes = () => [...li().querySelectorAll('fieldset label')];
  assert.equal(boxes().length, 3);
  for (const name of ['Walk', 'Japanese speaking']) await act(() => boxes().find((l) => l.textContent.startsWith(name)).querySelector('input').click());
  const h = saved().habits;
  assert.deepEqual(h.find((x) => x.id === 'w').group, ['Fitness']); assert.deepEqual(h.find((x) => x.id === M.JAN.japanese).group, ['Fitness']);
  assert.equal(h.find((x) => x.id === M.JAN.japanese).entries[day].status, 'Full', 'records stay');
  await act(() => boxes().find((l) => l.textContent.startsWith('Walk')).querySelector('input').click());
  assert.equal(saved().habits.find((x) => x.id === 'w').group, undefined, 'unticking takes it out');
  await act(() => root.unmount());
});

await test('Print screen: quick start sets up the Japanese month on A4 standing up', async () => {
  // Put Japanese speaking back in its own group for the quick start.
  const d = saved(); d.habits = d.habits.map((x) => (x.id === M.JAN.japanese ? { ...x, group: M.JAN.study } : x)); localStorage.setItem(M.KEY, JSON.stringify(d));
  await mount(M.Habits);
  await click('Print a calendar');
  await click('Japanese speaking');
  assert.equal(button('Japanese speaking').getAttribute('aria-pressed'), 'true');
  assert.equal(button('A4 tall').getAttribute('aria-pressed'), 'true'); assert.equal(button('Calendar').getAttribute('aria-pressed'), 'true');
  await click('Full-size preview');
  assert.match(document.querySelector('.month-overlay style').textContent, /210mm 297mm/);
  assert.ok(document.querySelector('.month-overlay .month-stack.tall'));
  assert.ok(document.querySelector('.month-overlay .month-paper').textContent.includes('Speaking'));
  await click('Close preview');
  await act(() => root.unmount());
});
