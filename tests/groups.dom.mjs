import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true; dom.window.matchMedia = () => ({ matches: false });
dom.window.scrollTo = () => {}; dom.window.HTMLElement.prototype.scrollIntoView = () => {};
await build({ stdin: { contents: `export * from './src/lib/habits'; export * from './src/lib/groups'; export * from './src/lib/ideas'; export { flatten, assemble } from './src/lib/sync'; export { applyNotes } from './src/lib/practiceDone'; export { Habits } from './src/screens/Habits'; export { Today } from './src/screens/Today';`, resolveDir: process.cwd(), loader: 'ts' }, outfile: 'tests/.groups-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' } });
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
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { group: ['A', 'B', 'C', 'D', 'E'] })] }), /group/);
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

await test('new habit fields round-trip; bad ones are refused', () => {
  const h = habit('p', 'Japanese speaking', { track: 'paper', prompt: { text: 'Role-play a shop visit', tool: 'chatgpt', url: 'https://chatgpt.com/g/x' }, auto: { app: 'speak' },
    entries: { '2027-01-02': { status: 'Full', early: '', note: '', events: [{ id: 'ak-9', at: '2027-01-02T05:00:00Z', kind: 'done', by: 'Speaking bot' }] } } });
  const d = M.parseHabits({ habits: [h] });
  assert.deepEqual(M.parseHabits(JSON.parse(JSON.stringify(d))), d);
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { track: 'both' })] }), /track/);
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { prompt: { text: 'x', tool: 'chatgpt', url: 'javascript:alert(1)' } })] }), /prompt/);
  assert.throws(() => M.parseHabits({ habits: [habit('a', 'x', { auto: { app: 'Bad App' } })] }), /auto/);
  const back = M.assemble(M.flatten(d, []), { ...d, habits: [] }).data.habits[0];
  assert.deepEqual([back.track, back.prompt, back.auto, back.entries['2027-01-02'].events[0].by], ['paper', h.prompt, h.auto, 'Speaking bot']);
});

await test('done notes tick the matching habit once, on their own day, and never over a chosen outcome', () => {
  const jp = habit('j', 'Japanese study', { auto: { app: 'jlpt' } }), other = habit('o', 'Walk'), missed = habit('m', 'Speaking', { auto: { app: 'jlpt' }, entries: { '2027-01-01': { status: 'Missed', early: '', note: '' } } });
  const notes = [{ seq: 7, from_app: 'jlpt', source: 'japanese-study-app-advanced', created_at: '2027-01-01T05:10:00Z' }, { seq: 8, from_app: 'cost', source: null, created_at: '2027-01-01T06:00:00Z' }];
  const [a, b, c] = M.applyNotes([jp, other, missed], notes);
  const day = M.dayKey(new Date('2027-01-01T05:10:00Z'));
  assert.equal(a.entries[day].status, 'Full'); assert.equal(a.entries[day].events[0].by, 'Japanese study app'); assert.equal(a.entries[day].events[0].id, 'ak-7');
  assert.equal(b, other); assert.equal(c.entries['2027-01-01'].status, 'Missed');
  assert.deepEqual(M.applyNotes([a], notes)[0], a, 'the same note twice adds nothing');
  assert.equal(M.applyNotes([habit('s', 'x', { auto: { app: 'jlpt', source: 'speaking' } })], notes)[0].entries[day], undefined, 'a source that does not match is ignored');
});

