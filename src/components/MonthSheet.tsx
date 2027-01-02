import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '../lib/backStack';
import { today, type HabitStore } from '../lib/habits';
import { NOTES, SIDE, SIGN_KEY, SIZES, THEMES, WEEKENDS, addDays, nextMonth, paperOf, rangeEnd, rangeWeeks, segments, sheetRows, sheetStart, signOf, spansOf, weekSign, weekStart, ideasLeft, inUse, type RangeDay, type RangeKind, type Segment, type SheetChoice, type SheetRow } from '../lib/ideas';
import { JAN, addJanuary, allGroups, groupName, hasJanuary, inFilter, liveFilter, officeHabit, type Filter } from '../lib/groups';
import './month-sheet.css';

const monthName = (m: string, year = true) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1, 12).toLocaleDateString('en-GB', { month: 'long', ...(year ? { year: 'numeric' } : {}) });

const Notes = () => <div className="month-notes"><b>Keep in mind</b><ul>{NOTES.map((n) => <li key={n}>{n}</li>)}</ul></div>;

interface PageProps { seg: Segment; rows: SheetRow[]; notes: boolean; weekends: boolean; marks: boolean }
/** Day number, with the month when a range crosses into a new one. */
const dayLabel = (d: RangeDay, first: boolean, seg: Segment) => <><strong>{d.n}</strong>{!seg.month && (first || d.n === 1) && <small className="range-month">{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</small>}</>;
const SignKey = ({ marks }: { marks: boolean }) => (marks ? <p className="month-signs">{SIGN_KEY}</p> : null);

/** A wall calendar: each day has one small numbered box per habit, with the key above. */
function CalendarPage({ seg, rows, notes, weekends, marks }: PageProps) {
  const list = rangeWeeks(seg.days, weekends);
  let first = true;
  return (
    <article className={`habit-paper month-paper month-wall${rows.length > 10 ? ' many' : ''}`} style={{ '--weeks': list.length } as CSSProperties}>
      <h1>{seg.title}</h1>
      <ol className="wall-key">{rows.map((r, i) => <li key={r.key}><b>{i + 1}</b> {r.text}{r.weekly && <small> · once a week</small>}{r.breaking && <small> · tick = held off</small>}</li>)}</ol>
      <table>
        <thead><tr>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0, weekends ? 7 : 5).map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>{list.map((week, w) => <tr key={w}>{week.map((d, i) => {
          const label = d && dayLabel(d, first, seg); if (d) first = false;
          return <td key={i} className={i > 4 ? 'weekend' : ''}>{d && <>{label}<div className="wall-boxes">{rows.map((r, j) => { const sign = marks ? signOf(r.habit, d.date) : ''; return <span key={r.key} className={sign ? 'marked' : undefined}>{sign || j + 1}</span>; })}</div></>}</td>;
        })}</tr>)}</tbody>
      </table>
      <SignKey marks={marks} />
      {notes && <Notes />}
    </article>
  );
}

function RowsPage({ seg, rows, notes, weekends, marks }: PageProps) {
  const days = seg.days.filter((d) => weekends || !d.weekend), all = seg.days, spans = spansOf(all);
  let at = 0;
  const weeks = spans.map((n) => { const part = all.slice(at, (at += n)); return { days: part, shown: part.filter((d) => weekends || !d.weekend).length }; }).filter((w) => w.shown > 0);
  return (
    <article className="habit-paper month-paper" style={{ '--rows': rows.length } as CSSProperties}>
      <h1>{seg.title}</h1>
      <table>
        <colgroup><col className="month-name" />{days.map((d) => <col key={d.date} />)}</colgroup>
        <thead><tr><th scope="col">Tick when done</th>{days.map((d, i) => <th key={d.date} scope="col" className={`${d.monday ? 'monday' : ''} ${d.weekend ? 'weekend' : ''}`}><span>{d.letter}</span>{d.n}{!seg.month && (i === 0 || d.n === 1) && <small className="range-month">{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</small>}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key}><th scope="row">{r.text}{r.weekly && <small>once a week</small>}{r.breaking && <small>tick = held off</small>}</th>
            {r.weekly ? weeks.map((w, i) => <td key={i} colSpan={w.shown} className={`week ${i ? 'monday' : ''}`}>{marks ? weekSign(r.habit, w.days) : ''}</td>)
              : days.map((d) => <td key={d.date} className={`${d.monday ? 'monday' : ''} ${d.weekend ? 'weekend' : ''}`}>{marks ? signOf(r.habit, d.date) : ''}</td>)}
          </tr>
        ))}</tbody>
      </table>
      <SignKey marks={marks} />
      {notes && <Notes />}
    </article>
  );
}

