// Invented stays for the autopilot tests and screenshots. No real places or times.
const P = { home: ['Home', 'home'], office: ['Office', 'office'], shop: ['Corner shop', 'out'], cafe: ['Cafe Mori', 'cafe'], gym: ['Gym', 'out'], book: ['Book shop', 'out'], park: ['River park', 'out'] };
/** Tokyo wall time → ISO UTC. Hours past 24 run into the next day. */
export const jst = (day, time) => {
  const [y, m, d] = day.split('-').map(Number), [h, min] = time.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, h - 9, min)).toISOString();
};
/** place null = a stop with no name at all. */
export const stay = (day, from, to, place) => ({
  since: jst(day, from), until: to && jst(day, to), dur: null, source_app: 'akatsuki', anchor_label: null,
  place_id: place && place, place_label: place && P[place][0], class: place && P[place][1],
});
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dow = (day) => new Date(day + 'T00:00:00Z').getUTCDay();
/** One work day: home → office → via (`stop` minutes each) → home, asleep until the next morning's 07:50. */
export const workday = (day, { leave = '18:10', via = ['shop'], out = '08:10', stop = 10 } = {}) => {
  const [h, m] = leave.split(':').map(Number);
  let t = h * 60 + m;
  const at = (x) => `${Math.floor(x / 60)}:${x % 60}`;
  const rows = [stay(day, '0:00', out, 'home'), stay(day, '9:00', leave, 'office')];
  for (const v of via) { rows.push(stay(day, at(t + 10), at(t + 10 + stop), v)); t += 10 + stop; }
  rows.push(stay(day, at(t + 15), '24:00', 'home'));
  return rows;
};
/** `n` days ending on `last`. `plan(day, i)` gives the options for each weekday. */
export const days = (last, n, plan) => Array.from({ length: n }, (_, i) => addDays(last, i - n + 1))
  .flatMap((d, i) => (dow(d) % 6 === 0 ? [stay(d, '0:00', '24:00', 'home')] : workday(d, plan(d, i))));
