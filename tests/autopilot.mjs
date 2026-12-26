import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { addDays, days, jst, stay, workday } from './fake-stays.mjs';
await build({ entryPoints: ['src/lib/autopilot.ts'], outfile: 'tests/.autopilot-test.mjs', bundle: true, platform: 'node', format: 'esm' });
const A = await import('./.autopilot-test.mjs');
await unlink('tests/.autopilot-test.mjs');
const test = (name, fn) => { fn(); console.log('PASS:', name); };
const FRI = '2026-11-20', night = Date.parse(jst(FRI, '23:00'));
const times = ['18:02', '18:11', '18:19', '18:07', '18:14'];

test('same route 5 days: flagged, with stops, days and times', () => {
  const stays = days(FRI, 14, (d, i) => ({ leave: times[i % 5] }));
  const a = A.analyse(stays, night);
  assert.ok(a.enough && a.flagged);
  assert.deepEqual(a.route.stops, ['Office', 'Corner shop', 'Home']);
  assert.equal(a.strength, 1); assert.equal(a.confidence, 0.78);
  const f = A.toFlag(a);
  assert.equal(f.claim, 'Same stops, same window, 7 of 7 days');
  assert.equal(f.evidence.kind, 'route'); assert.equal(f.evidence.days.length, 7);
  assert.match(f.evidence.days[6].day, /^Fri 20$/); assert.match(f.evidence.days[6].time, /^18:\d\d$/);
  assert.equal(A.toFlag(A.analyse(stays.slice().reverse(), night)).id, f.id, 'order of rows does not matter');
  assert.ok(f.live && f.id > 1e6);
});
test('exactly 5 days, then 4: threshold is met at 4 and not at 3', () => {
  const only = (n) => days(FRI, 14, (d) => (d > addDays(FRI, -n) ? {} : { via: d < '2026-11-16' ? [] : ['gym'], leave: d < '2026-11-12' ? '15:00' : `${10 + Number(d.slice(8)) % 7}:00`, out: `${1 + Number(d.slice(8)) % 5}:0` }));
  const five = A.analyse(only(5), night); // Mon–Fri
  assert.equal(five.route.matched, 5); assert.equal(five.strength, 0.75); assert.ok(five.flagged);
  const four = A.analyse(only(4), night);
  assert.equal(four.route.matched, 4); assert.equal(four.strength, 0.6); assert.ok(four.flagged);
  const three = A.analyse(only(3), night);
  assert.equal(three.route.matched, 3); assert.ok(!three.flagged); assert.equal(A.toFlag(three), null);
});
test('varied routes: no flag', () => {
  const vias = [['shop'], ['gym'], [], ['cafe'], ['book', 'shop']];
  const a = A.analyse(days(FRI, 14, (d, i) => ({ via: vias[i % 5], leave: `${15 + (i % 6)}:0`, out: `${5 + (i % 4)}:0` })), night);
  assert.ok(a.enough && !a.flagged); assert.ok(a.strength < 0.6);
});
test('same stops at scattered times: no flag', () => {
  const a = A.analyse(days(FRI, 14, (d, i) => ({ leave: `${12 + (i % 7)}:30`, out: `${4 + (i % 5)}:0` })), night);
  assert.ok(!a.flagged);
  assert.ok(a.route.evidence.days.some((d) => d.time === null && /same stops, left/.test(d.note)));
});
test('the ±20 minute window: 40 minutes apart counts, 41 does not', () => {
  const run = (last) => A.analyse(days(FRI, 14, (d) => ({ out: `${3 + Number(d.slice(8)) % 5}:0`, leave: d === FRI ? last : d > '2026-11-16' ? '18:00' : `${10 + Number(d.slice(8)) % 5}:0` })), night).route.matched;
  assert.equal(run('18:40'), 4); assert.equal(run('18:41'), 3);
});
test('thin data: under 7 days says so and raises nothing', () => {
  const a = A.analyse(days(FRI, 6, () => ({})), night);
  assert.deepEqual([a.enough, a.days, a.flagged, a.pattern], [false, 6, false, null]);
  assert.equal(A.toFlag(a), null); assert.equal(A.toTrajectory(days(FRI, 6, () => ({})), night), null);
  assert.equal(A.analyse([], night).days, 0);
});
test('unnamed stops: shown as such, lower confidence, never an endpoint', () => {
  const a = A.analyse(days(FRI, 14, () => ({ via: [null], stop: 20 })), night);
  assert.deepEqual(a.route.stops, ['Office', 'unnamed stop', 'Home']);
  assert.equal(a.confidence, 0.68); assert.match(A.toFlag(a).caveat, /1 stop on this route has no name/);
  const eight = A.analyse(days(FRI, 8, () => ({ via: [null], stop: 20 })), night);
  assert.ok(eight.strength >= 0.6 && !eight.flagged, 'an unnamed stop needs more days');
  const anchored = days(FRI, 14, () => ({ via: [null], stop: 20 })).map((s) => (s.place_id ? s : { ...s, anchor_label: 'Kiosk' }));
  assert.equal(A.analyse(anchored, night).route.stops[1], 'Kiosk');
});
const DIFFER = [['shop'], ['gym', null], [], ['cafe'], [null]];
test('same stops: a short stop that is the same every day still reads as same stops', () => {
  const a = A.analyse(days(FRI, 14, (d, i) => ({ leave: times[i % 5] })), night);
  assert.equal(a.route.stopsDiffer, false); assert.deepEqual(a.route.stops, ['Office', 'Corner shop', 'Home']);
  assert.equal(A.claim(a.route), 'Same stops, same window, 7 of 7 days');
  assert.ok(a.route.evidence.days.every((d) => d.short === undefined));
});
test('same start, end and window with different short stops: flagged, and never called same stops', () => {
  const stays = days(FRI, 14, (d, i) => ({ leave: d === '2026-11-17' ? '20:30' : times[i % 5], via: DIFFER[i % 5], out: `${3 + (i % 5)}:0` }));
  const a = A.analyse(stays, night), f = A.toFlag(a);
  assert.equal(a.route.stopsDiffer, true); assert.deepEqual(a.route.stops, ['Office', 'Home']); assert.equal(a.strength, 0.9);
  assert.equal(f.claim, 'Office → Home, same window, 6 of 7 days'); assert.doesNotMatch(f.claim + f.summary, /same stops/i);
  assert.match(f.caveat, /15 minutes or less/); assert.equal(a.confidence, 0.78, 'short unnamed stops cost nothing once left out');
  const tue = f.evidence.days.find((d) => d.day === 'Tue 17'); assert.deepEqual([tue.time, tue.note], [null, 'left 20:30']);
  assert.deepEqual([...new Set(f.evidence.days.filter((d) => d.time).map((d) => d.short))].sort(), [0, 1, 2]);
});
test('a stop over 15 minutes still makes it another route', () => {
  const run = (stop) => A.analyse(days(FRI, 14, (d, i) => ({ via: [['shop'], ['gym'], ['cafe'], ['book'], ['park']][i % 5], stop, out: `${3 + (i % 5)}:0` })), night);
  assert.ok(run(15).flagged); assert.ok(!run(16).flagged);
});
test('a short unnamed stop is not claimed to be the same stop', () => {
  const a = A.analyse(days(FRI, 14, (d, i) => ({ via: [null], leave: '18:00', out: `${3 + (i % 5)}:0` })), night);
  assert.equal(A.claim(a.route), 'Office → Home, same window, 7 of 7 days');
});
test('stays under 5 minutes are skipped and the place around them stays one stay', () => {
  const v = A.toVisits([stay(FRI, '9:00', '12:00', 'office'), stay(FRI, '12:03', '12:07', 'shop'), stay(FRI, '12:10', '18:00', 'office'), stay(FRI, '18:10', '18:15', 'cafe')], night);
  assert.deepEqual(v.map((x) => x.name), ['Office', 'Cafe Mori']);
});
test('midnight and timezone: Tokyo days, whatever the device zone', () => {
  assert.equal(A.tokyoDay(Date.parse('2026-11-19T14:59:00Z')), '2026-11-19');
  assert.equal(A.tokyoDay(Date.parse('2026-11-19T15:00:00Z')), '2026-11-20');
  const g = A.groupByDay(A.toVisits([stay('2026-11-19', '22:00', '32:00', 'home'), stay(FRI, '9:00', '18:00', 'office')], night));
  assert.deepEqual(g.map((d) => [d.day, d.places.map((p) => p.name)]), [['2026-11-19', ['Home']], [FRI, ['Home', 'Office']]]);
  const sliver = A.groupByDay(A.toVisits([stay('2026-11-19', '22:00', '24:03', 'cafe')], night));
  assert.deepEqual(sliver.map((d) => d.day), ['2026-11-19']);
});
test('a route left either side of midnight is one window', () => {
  // Late shifts: leaving 23:50 on some nights, 00:05 (the next Tokyo day) on others; home after midnight.
  const week = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'];
  const stays = week.flatMap((d, i) => { const end = i % 3 === 2 ? '24:05' : '23:50'; return [stay(d, '15:00', end, 'office'), stay(d, '24:30', '32:00', 'home')]; });
  const a = A.analyse(stays, night);
  assert.deepEqual(a.route.stops, ['Office', 'Home']); assert.ok(a.route.matched >= 4);
  assert.match(a.route.window, /^23:50–00:05$/);
});
test('today only counts once the route has happened', () => {
  const noon = Date.parse(jst(FRI, '12:00'));
  const stays = [...days(addDays(FRI, -1), 14, () => ({ out: '8:10' })), stay(FRI, '0:00', '7:00', 'home'), stay(FRI, '9:00', null, 'office')];
  const r = A.analyse(stays, noon).route;
  assert.deepEqual([r.matched, r.sampled], [6, 6]);
});
test('an open stay that was never closed does not invent days', () => {
  const a = A.analyse([stay('2026-11-01', '9:00', null, 'home')], night);
  assert.ok(a.days <= 2);
});
test('two devices overlapping: the later place wins', () => {
  const v = A.toVisits([stay(FRI, '0:00', '20:00', 'home'), stay(FRI, '9:00', '18:00', 'office')], night);
  assert.equal(new Date(v[0].end).toISOString(), jst(FRI, '9:00'));
});
const on = (device, s) => ({ ...s, device });
const list = (v) => v.map((x) => [x.name, new Date(x.start + 9 * 36e5).toISOString().slice(11, 16), new Date(x.end + 9 * 36e5).toISOString().slice(11, 16)]);
test('a short stay inside a long one: the long stay goes on after it', () => {
  const home = on('phone', stay(FRI, '14:00', '22:00', 'home')), cafe = on('tablet', stay(FRI, '18:00', '18:06', 'cafe'));
  const want = [['Home', '14:00', '18:00'], ['Cafe Mori', '18:00', '18:06'], ['Home', '18:06', '22:00']];
  assert.deepEqual(list(A.toVisits([home, cafe], night)), want);
  assert.deepEqual(list(A.toVisits([{ ...home, until: null }, cafe], Date.parse(jst(FRI, '22:00')))), want, 'also while the long stay is still running');
  // Two inside, one inside the other, and one that ends just before the long stay does.
  const more = [home, on('tablet', stay(FRI, '15:00', '17:00', 'park')), on('pc', stay(FRI, '15:30', '16:00', 'gym')), on('tablet', stay(FRI, '21:00', '21:57', 'shop'))];
  assert.deepEqual(list(A.toVisits(more, night)), [['Home', '14:00', '15:00'], ['River park', '15:00', '15:30'], ['Gym', '15:30', '16:00'], ['River park', '16:00', '17:00'], ['Home', '17:00', '21:00'], ['Corner shop', '21:00', '21:57']]);
  assert.deepEqual(list(A.toVisits([home, on('tablet', stay(FRI, '18:00', '18:06', 'home'))], night)), [['Home', '14:00', '22:00']], 'the same place stays one stay');
});
test('two devices overlapping at the edges: the later place takes over, nothing comes back', () => {
  const v = A.toVisits([on('phone', stay(FRI, '10:00', '14:00', 'office')), on('tablet', stay(FRI, '13:00', '16:00', 'cafe')), on('phone', stay(FRI, '15:50', '18:00', 'gym'))], night);
  assert.deepEqual(list(v), [['Office', '10:00', '13:00'], ['Cafe Mori', '13:00', '15:50'], ['Gym', '15:50', '18:00']]);
});
test('a cut night no longer hides the next morning from F1', () => {
  // Every night a tablet records 10 minutes somewhere else while the phone is at home.
  const stays = days(FRI, 14, (d, i) => ({ leave: `${15 + (i % 5)}:0`, out: '8:10' })).map((s) => on('phone', s));
  const cut = [...stays, ...Array.from({ length: 14 }, (_, i) => on('tablet', stay(addDays(FRI, i - 13), `${1 + (i % 5)}:00`, `${1 + (i % 5)}:10`, ['cafe', 'gym', 'book', 'park'][i % 4])))];
  const r = A.analyse(cut, night).route; assert.deepEqual([r.stops, r.window, r.matched], [['Home', 'Office'], '08:10', 7]);
});
test('a normal day does not change', () => {
  const v = list(A.toVisits(workday(FRI).map((s) => on('phone', s)), night));
  assert.deepEqual(v.map((x) => x.slice(0, 2)), [['Home', '00:00'], ['Office', '09:00'], ['Corner shop', '18:20'], ['Home', '18:45']]);
  assert.deepEqual(v.slice(0, 3).map((x) => x[2]), ['08:10', '18:10', '18:30']);
});
test('a phone that went silent at a place: one stay for arrivals and routes, the silence stays unrecorded', () => {
  const list = (v) => v.map((x) => [x.name, x.start, x.end]), t = (h) => Date.parse(jst(FRI, h));
  const cut = [stay(FRI, '9:00', '11:00', 'cafe'), stay(FRI, '13:00', '15:00', 'cafe')], v = A.toVisits(cut, night);
  assert.equal(v.length, 2, 'the 2 silent hours are not filled in'); assert.deepEqual(list(A.joinSilent(v)), [['Cafe Mori', t('9:00'), t('15:00')]]);
  assert.equal(v[0].end, t('11:00'), 'the parts are left as they were');
  const n = (a) => A.joinSilent(A.toVisits(a, night)).length;
  assert.equal(n([stay(FRI, '9:00', '11:00', 'cafe'), stay(FRI, '13:01', '15:00', 'cafe')]), 2, 'over 2 daytime hours is not joined');
  assert.equal(n([stay(FRI, '9:00', '22:30', 'home'), stay(FRI, '30:30', '32:00', 'home')].map((s) => ({ ...s, since: new Date(Date.parse(s.since) - 864e5).toISOString(), until: new Date(Date.parse(s.until) - 864e5).toISOString() }))), 1, 'a silent night is joined');
  const long = A.joinSilent(A.toVisits([stay(FRI, '6:00', '8:00', 'home'), stay(FRI, '17:00', '20:00', 'home')], night));
  assert.deepEqual(long.map((x) => !!x.resumed), [false, true], 'home, a silent day, home: apart, and no arrival time is claimed');
  assert.equal(A.joinSilent(A.toVisits([stay(FRI, '0:00', '1:00', 'cafe'), stay(FRI, '13:01', '15:00', 'cafe')], night))[1].resumed, undefined, 'over 12 hours is a new visit');
  assert.equal(n([stay(FRI, '9:00', '10:00', null), stay(FRI, '12:00', '13:00', null)]), 2, 'unnamed stops may be different places');
  assert.equal(n([stay(FRI, '9:00', '10:00', 'cafe'), stay(FRI, '10:30', '11:00', 'shop'), stay(FRI, '11:30', '13:00', 'cafe')]), 3, 'somewhere else in between');
});
test('silence does not change the route, nor invent an arrival', () => {
  // The office stay ends in a gap at 17:00 and comes back for its last 10 minutes.
  const split = (s) => (s.place_id !== 'office' ? [s] : [{ ...s, until: new Date(Date.parse(s.until) - 70 * 60000).toISOString() }, { ...s, since: new Date(Date.parse(s.until) - 10 * 60000).toISOString() }]);
  const whole = days(FRI, 14, (d, i) => ({ leave: times[i % 5], via: [['shop'], ['gym'], ['cafe'], ['book'], ['park']][i % 5] })), a = A.analyse(whole, night), b = A.analyse(whole.flatMap(split), night);
  assert.deepEqual([b.route.stops, b.route.window, b.route.matched, b.strength], [a.route.stops, a.route.window, a.route.matched, a.strength]);
  // In the park at scattered times, but the phone wakes up at 15:00 each day: 15:00 is not when it was reached.
  const park = Array.from({ length: 10 }, (_, i) => addDays(FRI, -i)).flatMap((d, i) => [stay(d, `${5 + i}:0`, `${5 + i}:20`, 'park'), stay(d, '15:00', '16:00', 'park')]).sort((x, y) => (x.since < y.since ? -1 : 1));
  assert.equal(A.analyse(park, night).samePlace, null);
});
test('same place at the same time on most days, without home and office', () => {
  const stays = Array.from({ length: 10 }, (_, i) => addDays(FRI, i - 9)).flatMap((d, i) => [stay(d, '0:00', `${6 + (i % 5)}:0`, 'home'), ...(i % 4 ? [stay(d, `12:${10 + i}`, '13:00', 'cafe')] : []), stay(d, `${14 + (i % 5)}:0`, '24:00', 'home')]);
  const a = A.analyse(stays, night);
  assert.equal(a.samePlace.stops[0], 'Cafe Mori'); assert.equal(a.samePlace.matched, 7);
  assert.equal(A.claim(a.samePlace), 'Same place, same window, 7 of 10 days');
});
test('new places: only with 14 days to compare with', () => {
  const plan = (d) => ({ via: d === '2026-11-18' ? ['book'] : ['shop'] });
  assert.deepEqual(A.analyse(days(FRI, 14, plan), night).newPlaces, ['Book shop']);
  assert.equal(A.analyse(days(FRI, 10, plan), night).newPlaces, null);
});
test('trajectory uses only what was known each day; wording stays an observation', () => {
  const stays = days(FRI, 20, () => ({}));
  const t = A.toTrajectory(stays, night), a = A.analyse(stays, night);
  assert.equal(t.now, a.strength); assert.equal(t.points.length, 14);
  assert.doesNotMatch(JSON.stringify(A.toFlag(a)), /should|try |avoid|better|bad/i);
  assert.equal(A.ideas(a.route)[0], 'Try a different street home once this week');
  assert.equal(A.weekOf(night), '2026-11-16');
});