interface LookProps { choice: SheetChoice; change: (c: SheetChoice) => void }
export const ThemePick = ({ choice, change }: LookProps) => <div className="habit-row month-look" role="group" aria-label="Theme"><span>Look</span>{THEMES.map(([k, l]) => <button type="button" key={k} aria-pressed={choice.theme === k} onClick={() => change({ ...choice, theme: k })}><i className={`theme-${k}`} aria-hidden="true" />{l}</button>)}</div>;
export const WeekendPick = ({ choice, change }: LookProps) => <div className="habit-row month-look" role="group" aria-label="Weekends"><span>Weekends</span>{WEEKENDS.map(([k, l]) => <button type="button" key={k} aria-pressed={choice.weekends === k} onClick={() => change({ ...choice, weekends: k })}>{l}</button>)}</div>;

function Look({ choice, change }: LookProps) {
  return <>
    <ThemePick choice={choice} change={change} />
    <div className="habit-row month-look" role="group" aria-label="Paper size"><span>Paper</span>{SIZES.map((s) => <button type="button" key={s.id} aria-pressed={choice.size === s.id} onClick={() => change({ ...choice, size: s.id })}>{s.label}</button>)}
      <button type="button" aria-pressed={choice.size === 'custom'} onClick={() => change({ ...choice, size: 'custom' })}>Custom</button></div>
    {choice.size === 'custom' && <div className="habit-row month-look month-custom">{(['Width', 'Height'] as const).map((l, i) => <label key={l}>{l} mm<input type="number" inputMode="numeric" min={SIDE[0]} max={SIDE[1]} defaultValue={choice.custom[i]}
      onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= SIDE[0] && n <= SIDE[1]) change({ ...choice, custom: i ? [choice.custom[0], n] : [n, choice.custom[1]] }); }} /></label>)}<small>{SIDE[0]} to {SIDE[1]} mm</small></div>}
    <WeekendPick choice={choice} change={change} />
  </>;
}

const RANGES: [RangeKind, string][] = [['month', 'A month'], ['days21', '21 days'], ['week', 'A week'], ['custom', 'Pick dates']];
const stepMonth = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); const t = y * 12 + mo - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <section className="ps-card"><h2><span aria-hidden="true">{n}</span>{title}</h2>{children}</section>;
function Seg<T extends string | boolean>({ label, value, items, pick }: { label: string; value: T; items: readonly (readonly [T, string])[]; pick: (v: T) => void }) {
  return <div className="ps-seg" role="group" aria-label={label} style={{ '--n': items.length } as CSSProperties}>{items.map(([k, l]) => <button type="button" key={String(k)} aria-pressed={value === k} onClick={() => pick(k)}>{l}</button>)}</div>;
}