// The screens.
const day = M.dayKey();
localStorage.clear();
localStorage.setItem(M.KEY, JSON.stringify({ habits: [habit('w', 'Walk'), habit('s', 'Secret office thing', { office: true, alias: 'Office routine' })] }));
let root;
const mount = async (C) => { root = createRoot(document.getElementById('root')); await act(() => root.render(React.createElement(C, { userId: null, pattern: null, onHabits() {}, onExplore() {} }))); };
const button = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) ?? [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.replace(/^[✓·]/, '')).startsWith(t));
const click = async (t) => { const b = typeof t === 'string' ? button(t) : t; assert.ok(b, String(t)); await act(() => b.click()); };
const input = async (el, value) => act(() => { Object.getOwnPropertyDescriptor((el.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement : dom.window.HTMLInputElement).prototype, 'value').set.call(el, value); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
const folderList = () => [...document.querySelectorAll('ul[aria-label="Folders"] button')];
const goFolder = async (name) => { if (!document.querySelector('ul[aria-label="Folders"]')) await click('Folder:'); await click(folderList().find((b) => b.textContent.startsWith(name))); };
const todayRows = () => [...document.querySelectorAll('section[aria-label="Habits"] li')].map((l) => l.textContent);
dom.window.confirm = () => true;

await test('Habits: one folder title, no chips; the January button adds the setup on tap only', async () => {
  await mount(M.Habits);
  assert.equal(document.querySelector('[aria-label="Show habits of"]'), null, 'no chip rows');
  assert.equal(button('Groups'), undefined, 'no Groups page');
  assert.equal(button('Folder:').textContent.replace('⌄', ''), 'All habits');
  await click('Add my January setup');
  const h = saved().habits;
  assert.equal(h.length, 3); assert.deepEqual(h.find((x) => x.id === 's').group, ['Office']);
  assert.ok(h.every((x) => !Object.keys(x.entries).length), 'no marks added');
  assert.deepEqual([...document.querySelectorAll('section h3')].map((x) => x.textContent), ['Office', 'Study › Languages › Japanese', 'No folder']);
  await goFolder('Japanese');
  assert.equal(button('Folder:').textContent.replace('⌄', ''), 'Study › Languages › Japanese');
  assert.ok(!document.querySelector('ul[aria-label="Folders"]'), 'the folder list closes after a jump');
  assert.ok(!document.body.textContent.includes('Walk') || !document.querySelector('section[aria-label="Habits"]')?.textContent.includes('Walk'));
  assert.equal(document.querySelectorAll('section h3').length, 0, 'one folder, one plain list');
  await act(() => root.unmount());
});

await test('Today: the folder is remembered, and one tick lands on one habit and one day only', async () => {
  await mount(M.Today);
  assert.equal(todayRows().length, 1); assert.ok(todayRows()[0].startsWith('Japanese speaking'));
  await click('Japanese speaking');
  await act(() => root.unmount());
  await mount(M.Today);
  assert.equal(document.querySelector('section[aria-label="Habits"] li button[aria-pressed]').getAttribute('aria-pressed'), 'true');
  const h = saved().habits, jp = h.find((x) => x.id === M.JAN.japanese);
  assert.deepEqual(Object.keys(jp.entries), [day]); assert.equal(jp.entries[day].status, 'Full');
  assert.ok(h.filter((x) => x.id !== M.JAN.japanese).every((x) => !Object.keys(x.entries).length), 'no other habit changed');
  await goFolder('All habits');
  assert.equal(todayRows().length, 3);
  await act(() => root.unmount());
});

await test('Folders: add one, put several habits in it, remove it and keep every habit and record', async () => {
  await mount(M.Habits);
  await click('Folder:');
  await input(document.querySelector('input[aria-label="New folder name"]'), 'Fitness');
  await click('Add');
  await goFolder('Fitness');
  if (!document.querySelector('ul[aria-label="Folders"]')) await click('Folder:'); await click('Put habits here');
  const boxes = () => [...document.querySelectorAll('fieldset label')];
  for (const name of ['Walk', 'Japanese speaking']) await act(() => boxes().find((l) => l.textContent.startsWith(name)).querySelector('input').click());
  assert.deepEqual(saved().habits.find((x) => x.id === 'w').group, ['Fitness']); assert.deepEqual(saved().habits.find((x) => x.id === M.JAN.japanese).group, ['Fitness']);
  await click('Remove');
  const jp = saved().habits.find((x) => x.id === M.JAN.japanese);
  assert.equal(jp.group, undefined); assert.equal(jp.entries[day].status, 'Full'); assert.equal(saved().habits.length, 3);
  assert.ok(!saved().groups.some((g) => g[0] === 'Fitness'));
  // Back where it was, for the next tests.
  const d = saved(); d.habits = d.habits.map((x) => (x.id === M.JAN.japanese ? { ...x, group: M.JAN.study } : x)); localStorage.setItem(M.KEY, JSON.stringify(d));
  await act(() => root.unmount());
});

await test('Paper habits: set in Edit, left off Today, ticked first on the print screen', async () => {
  await mount(M.Habits);
  await goFolder('All habits');
  await click('Walk'); await click('Edit this habit'); await click('Paper');
  assert.equal(saved().habits.find((x) => x.id === 'w').track, 'paper');
  await act(() => root.unmount());
  await mount(M.Today);
  assert.ok(!todayRows().some((r) => r.startsWith('Walk'))); assert.ok(document.body.textContent.includes('1 paper habit here'));
  await act(() => root.unmount());
  await mount(M.Habits);
  await click('Print a sheet');
  const ticked = [...document.querySelectorAll('.ps-habits label')].filter((l) => l.querySelector('input').checked).map((l) => l.textContent);
  assert.deepEqual(ticked, ['Walkpaper']);
  await act(() => root.unmount());
  const d = saved(); d.habits = d.habits.map((x) => { if (x.id !== 'w') return x; const { track, ...rest } = x; return rest; }); localStorage.setItem(M.KEY, JSON.stringify(d));
});

await test('Print: ticked habits only; "With my ticks" shows the one tick on its day; ranges and sets', async () => {
  await mount(M.Habits);
  await goFolder('Japanese');
  await click('Print a sheet');
  assert.ok(button('Make sheet · 1 row'), 'the folder’s habit is ticked');
  await click('A month');
  const want = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  for (let i = 0; i < 24 && document.querySelector('.ps-month b').textContent !== want; i++) await click('Month before');
  await click('Empty boxes'); await click('Rows');
  assert.ok(document.querySelector('.ps-live .month-paper'), 'the sheet shows on the screen itself');
  await click('Full-size preview');
  const paper = () => document.querySelector('.month-overlay .month-paper');
  assert.ok(!paper().textContent.includes('Office routine') && !paper().textContent.includes('Walk') && paper().textContent.includes('Speaking'));
  assert.ok([...paper().querySelectorAll('tbody td')].every((c) => c.textContent === ''), 'blank by default');
  await click('Close preview'); await click('With my ticks'); await click('Full-size preview');
  const cells = [...paper().querySelectorAll('tbody td')];
  assert.equal(cells.filter((c) => c.textContent === '✓').length, 1);
  assert.equal(cells.findIndex((c) => c.textContent === '✓'), Number(day.slice(8)) - 1, 'on its own date');
  await click('Close preview');
  // A parent folder's sheet: tick habits from two folders.
  await click('None');
  const box = (t) => [...document.querySelectorAll('.ps-habits label')].find((l) => l.textContent.startsWith(t)).querySelector('input');
  await act(() => box('Secret office thing').click()); await act(() => box('Japanese speaking').click());
  await click('Empty boxes'); await click('A4 wide'); await click('21 days');
  await input(document.querySelector('.ps-dates input'), '2027-01-04');
  await click('Full-size preview');
  assert.equal(paper().querySelector('h1').textContent, '4–24 January 2027');
  assert.deepEqual([...paper().querySelectorAll('tbody th')].map((t) => t.firstChild.textContent), ['Office routine', 'Speaking'], 'one row each, folder by folder');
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
  // Save as set: next time it is one tap.
  await click('A month'); await click('A4 tall'); await click('Calendar');
  await input(document.querySelector('input[aria-label="Name for this set"]'), 'Study + office');
  await click('Save as set');
  assert.deepEqual(JSON.parse(localStorage.getItem('astrocyte.sheet.v1')).sets.map((s) => [s.name, s.pick.length, s.range, s.tall]), [['Study + office', 2, 'month', true]]);
  await click('None'); assert.ok(button('Choose at least one'));
  await click('Study + office');
  assert.ok(button('Make sheet · 2 rows'));
  await act(() => root.unmount());
});

await test('Start practice: the prompt opens from the habit, Copy and Open are there, Done ticks today', async () => {
  // A fresh day: take today's tick off first.
  const d = saved(); d.habits = d.habits.map((x) => (x.id === M.JAN.japanese ? { ...x, entries: {} } : x)); localStorage.setItem(M.KEY, JSON.stringify(d));
  await mount(M.Habits);
  await goFolder('All habits');
  await click('Japanese speaking'); await click('Edit this habit');
  await input(document.querySelector('textarea[placeholder^="Paste the prompt"]'), 'Role-play ordering at a café, in Japanese.');
  assert.deepEqual(saved().habits.find((x) => x.id === M.JAN.japanese).prompt, { tool: 'chatgpt', text: 'Role-play ordering at a café, in Japanese.' });
  await click('‹');
  assert.ok(document.querySelector('section[aria-label="Practice"] pre').textContent.includes('café'));
  const open = [...document.querySelectorAll('section[aria-label="Practice"] a')].find((a) => a.textContent === 'Open ChatGPT');
  assert.equal(open.getAttribute('href'), 'https://chatgpt.com/'); assert.equal(open.getAttribute('rel'), 'noopener noreferrer');
  assert.ok(button('Copy prompt'));
  await click('Done');
  assert.equal(saved().habits.find((x) => x.id === M.JAN.japanese).entries[day].status, 'Full');
  assert.ok(button('Done today ✓').disabled);
  await act(() => root.unmount());
});
