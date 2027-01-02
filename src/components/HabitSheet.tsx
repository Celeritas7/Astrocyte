import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '../lib/backStack';
import { statuses, today, type Habit, type HabitStore } from '../lib/habits';
import { SIZES, sheetDays, type SheetChoice } from '../lib/ideas';
import { HabitCalendar } from './HabitCalendar';
import { HabitPlan, type Plan } from './HabitPlan';
import { ThemePick, WeekendPick } from './MonthSheet';

export function sheetMonth(month: string, offset: number) { const [year, m] = month.split('-').map(Number); const total = year * 12 + m - 1 + offset; return `${Math.floor(total / 12)}-${String(total % 12 + 1).padStart(2, '0')}`; }

/** A paper sheet for one habit: blank, or with what is recorded. Private names are off by default. */
export function HabitSheet({ habit, plan, store, choice, change }: { habit: Habit; plan: Plan; store: HabitStore; choice: SheetChoice; change: (c: SheetChoice) => void }) {
  const { data, setData } = store;
  const [month, setMonth] = useState(today().slice(0, 7));
  const [preview, setPreview] = useState(false);
  const [filled, setFilled] = useState(false);
  const [twoUp, setTwoUp] = useState(false);
  const [minimalPrint, setMinimalPrint] = useState(true);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [printLayout, setPrintLayout] = useState<'cards' | 'table' | 'calendar'>('calendar');
  useEffect(() => { if (!preview) return; const old = document.title; document.title = 'Routine sheet'; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreview(false); }; window.addEventListener('keydown', key); return () => { document.title = old; window.removeEventListener('keydown', key); }; }, [preview]);
  useBackLayer(preview, () => setPreview(false));
  const p = data.privacy;
  // This sheet uses the four plain sizes; "2 on A4" has its own checkbox here.
  const sizes = SIZES.filter((s) => s.id !== 'a5x2'), paper = sizes.find((s) => s.id === choice.size) ?? sizes[1];
  const upright = twoUp || orientation === 'portrait', name = paper.id.toUpperCase();
  const look = <><ThemePick choice={choice} change={change}/><div className="habit-row month-look" role="group" aria-label="Sheet size"><span>Paper</span>{sizes.map(s => <button type="button" key={s.id} aria-pressed={paper.id === s.id} onClick={() => change({ ...choice, size: s.id })}>{s.label}</button>)}</div><WeekendPick choice={choice} change={change}/></>;
  const days = new Date(Number(month.slice(0,4)), Number(month.slice(5)), 0).getDate();
  const enableTwoUp = (enabled: boolean) => { setTwoUp(enabled); if (enabled) { setMinimalPrint(true); if (printLayout === 'table') setPrintLayout('calendar'); setFilled(false); } };
  return <>
    <section className="habit-card">
      <label className="habit-field">App label<input maxLength={100} value={data.labels.app} onChange={e => setData(d => ({...d, labels: {...d.labels, app: e.target.value}}))}/></label>
      <label className="habit-field">Team label (optional)<input maxLength={100} value={data.labels.team} onChange={e => setData(d => ({...d, labels: {...d.labels, team: e.target.value}}))}/></label>
      <label className="habit-check"><input type="checkbox" disabled={twoUp} checked={minimalPrint} onChange={e=>setMinimalPrint(e.target.checked)}/>Minimal checklist — title and checkboxes</label>
      <label className="habit-check"><input type="checkbox" checked={twoUp} onChange={e=>enableTwoUp(e.target.checked)}/>2 sheets on one {name}</label>
      <label className="habit-field">Page orientation<select disabled={twoUp} value={orientation} onChange={e=>setOrientation(e.target.value as 'portrait' | 'landscape')}><option value="landscape">Landscape — A4 wide</option><option value="portrait">Portrait — A4 tall</option></select></label>
      <label className="habit-field">Sheet format<select value={printLayout} onChange={e=>setPrintLayout(e.target.value as 'cards'|'table'|'calendar')}><option value="calendar">Monthly checkmark calendar</option><option value="cards">Program day cards (01–21)</option><option disabled={twoUp} value="table">Monthly table</option></select></label>
      {printLayout === 'cards' && <p className="habit-muted">Uses the program start date and length. Set them in the plan first, or print undated cards.</p>}
      <label className="habit-field">Start month (calendar or table)<input type="month" value={month} onChange={e => { if(e.target.value) setMonth(e.target.value); }}/></label>
      {([['app','Include app label'],['team','Include team label'],['realName','Print real habit name (otherwise the printed name)'],['details','Print issue as title, trigger, action and suggestion'],['notes','Print saved personal notes']] as const).map(([key,label]) => <label className="habit-check" key={key}><input type="checkbox" checked={p[key]} onChange={e => setData(d => ({ ...d, privacy: {...d.privacy, [key]: e.target.checked} }))}/>{label}</label>)}
      <label className="habit-check"><input type="checkbox" disabled={twoUp} checked={filled} onChange={e => setFilled(e.target.checked)}/>Include recorded check-ins</label>
      {look}
      <button type="button" className="habit-primary" onClick={() => setPreview(true)}>Preview printable sheet</button>
    </section>
    {preview && createPortal(<div className={`habit-print-overlay orientation-${twoUp ? 'portrait' : orientation}${twoUp ? ' two-up' : ''}${minimalPrint ? ' minimal-checklist' : ''}`} role="dialog" aria-modal="true" aria-label="Print preview"><style>{`@media print { @page { size: ${paper.id === 'b5' ? 'JIS-B5' : name} ${upright ? 'portrait' : 'landscape'}; margin: ${(twoUp ? 8 : 12) * paper.scale}mm; } }`}</style><div className="habit-print-toolbar"><label><input type="checkbox" checked={twoUp} onChange={e=>enableTwoUp(e.target.checked)}/>2 sheets on one {name}</label>{twoUp && <p>{printLayout === 'cards' ? 'Two copies of the same program, numbered from day 01.' : 'Selected month on top, next month below.'} Print on {name} portrait at 100% with 1 page per sheet; headers and footers off.</p>}<label><input type="checkbox" checked={minimalPrint} onChange={e=>setMinimalPrint(e.target.checked)}/>Minimal checklist</label><label>Preview orientation <select value={orientation} onChange={e=>setOrientation(e.target.value as 'portrait' | 'landscape')}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label><button autoFocus onClick={() => setPreview(false)}>Close preview</button><button onClick={() => window.print()}>Print / Save as PDF</button>{look}<p>{choice.theme === 'plain' ? '' : 'Colours need "Background graphics" on. '}Turn off browser headers and footers in the print dialog to omit the site URL. Review any sensitive wording in the sheet below.</p></div>
      <div className={`habit-paper-stack theme-${choice.theme} weekends-${choice.weekends}`} style={{ '--scale': paper.scale } as CSSProperties}>{Array.from({length:twoUp ? 2 : 1},(_,copy)=><article key={copy} className="habit-paper">{(p.app || p.team) && <div className="paper-brand">{[p.app && data.labels.app, p.team && data.labels.team].filter(Boolean).join(' · ')}</div>}<div className="paper-kicker">{habit.kind === 'making' ? 'Habit making' : 'Habit breaking'} · {sheetMonth(month, copy)}</div>{habit.office && habit.kind === 'making' ? <header className="screen-sheet-heading"><div><span className="screen-sheet-kicker">Habit maker</span><h1>{(!minimalPrint && p.details && habit.issue.trim()) || (p.realName ? habit.name : habit.alias) || 'Routine sheet'}</h1></div></header> : <h1>{(!minimalPrint && p.details && habit.issue.trim()) || (p.realName ? habit.name : habit.alias) || 'Routine sheet'}</h1>}
      {habit.office && habit.kind === 'making' && <div className="screen-sheet-cues"><span><b>01</b> Finish screen work</span><span><b>02</b> Turn the monitor off</span><span><b>03</b> Tick today's box</span></div>}
      {!minimalPrint && p.details && <div className="paper-plan"><p><b>Trigger:</b> {habit.trigger}</p><p><b>{habit.kind === 'breaking' ? 'Replacement' : 'Action'}:</b> {habit.action}</p><p><b>Suggestion:</b> {habit.suggestion}</p></div>}
      {!minimalPrint && <p className="paper-legend">{statuses(habit).map((s,i) => `${i+1} = ${s}`).join(' · ')}<br/>Blank = not recorded. Rest / not applicable is not a missed day.</p>}
      {printLayout === 'calendar' ? <HabitCalendar month={sheetMonth(month, copy)} entries={filled ? habit.entries : {}} notes={!twoUp && p.notes}/> : printLayout === 'cards' ? <HabitPlan printable plan={plan} title="Daily plan" action={p.details ? habit.action : ''} kind={habit.kind} entries={filled ? habit.entries : {}} today={today()}/> : <table><thead><tr><th>Date</th><th>Outcome / code</th>{habit.office && <th>30-min check*</th>}<th>Notes</th></tr></thead><tbody>{Array.from({length:days},(_,i) => {const d = `${month}-${String(i+1).padStart(2,'0')}`; const e = filled ? habit.entries[d] : undefined; return <tr key={d} className={sheetDays(month)[i]?.weekend ? 'weekend' : undefined}><td>{d}</td><td>{e?.status}</td>{habit.office && <td>{e?.early}</td>}<td>{p.notes ? e?.note : ''}</td></tr>;})}</tbody></table>}
      {!minimalPrint && habit.office && <p className="paper-legend">* Early / Work still needs screen / N/A. Turning the screen off when work ends remains the main check.</p>}
      {!minimalPrint && <div className="paper-review"><b>Review:</b> What helped? What got missed? What will I adjust?<div>________________________________________________________________</div></div>}
      </article>)}</div></div>, document.body)}
  </>;
}
