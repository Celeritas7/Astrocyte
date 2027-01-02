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
export function MonthSheet({ store, choice, change, folder = null }: { store: HabitStore; choice: SheetChoice; change: (c: SheetChoice) => void; folder?: Filter }) {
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
  // Opened from a folder: its paper habits are ticked; with none, every habit in it.
  useEffect(() => {
    const inside = inUse(data.habits).filter((h) => inFilter(h, folder)), paper = inside.filter((h) => h.track === 'paper');
    change({ ...choice, pick: (paper.length ? paper : inside).map((h) => h.id) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [setName, setSetName] = useState('');
  const start = range === 'month' ? `${month}-01` : from, end = rangeEnd(range, start, to), segs = segments(start, end);
  useEffect(() => {
    if (!open) return;
    const old = document.title; document.title = range === 'month' ? `Calendar ${month}` : `Calendar ${start} to ${end}`;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    return () => { document.title = old; window.removeEventListener('keydown', key); };
  }, [open, month, range, start, end]);

  const groups = allGroups(data), group = liveFilter(data, choice.group), shown = { ...choice, group, pick: choice.pick ?? [] };
  const every = inUse(data.habits), picked = choice.pick ?? [], own = every.filter((h) => picked.includes(h.id)), ideas = ideasLeft(data.habits), rows = sheetRows(data.habits, shown, data.privacy.realName);
  const byFolder = [...groups.map((g) => ({ title: groupName(g), list: every.filter((h) => h.group && groupName(h.group) === groupName(g)) })), { title: groups.length ? 'No folder' : '', list: every.filter((h) => !h.group?.length) }].filter((x) => x.list.length);
  const setPick = (ids: string[]) => change({ ...choice, pick: ids });
  const size = paperOf(choice), two = size.two && range === 'month', weekends = choice.weekends !== 'hide';
  const fit = Math.min(1, (width - 20) / (size.wide * 3.78)), liveFit = Math.min(1, Math.max(0.2, (liveWidth || 360) - 24) / (size.wide * 3.78)), Sheet = choice.layout === 'calendar' ? CalendarPage : RowsPage;
  const flip = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const pages = two ? [...segs, ...segments(`${nextMonth(month)}-01`, rangeEnd('month', `${nextMonth(month)}-01`))] : segs;
  const date = (label: string, value: string, set: (v: string) => void) => <label>{label}<input type="date" value={value} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) set(e.target.value); }} /></label>;
  const stack = (zoom: number) => (
    <div className={`month-stack theme-${choice.theme}${size.scale < 0.8 ? ' small' : ''}${choice.weekends === 'light' ? ' weekends-light' : ''}${pages.length > 1 && !two ? ' many-pages' : ''}${choice.tall ? ' tall' : ''}`} style={{ '--fit': zoom, '--scale': size.scale, '--wide': size.wide, '--extra': `${size.extra}mm` } as CSSProperties}>
      {pages.map((seg) => <Sheet key={seg.days[0].date} seg={seg} rows={rows} notes={choice.notes} weekends={weekends} marks={choice.marks} />)}
    </div>
  );
  const printNow = () => { setOpen(true); setTimeout(() => { try { window.print(); } catch { /* the preview stays open */ } }, 400); };

  // Quick starts: the two January sheets, one tap each. Before the setup exists, one tap adds it.
  const jp = data.habits.find((h) => h.id === JAN.japanese), office = officeHabit(data.habits);
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const quick = [
    ...choice.sets.map((st) => ({ key: `set-${st.name}`, title: st.name, sub: `${st.pick.length} habit${st.pick.length === 1 ? '' : 's'} · ${st.range === 'month' ? monthName(sheetStart(day)) : st.range === 'days21' ? '21 days' : 'a week'} · ${st.tall ? 'A4 tall' : 'A4 wide'}`,
      on: same(picked, st.pick) && range === st.range && choice.tall === st.tall && choice.layout === st.layout,
      go: () => { setRange(st.range); if (st.range === 'month') setMonth(sheetStart(day)); else setFrom(weekStart(day)); change({ ...choice, pick: st.pick, layout: st.layout, tall: st.tall }); } })),
    jp && !choice.sets.some((st) => same(st.pick, [jp.id])) && { key: 'jp', title: jp.name, sub: `${monthName(sheetStart(day))} · month · A4 tall`, on: range === 'month' && same(picked, [jp.id]) && choice.tall,
      go: () => { setRange('month'); setMonth(sheetStart(day)); change({ ...choice, pick: [jp.id], layout: 'calendar', tall: true, marks: false }); } },
    office && !choice.sets.some((st) => same(st.pick, [office.id])) && { key: 'office', title: `${office.name}, 21 days`, sub: 'Weekdays · A4 tall', on: range === 'days21' && same(picked, [office.id]) && choice.tall,
      go: () => { setRange('days21'); setFrom(weekStart(day)); change({ ...choice, pick: [office.id], layout: 'calendar', tall: true, marks: false, weekends: 'hide' }); } },
  ].filter(Boolean) as { key: string; title: string; sub: string; on: boolean; go: () => void }[];

  return (
    <div className="ps month-card">
      <div className="ps-side">
        {(quick.length > 0 || !hasJanuary(data.habits)) && <div className="ps-quick"><span className="ps-label">Quick start</span><div>
          {quick.map((q) => <button type="button" key={q.key} aria-pressed={q.on} onClick={q.go}><b>{q.title}</b><span>{q.sub}</span></button>)}
          {!hasJanuary(data.habits) && <button type="button" disabled={store.blocked} onClick={() => setData(addJanuary)}><b>Add my January setup</b><span>Japanese speaking + office habit, no days marked</span></button>}
        </div></div>}
        <Step n={1} title="Tick what goes on the sheet">
          {every.length > 0 && <div className="ps-chips" role="group" aria-label="Quick ticks">
            {every.some((h) => h.track === 'paper') && <button type="button" onClick={() => setPick(every.filter((h) => h.track === 'paper').map((h) => h.id))}>Paper habits</button>}
            <button type="button" onClick={() => setPick(every.map((h) => h.id))}>All</button>
            <button type="button" onClick={() => setPick([])}>None</button>
          </div>}
          {byFolder.length ? <div className="ps-habits">{byFolder.map(({ title, list }) => (
            <fieldset key={title || 'all'}>{title ? <legend>{title}</legend> : <legend className="sr-only">Habits</legend>}
              {list.map((h) => <label key={h.id}><input type="checkbox" checked={picked.includes(h.id)} onChange={() => setPick(picked.includes(h.id) ? picked.filter((x) => x !== h.id) : [...picked, h.id])} />{h.name}{h.track === 'paper' && <small>paper</small>}</label>)}
            </fieldset>
          ))}</div> : <p className="ps-note">No habits yet.</p>}
          {own.length > 0 && <form className="ps-save" onSubmit={(e) => { e.preventDefault(); const n = setName.trim().slice(0, 60); if (!n) return;
            const st = { name: n, pick: picked, layout: choice.layout, tall: choice.tall, range: range === 'custom' ? 'month' as const : range };
            change({ ...choice, sets: [...choice.sets.filter((x) => x.name !== n), st].slice(-20) }); setSetName(''); }}>
            <input value={setName} maxLength={60} onChange={(e) => setSetName(e.target.value)} aria-label="Name for this set" placeholder="Name this set, e.g. Study sheet" />
            <button type="submit" disabled={!setName.trim()}>Save as set</button>
          </form>}
          {choice.sets.length > 0 && <details className="ps-sets"><summary>Saved sets · {choice.sets.length}</summary>{choice.sets.map((st) => <div key={st.name}><span>{st.name}</span><button type="button" onClick={() => change({ ...choice, sets: choice.sets.filter((x) => x.name !== st.name) })}>Remove</button></div>)}</details>}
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
            {<details><summary>General ideas · {ideas.filter((i) => choice.ideas.includes(i.id)).length} of {ideas.length} on the page</summary>
              {ideas.map((i) => <label className="habit-check" key={i.id}><input type="checkbox" checked={choice.ideas.includes(i.id)} onChange={() => change({ ...choice, ideas: flip(choice.ideas, i.id) })} />{i.text}{i.weekly ? ' · weekly' : ''}</label>)}
            </details>}
            <Look key={String(open)} choice={choice} change={change} />
          </details>
        </Step>
      </div>
      <div className="ps-sheet">
        <div className="ps-live" ref={live} aria-label="The sheet as it will print">{rows.length ? stack(liveFit) : <p className="ps-note">Tick at least one habit to see the sheet.</p>}</div>
        <div className="ps-actions">
          <button type="button" className="ps-print" disabled={!rows.length} onClick={printNow}>{rows.length ? `Make sheet · ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` : 'Choose at least one'}</button>
          <button type="button" disabled={!rows.length} onClick={() => setOpen(true)}>Full-size preview</button>
        </div>
        <p className="ps-note">{pages.length > 1 && !two ? `${pages.length} pages, one per month. ` : ''}In the print dialog choose {size.paper}, 100%, headers and footers off. Make sheet opens the print dialog; to keep a file, choose “Save as PDF” as the printer.</p>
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
