import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '../lib/backStack';
import { today, type HabitStore } from '../lib/habits';
import { IDEAS, NOTES, SIDE, SIZES, THEMES, WEEKENDS, monthWeeks, named, nextMonth, paperOf, sheetDays, sheetRows, sheetStart, weekSpans, weekdaySpans, type SheetChoice, type SheetRow } from '../lib/ideas';
import './month-sheet.css';

const monthName = (m: string, year = true) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1, 12).toLocaleDateString('en-GB', { month: 'long', ...(year ? { year: 'numeric' } : {}) });

const Notes = () => <div className="month-notes"><b>Keep in mind</b><ul>{NOTES.map((n) => <li key={n}>{n}</li>)}</ul></div>;

interface PageProps { month: string; rows: SheetRow[]; notes: boolean; weekends: boolean }

/** A wall calendar: each day has one small numbered box per habit, with the key above. */
function CalendarPage({ month, rows, notes, weekends }: PageProps) {
  const list = monthWeeks(month, weekends);
  return (
    <article className={`habit-paper month-paper month-wall${rows.length > 12 ? ' many' : ''}`} style={{ '--weeks': list.length } as CSSProperties}>
      <h1>{monthName(month)}</h1>
      <ol className="wall-key">{rows.map((r, i) => <li key={r.key}><b>{i + 1}</b> {r.text}{r.weekly && <small> · once a week</small>}{r.breaking && <small> · tick = held off</small>}</li>)}</ol>
      <table>
        <thead><tr>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0, weekends ? 7 : 5).map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{list.map((week, w) => <tr key={w}>{week.map((n, i) => (
          <td key={i} className={i > 4 ? 'weekend' : ''}>{n && <><strong>{n}</strong><div className="wall-boxes">{rows.map((r, j) => <span key={r.key}>{j + 1}</span>)}</div></>}</td>
        ))}</tr>)}</tbody>
      </table>
      {notes && <Notes />}
    </article>
  );
}

function RowsPage({ month, rows, notes, weekends }: PageProps) {
  const days = sheetDays(month).filter((d) => weekends || !d.weekend), weeks = weekends ? weekSpans(month) : weekdaySpans(month);
  return (
    <article className="habit-paper month-paper" style={{ '--rows': rows.length } as CSSProperties}>
      <h1>{monthName(month)}</h1>
      <table>
        <colgroup><col className="month-name" />{days.map((d) => <col key={d.n} />)}</colgroup>
        <thead><tr><th scope="col">Tick when done</th>{days.map((d) => <th key={d.n} scope="col" className={`${d.monday ? 'monday' : ''} ${d.weekend ? 'weekend' : ''}`}><span>{d.letter}</span>{d.n}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key}><th scope="row">{r.text}{r.weekly && <small>once a week</small>}{r.breaking && <small>tick = held off</small>}</th>
            {r.weekly ? weeks.map((n, i) => <td key={i} colSpan={n} className={`week ${i ? 'monday' : ''}`} />) : days.map((d) => <td key={d.n} className={`${d.monday ? 'monday' : ''} ${d.weekend ? 'weekend' : ''}`} />)}
          </tr>
        ))}</tbody>
      </table>
      {notes && <Notes />}
    </article>
  );
}

interface LookProps { choice: SheetChoice; change: (c: SheetChoice) => void }
export const ThemePick = ({ choice, change }: LookProps) => <div className="habit-row month-look" role="group" aria-label="Theme">{THEMES.map(([k, l]) => <button type="button" key={k} aria-pressed={choice.theme === k} onClick={() => change({ ...choice, theme: k })}><i className={`theme-${k}`} aria-hidden="true" />{l}</button>)}</div>;
export const WeekendPick = ({ choice, change }: LookProps) => <div className="habit-row month-look" role="group" aria-label="Weekends"><span>Weekends</span>{WEEKENDS.map(([k, l]) => <button type="button" key={k} aria-pressed={choice.weekends === k} onClick={() => change({ ...choice, weekends: k })}>{l}</button>)}</div>;

/** The Habits page has its own theme buttons at the top, so only the preview repeats them. */
function Look({ choice, change, theme = false }: LookProps & { theme?: boolean }) {
  return <>
    {theme && <ThemePick choice={choice} change={change} />}
    <div className="habit-row month-look" role="group" aria-label="Paper size">{SIZES.map((s) => <button type="button" key={s.id} aria-pressed={choice.size === s.id} onClick={() => change({ ...choice, size: s.id })}>{s.label}</button>)}
      <button type="button" aria-pressed={choice.size === 'custom'} onClick={() => change({ ...choice, size: 'custom' })}>Custom</button></div>
    {choice.size === 'custom' && <div className="habit-row month-look month-custom">{(['Width', 'Height'] as const).map((l, i) => <label key={l}>{l} mm<input type="number" inputMode="numeric" min={SIDE[0]} max={SIDE[1]} defaultValue={choice.custom[i]}
      onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= SIDE[0] && n <= SIDE[1]) change({ ...choice, custom: i ? [choice.custom[0], n] : [n, choice.custom[1]] }); }} /></label>)}<small>{SIDE[0]} to {SIDE[1]} mm</small></div>}
    <WeekendPick choice={choice} change={change} />
  </>;
}