/** Print a calendar: quick starts, three choices, and the sheet itself beside them (below on a phone). Nothing here has to be logged in the app. */
export function MonthSheet({ store, choice, change, onGroups }: { store: HabitStore; choice: SheetChoice; change: (c: SheetChoice) => void; onGroups?: () => void }) {
  const { data, setData } = store;
  const day = today();
  const [month, setMonth] = useState(() => sheetStart(day));
  const [range, setRange] = useState<RangeKind>('month');
  const [from, setFrom] = useState(() => weekStart(day));
  const [to, setTo] = useState(() => addDays(weekStart(day), 27));
  const [open, setOpen] = useState(false);
  const [close, setClose] = useState(false);
  const [width, setWidth] = useState(window.innerWidth);
  const [liveWidth, setLiveWidth] = useState(0);
  const live = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => setWidth(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  useEffect(() => {
    const el = live.current; if (!el) return;
    const measure = () => setLiveWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  }, []);
  useBackLayer(open, () => setOpen(false));
  const start = range === 'month' ? `${month}-01` : from, end = rangeEnd(range, start, to), segs = segments(start, end);
  useEffect(() => {
    if (!open) return;
    const old = document.title; document.title = range === 'month' ? `Calendar ${month}` : `Calendar ${start} to ${end}`;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    return () => { document.title = old; window.removeEventListener('keydown', key); };
  }, [open, month, range, start, end]);

  const groups = allGroups(data), group = liveFilter(data, choice.group), shown = { ...choice, group };
  const every = inUse(data.habits), own = every.filter((h) => inFilter(h, group)), ideas = ideasLeft(data.habits), rows = sheetRows(data.habits, shown, data.privacy.realName);
  const size = paperOf(choice), two = size.two && range === 'month', weekends = choice.weekends !== 'hide';
  const fit = Math.min(1, (width - 20) / (size.wide * 3.78)), liveFit = Math.min(1, Math.max(0.2, (liveWidth || 360) - 24) / (size.wide * 3.78)), Sheet = choice.layout === 'calendar' ? CalendarPage : RowsPage;
  const flip = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const pages = two ? [...segs, ...segments(`${nextMonth(month)}-01`, rangeEnd('month', `${nextMonth(month)}-01`))] : segs;
  const date = (label: string, value: string, set: (v: string) => void) => <label>{label}<input type="date" value={value} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) set(e.target.value); }} /></label>;
  const ungrouped = groups.length > 0 && every.some((h) => !h.group?.length);
  const pickGroup = (g: Filter) => change({ ...choice, group: g });
  const stack = (zoom: number) => (
    <div className={`month-stack theme-${choice.theme}${size.scale < 0.8 ? ' small' : ''}${choice.weekends === 'light' ? ' weekends-light' : ''}${pages.length > 1 && !two ? ' many-pages' : ''}${choice.tall ? ' tall' : ''}`} style={{ '--fit': zoom, '--scale': size.scale, '--wide': size.wide, '--extra': `${size.extra}mm` } as CSSProperties}>
      {pages.map((seg) => <Sheet key={seg.days[0].date} seg={seg} rows={rows} notes={choice.notes} weekends={weekends} marks={choice.marks} />)}
    </div>
  );
  const printNow = () => { setOpen(true); setTimeout(() => { try { window.print(); } catch { /* the preview stays open */ } }, 400); };

  // Quick starts: the two January sheets, one tap each. Before the setup exists, one tap adds it.
  const jp = data.habits.find((h) => h.id === JAN.japanese), office = officeHabit(data.habits);
  const quick = [
    jp && { key: 'jp', title: jp.name, sub: `${monthName(sheetStart(day))} · month · A4 tall`, on: range === 'month' && !!group && groupName(group) === groupName(jp.group ?? []) && choice.tall,
      go: () => { setRange('month'); setMonth(sheetStart(day)); change({ ...choice, group: jp.group?.length ? jp.group : null, off: choice.off.filter((x) => x !== jp.id), layout: 'calendar', tall: true, marks: false }); } },
    office?.group?.length && { key: 'office', title: `${office.name}, 21 days`, sub: 'Weekdays · A4 tall', on: range === 'days21' && !!group && groupName(group) === groupName(office.group) && choice.tall,
      go: () => { setRange('days21'); setFrom(weekStart(day)); change({ ...choice, group: office.group!, off: choice.off.filter((x) => x !== office.id), layout: 'calendar', tall: true, marks: false, weekends: 'hide' }); } },
  ].filter(Boolean) as { key: string; title: string; sub: string; on: boolean; go: () => void }[];

  return (
    <div className="ps month-card">
      <div className="ps-side">
        {(quick.length > 0 || !hasJanuary(data.habits)) && <div className="ps-quick"><span className="ps-label">Quick start</span><div>
          {quick.map((q) => <button type="button" key={q.key} aria-pressed={q.on} onClick={q.go}><b>{q.title}</b><span>{q.sub}</span></button>)}
          {!hasJanuary(data.habits) && <button type="button" disabled={store.blocked} onClick={() => setData(addJanuary)}><b>Add my January setup</b><span>Japanese speaking + office habit, no days marked</span></button>}
        </div></div>}
        <Step n={1} title="What to print">
          <div className="ps-chips" role="group" aria-label="Group">
            <button type="button" aria-pressed={group === null} onClick={() => pickGroup(null)}>All habits</button>
            {groups.map((g) => <button type="button" key={groupName(g)} aria-pressed={!!group && groupName(group) === groupName(g)} onClick={() => pickGroup(g)}>{groupName(g)}</button>)}
            {ungrouped && <button type="button" aria-pressed={group?.length === 0} onClick={() => pickGroup([])}>No group</button>}
            {onGroups && <button type="button" className="ps-add" onClick={onGroups}>{groups.length ? '+ Groups' : '+ Make a group'}</button>}
          </div>
          {own.length > 0 ? <fieldset className="ps-habits"><legend className="sr-only">Habits on the page</legend>
            {own.map((h) => <label key={h.id}><input type="checkbox" checked={!choice.off.includes(h.id)} onChange={() => change({ ...choice, off: flip(choice.off, h.id) })} />{h.name}</label>)}
          </fieldset> : <p className="ps-note">{group !== null ? 'No habits in this group yet.' : 'No habits yet.'}</p>}
        </Step>
        <Step n={2} title="Which days">
          <Seg label="Days to print" value={range} items={RANGES} pick={setRange} />
          {range === 'month' ? <div className="ps-month"><button type="button" aria-label="Month before" onClick={() => setMonth(stepMonth(month, -1))}>‹</button><b>{monthName(month)}</b><button type="button" aria-label="Month after" onClick={() => setMonth(stepMonth(month, 1))}>›</button></div>
            : <div className="ps-dates">{date(range === 'custom' ? 'From' : 'First day', from, setFrom)}{range === 'custom' && date('To', to, setTo)}<small>{segs.length > 1 ? `${segs.length} sheets, one per month` : segs[0]?.title}</small></div>}
        </Step>
        <Step n={3} title="The sheet">
          <div className="ps-two">
            <Seg label="What is in the boxes" value={choice.marks} items={[[false, 'Empty boxes'], [true, 'With my ticks']] as const} pick={(v) => change({ ...choice, marks: v })} />
            <Seg label="Page" value={choice.tall} items={[[true, 'A4 tall'], [false, 'A4 wide']] as const} pick={(v) => change({ ...choice, tall: v })} />
          </div>
          <Seg label="Page layout" value={choice.layout} items={[['calendar', 'Calendar'], ['rows', 'Rows']] as const} pick={(v) => change({ ...choice, layout: v })} />
          <details className="habit-form ps-more"><summary>More: paper size, colours, weekends, names</summary>
            <label className="habit-check month-privacy"><input type="checkbox" checked={data.privacy.realName} onChange={(e) => setData((d) => ({ ...d, privacy: { ...d.privacy, realName: e.target.checked } }))} /><span>Print the real names{!data.privacy.realName && own.length > 0 && <small className="block">Off: they are printed as {[...new Set(own.map((h) => `“${h.alias.trim() || 'Routine'}”`))].slice(0, 3).join(', ')}</small>}</span></label>
            <label className="habit-check"><input type="checkbox" checked={choice.notes} onChange={() => change({ ...choice, notes: !choice.notes })} />Add the {NOTES.length} mindset notes at the bottom</label>
            {group === null && <details><summary>General ideas · {ideas.filter((i) => choice.ideas.includes(i.id)).length} of {ideas.length} on the page</summary>
              {ideas.map((i) => <label className="habit-check" key={i.id}><input type="checkbox" checked={choice.ideas.includes(i.id)} onChange={() => change({ ...choice, ideas: flip(choice.ideas, i.id) })} />{i.text}{i.weekly ? ' · weekly' : ''}</label>)}
            </details>}
            <Look key={String(open)} choice={choice} change={change} />
          </details>
        </Step>
      </div>
      <div className="ps-sheet">
        <div className="ps-live" ref={live} aria-label="The sheet as it will print">{rows.length ? stack(liveFit) : <p className="ps-note">Choose at least one habit to see the sheet.</p>}</div>
        <div className="ps-actions">
          <button type="button" className="ps-print" disabled={!rows.length} onClick={printNow}>{rows.length ? `Print or save as PDF · ${rows.length} ${rows.length === 1 ? 'habit' : 'habits'}` : 'Choose at least one'}</button>
          <button type="button" disabled={!rows.length} onClick={() => setOpen(true)}>Full-size preview</button>
        </div>
        <p className="ps-note">{pages.length > 1 && !two ? `${pages.length} pages, one per month. ` : ''}In the print dialog choose {size.paper}, 100%, headers and footers off. To keep a file, choose “Save as PDF” as the printer.</p>
      </div>
      {open && createPortal(
        <div className="habit-print-overlay month-overlay" role="dialog" aria-modal="true" aria-label="Calendar preview">
          <style>{`@media print { @page { size: ${size.page}; margin: ${10 * size.scale}mm; } }`}</style>
          <div className="habit-print-toolbar"><button type="button" autoFocus onClick={() => setOpen(false)}>Close preview</button><button type="button" onClick={() => window.print()}>Print / Save as PDF</button>{fit < 1 && <button type="button" aria-pressed={close} onClick={() => setClose(!close)}>{close ? 'Whole page' : 'Zoom in'}</button>}<Look choice={choice} change={change} /><p>{two ? 'This month and the next one, to cut apart. ' : ''}{pages.length > 1 && !two ? `${pages.length} pages, one per month. ` : ''}In the print dialog choose {size.paper}{choice.size === 'custom' ? ', landscape' : ''}, 100%, headers and footers off.{choice.theme === 'plain' ? '' : ' Colours need "Background graphics" on.'}{size.scale < 0.65 ? ' On paper this small the print is very fine.' : ''}</p></div>
          <div className="month-scroll">{stack(close ? 1 : fit)}</div>
        </div>, document.body)}
    </div>
  );
}