/** Choose habits and ideas, print one page for the month, tick with a pen. Nothing here has to be logged in the app. */
export function MonthSheet({ store, choice, change }: { store: HabitStore; choice: SheetChoice; change: (c: SheetChoice) => void }) {
  const { data, setData } = store;
  const day = today(), months = [day.slice(0, 7), nextMonth(day)];
  const [month, setMonth] = useState(() => sheetStart(day));
  const [open, setOpen] = useState(false);
  const [close, setClose] = useState(false);
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => { const f = () => setWidth(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  useBackLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const old = document.title; document.title = `Calendar ${month}`;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    return () => { document.title = old; window.removeEventListener('keydown', key); };
  }, [open, month]);

  const own = named(data.habits), rows = sheetRows(data.habits, choice, data.privacy.realName);
  const size = paperOf(choice), two = size.two, weekends = choice.weekends !== 'hide';
  const fit = Math.min(1, (width - 20) / (size.wide * 3.78)), Sheet = choice.layout === 'calendar' ? CalendarPage : RowsPage;
  const flip = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);

  return (
    <section className="habit-card month-card">
      <h2>Paper calendar</h2>
      <p className="habit-muted">One page for the month. Choose what goes on it, print it and tick with a pen.</p>
      {own.length > 0 && <fieldset><legend>Your habits</legend>
        {own.map((h) => <label className="habit-check" key={h.id}><input type="checkbox" checked={!choice.off.includes(h.id)} onChange={() => change({ ...choice, off: flip(choice.off, h.id) })} />{h.name}</label>)}
        <label className="habit-check month-privacy"><input type="checkbox" checked={data.privacy.realName} onChange={(e) => setData((d) => ({ ...d, privacy: { ...d.privacy, realName: e.target.checked } }))} />Print the real names{data.privacy.realName ? '' : ' (now the aliases are printed)'}</label>
      </fieldset>}
      <details open={!own.length || undefined}><summary>Ideas · {IDEAS.filter((i) => choice.ideas.includes(i.id)).length} of {IDEAS.length} on the page</summary>
        {IDEAS.map((i) => <label className="habit-check" key={i.id}><input type="checkbox" checked={choice.ideas.includes(i.id)} onChange={() => change({ ...choice, ideas: flip(choice.ideas, i.id) })} />{i.text}{i.weekly ? ' · weekly' : ''}</label>)}
      </details>
      <label className="habit-check"><input type="checkbox" checked={choice.notes} onChange={() => change({ ...choice, notes: !choice.notes })} />Add the {NOTES.length} mindset notes at the bottom</label>
      <div className="habit-row" role="group" aria-label="Page layout">{([['rows', 'Rows'], ['calendar', 'Calendar']] as const).map(([k, l]) => <button type="button" key={k} aria-pressed={choice.layout === k} onClick={() => change({ ...choice, layout: k })}>{l}</button>)}</div>
      <div className="habit-row" role="group" aria-label="Month to print">{months.map((m) => <button type="button" key={m} aria-pressed={month === m} onClick={() => setMonth(m)}>{monthName(m, false)}</button>)}</div>
      <Look key={String(open)} choice={choice} change={change} />
      <button type="button" className="habit-primary" disabled={!rows.length} onClick={() => setOpen(true)}>{rows.length ? `Preview calendar · ${rows.length} ${rows.length === 1 ? 'habit' : 'habits'}` : 'Choose at least one'}</button>
      {open && createPortal(
        <div className="habit-print-overlay month-overlay" role="dialog" aria-modal="true" aria-label="Calendar preview">
          <style>{`@media print { @page { size: ${size.page}; margin: ${10 * size.scale}mm; } }`}</style>
          <div className="habit-print-toolbar"><button type="button" autoFocus onClick={() => setOpen(false)}>Close preview</button><button type="button" onClick={() => window.print()}>Print / Save as PDF</button>{fit < 1 && <button type="button" aria-pressed={close} onClick={() => setClose(!close)}>{close ? 'Whole page' : 'Zoom in'}</button>}<Look theme choice={choice} change={change} /><p>{two ? 'This month and the next one, to cut apart. ' : ''}In the print dialog choose {size.paper}{choice.size === 'custom' ? ', landscape' : ''}, 100%, headers and footers off.{choice.theme === 'plain' ? '' : ' Colours need "Background graphics" on.'}{size.scale < 0.65 ? ' On paper this small the print is very fine.' : ''}</p></div>
          <div className="month-scroll"><div className={`month-stack theme-${choice.theme}${size.scale < 0.8 ? ' small' : ''}${choice.weekends === 'light' ? ' weekends-light' : ''}`} style={{ '--fit': close ? 1 : fit, '--scale': size.scale, '--wide': size.wide, '--extra': `${size.extra}mm` } as CSSProperties}>
            {(two ? [month, nextMonth(month)] : [month]).map((m) => <Sheet key={m} month={m} rows={rows} notes={choice.notes} weekends={weekends} />)}
          </div></div>
        </div>, document.body)}
    </section>
  );
}
