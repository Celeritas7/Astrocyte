import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { HabitExamples } from './HabitExamples';
import { useBackLayer } from '../lib/backStack';
import './habits.css';
import { ScreenOffDashboard } from '../components/ScreenOffDashboard';
import { HabitCalendar } from '../components/HabitCalendar';
import { HabitPlan, type Plan } from '../components/HabitPlan';
import { HabitMonth } from '../components/HabitMonth';
import { MonthSheet, ThemePick, WeekendPick } from '../components/MonthSheet';
import { SHEET_KEY, SIZES, readChoice, sheetDays, type SheetChoice } from '../lib/ideas';
import { load, save } from '../lib/store';
import { QuickLog } from '../components/QuickLog';
import { syncText, useSyncState } from '../lib/useSync';
import { KEY, eventText, initial, parseHabits, today, useHabits, type Entry, type Habit } from '../lib/habits';
import './habits-theme.css'; // after month-sheet.css, which holds the colours
export { parseHabits };

export function sheetMonth(month: string, offset: number) { const [year, m] = month.split('-').map(Number); const total = year * 12 + m - 1 + offset; return `${Math.floor(total / 12)}-${String(total % 12 + 1).padStart(2, '0')}`; }
const statuses = (h: Habit) => h.kind === 'breaking' ? ['Resisted', 'Replacement used', 'Lapse', 'Not applicable'] : h.office ? ['Screen off confirmed', 'Missed', 'Not at office'] : ['Full', 'Partial', 'Rest', 'Missed'];
export function Habits({ onReview }: { onReview?: () => void } = {}) {
  const store = useHabits();
  const sync = useSyncState();
  const { data, setData, error } = store;
  const [importMessage, setImportMessage] = useState('');
  const [selected, setSelected] = useState(data.habits[0].id);
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today().slice(0,7));
  const [preview, setPreview] = useState(false);
  const [filled, setFilled] = useState(false);
  const [twoUp, setTwoUp] = useState(false);
  const [minimalPrint, setMinimalPrint] = useState(true);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [draft, setDraft] = useState<{ kind: Habit['kind']; name: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<'plan' | 'check' | 'print'>('plan');
  const [printLayout, setPrintLayout] = useState<'cards' | 'table' | 'calendar'>('cards');
  const [cleared, setCleared] = useState<{ id: string; date: string; entry: Entry } | null>(null);
  const [jump, setJump] = useState(0);
  const [choice, setChoice] = useState<SheetChoice>(() => readChoice(load(SHEET_KEY, null)));
  const changeChoice = (c: SheetChoice) => { setChoice(c); save(SHEET_KEY, c); };
  const checkIn = useRef<HTMLElement>(null);
  const checkInHeading = useRef<HTMLHeadingElement>(null);
  const habit = data.habits.find(h => h.id === selected) ?? data.habits[0];
  const plan: Plan = habit.plan ?? {start:'',duration:21,weekdaysOnly:habit.office};
  const entry = habit.entries[date] ?? { status: '', early: '', note: '' };
  useEffect(() => { if (!preview) return; const old = document.title; document.title = 'Routine sheet'; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreview(false); }; window.addEventListener('keydown', key); return () => { document.title = old; window.removeEventListener('keydown', key); }; }, [preview]);
  useBackLayer(preview, () => setPreview(false));
  useEffect(() => { if (!cleared) return; const t = setTimeout(() => setCleared(null), 7000); return () => clearTimeout(t); }, [cleared]);
  useEffect(() => {
    if (!jump) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    checkInHeading.current?.focus({ preventScroll: true });
    checkIn.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  }, [jump]);
  const openCheckIn = (d: string) => { setDate(d); setView('check'); setJump(n => n + 1); };
  const update = (patch: Partial<Habit>) => setData(d => ({ ...d, habits: d.habits.map(h => h.id === habit.id ? { ...h, ...patch } : h) }));
  const record = (patch: Partial<Entry>) => update({ entries: { ...habit.entries, [date]: { ...entry, ...patch } } });
  // Nothing is saved until the new habit has a name.
  const add = () => { const name = draft?.name.trim(); if (!draft || !name) return; const h: Habit = { id: crypto.randomUUID(), name, alias: 'Routine', kind: draft.kind, office: false, issue: '', trigger: '', action: '', suggestion: '', entries: {} }; setData(d => ({ ...d, habits: [...d.habits, h] })); setSelected(h.id); setDraft(null); setEditing(true); };
  const saved = Object.values(habit.entries).filter(e => e.status || e.early || e.note || e.events?.length).length;
  const deleteHabit = () => {
    if (!window.confirm(`Delete "${habit.name}" and its ${saved} saved check-ins? This can't be undone. Export a backup first if you might need it.`)) return;
    const at = data.habits.findIndex(h => h.id === habit.id);
    const rest = data.habits.filter(h => h.id !== habit.id);
    // parseHabits needs at least one habit, so the last one is replaced by a blank starter.
    const habits = rest.length ? rest : [{ ...initial.habits[0], id: crypto.randomUUID(), entries: {} }];
    setData(d => ({ ...d, habits }));
    setSelected((habits[at] ?? habits[habits.length - 1]).id);
    setEditing(false);
  };
  const clearCheckIn = () => {
    const old = habit.entries[date];
    if (!old) return;
    const entries = { ...habit.entries }; delete entries[date];
    update({ entries }); setCleared({ id: habit.id, date, entry: old });
  };
  // Hidden once that date has been filled in again, so Undo can't overwrite a newer entry.
  const canUndo = cleared?.id === habit.id && !habit.entries[cleared.date];
  const undoClear = () => { if (cleared && canUndo) update({ entries: { ...habit.entries, [cleared.date]: cleared.entry } }); setCleared(null); };
  const backup = () => { const url = URL.createObjectURL(new Blob([store.blocked ? (localStorage.getItem(KEY) ?? '') : JSON.stringify(data, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'habit-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const importHabits = async (file?: File) => {
    if (!file || store.blocked) return;
    try {
      if (file.size > 5000000) throw Error('File is too large.');
      const imported = parseHabits(JSON.parse(await file.text()));
      const added = imported.habits.filter(h => !data.habits.some(existing => existing.id === h.id));
      setData(d => ({ ...d, habits: [...d.habits, ...added], labels: imported.labels }));
      if (added.length) setSelected(added[0].id);
      setImportMessage(`${added.length} habits imported. Existing habits and print choices were kept; matching IDs were skipped.`);
    } catch { setImportMessage('Could not import this file. No habits were changed.'); }
  };
  const p = data.privacy;
  // This sheet uses the four plain sizes; "2 on A4" has its own checkbox here.
  const sizes = SIZES.filter((s) => s.id !== 'a5x2'), paper = sizes.find((s) => s.id === choice.size) ?? sizes[1];
  const upright = twoUp || orientation === 'portrait', name = paper.id.toUpperCase();
  const look = <><div className="habit-row month-look" role="group" aria-label="Sheet size">{sizes.map(s => <button type="button" key={s.id} aria-pressed={paper.id === s.id} onClick={() => changeChoice({ ...choice, size: s.id })}>{s.label}</button>)}</div><WeekendPick choice={choice} change={changeChoice}/></>;
  const days = /^\d{4}-\d{2}$/.test(month) ? new Date(Number(month.slice(0,4)), Number(month.slice(5)), 0).getDate() : 31;
  const enableTwoUp = (enabled: boolean) => { setTwoUp(enabled); if (enabled) { setMinimalPrint(true); if (printLayout === 'table') setPrintLayout('calendar'); setFilled(false); } };
  return <div className={`habit-page theme-${choice.theme}`}>
    <div className="habit-eyebrow">Astrocyte · Habits</div><h1>Your habit programs</h1>
    <p className="habit-muted">Build a routine you can check on your phone or keep on paper.</p>
    <ThemePick choice={choice} change={changeChoice}/>
    {error && <p role="alert" className="habit-error">{error}</p>}
    <HabitMonth store={store} choice={choice} onOpen={(id, d) => { setSelected(id); openCheckIn(d); }}/>
    {onReview && <button type="button" className="habit-review" onClick={onReview}>Month review ›</button>}
    <MonthSheet store={store} choice={choice} change={changeChoice}/>
    <label className="habit-field">Your habit<select value={habit.id} onChange={e => setSelected(e.target.value)}>{data.habits.map(h => <option value={h.id} key={h.id}>{h.name}</option>)}</select></label>
    <QuickLog store={store} history/>
    <details className="habit-import"><summary>Import a prepared habit</summary><label className="habit-field">Import habit setup / backup<input type="file" accept=".json,application/json" disabled={store.blocked} onChange={e => { void importHabits(e.target.files?.[0]); e.target.value = ''; }}/></label></details>
    {importMessage && <p role="status">{importMessage}</p>}
    <div className="habit-row">{([['making','+ Make a habit'],['breaking','+ Break a habit']] as const).map(([kind,label]) => <button key={kind} aria-expanded={draft?.kind === kind} onClick={() => setDraft(draft?.kind === kind ? null : { kind, name: draft?.name ?? '' })}>{label}</button>)}</div>
    {draft && <form className="habit-card" onSubmit={e => { e.preventDefault(); add(); }}><label className="habit-field">{draft.kind === 'making' ? 'Name the habit to build' : 'Name the habit to break'}<input autoFocus maxLength={700} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })}/></label><div className="habit-row"><button type="submit" disabled={store.blocked || !draft.name.trim()}>Save habit</button><button type="button" onClick={() => setDraft(null)}>Cancel</button></div></form>}
    <div className="habit-view-switch" role="group" aria-label="Habit views">{([['plan','Program'],['check','Check-in'],['print','Print sheet']] as const).map(([key,label])=><button key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}</div>
    {view === 'plan' && habit.office && habit.kind === 'making' && <ScreenOffDashboard title={habit.name} date={today()} entry={habit.entries[today()] ?? {status:'',early:'',note:''}} completed={Object.values(habit.entries).filter(e=>e.status==='Screen off confirmed').length} disabled={store.blocked}
      onRecord={patch=>{const d=today();update({entries:{...habit.entries,[d]:{...(habit.entries[d] ?? {status:'',early:'',note:''}),...patch}}});}}
      onCalendar={()=>document.getElementById('habit-program-calendar')?.scrollIntoView({behavior:'smooth',block:'start'})} onPrint={()=>setView('print')}/>}
    {view === 'plan' && <section id="habit-program-calendar" className="habit-program"><div className="habit-plan-controls"><label className="habit-field">Plan start<input type="date" value={plan.start} onChange={e=>update({plan:{...plan,start:e.target.value}})}/></label><label className="habit-field">Plan length<select value={plan.duration} onChange={e=>update({plan:{...plan,duration:Number(e.target.value)}})}>{[7,14,21,28].map(n=><option key={n} value={n}>{n} days</option>)}</select></label><label className="habit-check"><input type="checkbox" checked={plan.weekdaysOnly} onChange={e=>update({plan:{...plan,weekdaysOnly:e.target.checked}})}/>Weekdays only</label></div>
    {!plan.start && <div className="habit-start"><span><b>Ready to begin?</b> Start today, or choose another date above.</span><button onClick={()=>update({plan:{...plan,start:today()}})}>Start today</button></div>}
    <HabitPlan plan={plan} title={habit.name} action={habit.action} kind={habit.kind} entries={habit.entries} today={today()} onSelect={openCheckIn}/>
    </section>}
    <details className="habit-card" open={editing || undefined}><summary>Habit details &amp; editor</summary><div className="habit-eyebrow">{habit.kind === 'making' ? 'Making ↑' : 'Breaking ↓'}</div><h2>{habit.name}</h2>
      <p><strong>Issue</strong><br/>{habit.issue || 'Add the obstacle you want to address.'}</p>
      <p><strong>Trigger</strong><br/>{habit.trigger || 'Choose when to act.'}</p><p><strong>{habit.kind === 'breaking' ? 'Replacement action' : 'Action'}</strong><br/>{habit.action || 'Choose a small, specific action.'}</p>
      {habit.suggestion && <p className="habit-tip"><strong>{habit.office ? '30-minute wind-down' : 'Suggestion'}</strong><br/>{habit.suggestion}</p>}
      <button onClick={() => setEditing(!editing)} aria-expanded={editing}>{editing ? 'Close editor' : 'Edit habit / printable name'}</button>
      {editing && <div className="habit-editor"><label className="habit-check"><input type="checkbox" checked={habit.office} onChange={e=>update({office:e.target.checked})}/>Use screen-off dashboard and check-in controls</label>{(['name','alias','issue','trigger','action','suggestion'] as const).map(k => <label className="habit-field" key={k}>{({name:'Habit name',alias:'Printable alias',issue:'Issue',trigger:'Trigger',action:'Action / replacement',suggestion:'Suggestion'})[k]}<textarea maxLength={700} rows={k === 'name' || k === 'alias' ? 1 : 3} value={habit[k]} onChange={e => update({ [k]: e.target.value })}/></label>)}<button className="habit-delete" disabled={store.blocked} onClick={deleteHabit}>Delete this habit</button></div>}
    </details>
    <section ref={checkIn} hidden={view !== 'check'} className="habit-card habit-checkin"><h2 ref={checkInHeading} tabIndex={-1}>Daily check-in</h2><label className="habit-field">Date<input type="date" value={date} max={today()} onChange={e => { if(e.target.value) setDate(e.target.value); }}/></label>
      <div className="habit-statuses">{statuses(habit).map(s => <button key={s} aria-pressed={entry.status === s} className={entry.status === s ? 'selected' : ''} onClick={() => record({ status: s })}>{s}</button>)}</div>
      {habit.office && <label className="habit-field">30-minute suggestion<select value={entry.early} onChange={e => record({ early: e.target.value })}><option value="">Not recorded</option><option>Stopped 30 minutes early</option><option>Screen still needed for work</option><option>Not applicable</option></select></label>}
      <label className="habit-field">{habit.kind === 'breaking' ? 'Urge, trigger or replacement notes' : 'Notes (optional)'}<textarea value={entry.note} maxLength={700} onChange={e => record({ note: e.target.value })}/></label>
      {!!entry.events?.length && <div className="habit-field">Logged with one tap<ul>{entry.events.map(e => <li key={e.id}>{eventText(e)}</li>)}</ul></div>}
      <button onClick={clearCheckIn}>Clear this check-in</button>
      <div role="status">{canUndo && <p className="habit-undo"><span>Check-in cleared ·</span><button onClick={undoClear}>Undo</button></p>}</div>
      <p className="habit-muted" role="status">{error ? 'Not saved' : entry.status ? 'Check-in saved on this device.' : 'No outcome recorded for this date.'}</p>
    </section>
    <section hidden={view !== 'print'} className="habit-card"><h2>Paper sheet</h2><p className="habit-muted">Print a blank tracker or include saved check-ins. Private names are off by default.</p>
      <label className="habit-field">App label<input maxLength={100} value={data.labels.app} onChange={e => setData(d => ({...d, labels: {...d.labels, app: e.target.value}}))}/></label>
      <label className="habit-field">Team label (optional)<input maxLength={100} value={data.labels.team} onChange={e => setData(d => ({...d, labels: {...d.labels, team: e.target.value}}))}/></label>
      <label className="habit-check"><input type="checkbox" disabled={twoUp} checked={minimalPrint} onChange={e=>setMinimalPrint(e.target.checked)}/>Minimal checklist — title and checkboxes</label>
      <label className="habit-check"><input type="checkbox" checked={twoUp} onChange={e=>enableTwoUp(e.target.checked)}/>2 sheets on one {name}</label>
      <label className="habit-field">Page orientation<select disabled={twoUp} value={orientation} onChange={e=>setOrientation(e.target.value as 'portrait' | 'landscape')}><option value="landscape">Landscape — A4 wide</option><option value="portrait">Portrait — A4 tall</option></select></label>
      <label className="habit-field">Sheet format<select value={printLayout} onChange={e=>setPrintLayout(e.target.value as 'cards'|'table'|'calendar')}><option value="calendar">Monthly checkmark calendar</option><option value="cards">Program day cards (01–21)</option><option disabled={twoUp} value="table">Monthly table</option></select></label>
      {printLayout === 'cards' && <p className="habit-muted">Uses the program start date and length. Set them in Program first, or print undated cards.</p>}
      <label className="habit-field">Start month (calendar or table)<input type="month" value={month} onChange={e => { if(e.target.value) setMonth(e.target.value); }}/></label>
      {([['app','Include app label'],['team','Include team label'],['realName','Print real habit name (otherwise use alias)'],['details','Print issue as title, trigger, action and suggestion'],['notes','Print saved personal notes']] as const).map(([key,label]) => <label className="habit-check" key={key}><input type="checkbox" checked={p[key]} onChange={e => setData(d => ({ ...d, privacy: {...d.privacy, [key]: e.target.checked} }))}/>{label}</label>)}
      <label className="habit-check"><input type="checkbox" disabled={twoUp} checked={filled} onChange={e => setFilled(e.target.checked)}/>Include recorded check-ins</label>
      {look}
      <button className="habit-primary" onClick={() => setPreview(true)}>Preview printable sheet</button>
    </section>
    <details className="habit-card"><summary>Saved history · {Object.values(habit.entries).filter(e => e.status).length} outcomes</summary>{Object.entries(habit.entries).sort(([a],[b]) => b.localeCompare(a)).map(([d,e]) => <button className="habit-history" key={d} onClick={() => openCheckIn(d)}>{d} · {e.status || (e.events?.length ? `${e.events.length} logged` : 'Notes only')}</button>)}</details>
    <p className="habit-muted">{syncText(sync)} Print choices stay on this device. The backup file holds habits only. No timed notifications yet.</p>{sync.status !== 'off' && <button disabled={sync.status === 'syncing'} onClick={sync.now}>Sync now</button>} <button onClick={backup}>Export backup (includes private details)</button>
    <details className="habit-card"><summary>Original demo habits</summary><p>Sample data; separate from your habits above.</p><HabitExamples/></details>
    {preview && createPortal(<div className={`habit-print-overlay orientation-${twoUp ? 'portrait' : orientation}${twoUp ? ' two-up' : ''}${minimalPrint ? ' minimal-checklist' : ''}`} role="dialog" aria-modal="true" aria-label="Print preview"><style>{`@media print { @page { size: ${paper.id === 'b5' ? 'JIS-B5' : name} ${upright ? 'portrait' : 'landscape'}; margin: ${(twoUp ? 8 : 12) * paper.scale}mm; } }`}</style><div className="habit-print-toolbar"><label><input type="checkbox" checked={twoUp} onChange={e=>enableTwoUp(e.target.checked)}/>2 sheets on one {name}</label>{twoUp && <p>{printLayout === 'cards' ? 'Two copies of the same program, numbered from day 01.' : 'Selected month on top, next month below.'} Print on {name} portrait at 100% with 1 page per sheet; headers and footers off.</p>}<label><input type="checkbox" checked={minimalPrint} onChange={e=>setMinimalPrint(e.target.checked)}/>Minimal checklist</label><label>Preview orientation <select value={orientation} onChange={e=>setOrientation(e.target.value as 'portrait' | 'landscape')}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label><button autoFocus onClick={() => setPreview(false)}>Close preview</button><button onClick={() => window.print()}>Print / Save as PDF</button><ThemePick choice={choice} change={changeChoice}/>{look}<p>{choice.theme === 'plain' ? '' : 'Colours need "Background graphics" on. '}Turn off browser headers and footers in the print dialog to omit the site URL. Review any sensitive wording in the sheet below.</p></div>
      <div className={`habit-paper-stack theme-${choice.theme} weekends-${choice.weekends}`} style={{ '--scale': paper.scale } as CSSProperties}>{Array.from({length:twoUp ? 2 : 1},(_,copy)=><article key={copy} className="habit-paper">{(p.app || p.team) && <div className="paper-brand">{[p.app && data.labels.app, p.team && data.labels.team].filter(Boolean).join(' · ')}</div>}<div className="paper-kicker">{habit.kind === 'making' ? 'Habit making' : 'Habit breaking'} · {sheetMonth(month, copy)}</div>{habit.office && habit.kind === 'making' ? <header className="screen-sheet-heading"><div><span className="screen-sheet-kicker">Habit maker</span><h1>{(!minimalPrint && p.details && habit.issue.trim()) || (p.realName ? habit.name : habit.alias) || 'Routine sheet'}</h1></div></header> : <h1>{(!minimalPrint && p.details && habit.issue.trim()) || (p.realName ? habit.name : habit.alias) || 'Routine sheet'}</h1>}
      {habit.office && habit.kind === 'making' && <div className="screen-sheet-cues"><span><b>01</b> Finish screen work</span><span><b>02</b> Turn the monitor off</span><span><b>03</b> Tick today's box</span></div>}
      {!minimalPrint && p.details && <div className="paper-plan"><p><b>Trigger:</b> {habit.trigger}</p><p><b>{habit.kind === 'breaking' ? 'Replacement' : 'Action'}:</b> {habit.action}</p><p><b>Suggestion:</b> {habit.suggestion}</p></div>}
      {!minimalPrint && <p className="paper-legend">{statuses(habit).map((s,i) => `${i+1} = ${s}`).join(' · ')}<br/>Blank = not recorded. Rest / not applicable is not a missed day.</p>}
      {printLayout === 'calendar' ? <HabitCalendar month={sheetMonth(month, copy)} entries={filled ? habit.entries : {}} notes={!twoUp && p.notes}/> : printLayout === 'cards' ? <HabitPlan printable plan={plan} title="Daily plan" action={p.details ? habit.action : ''} kind={habit.kind} entries={filled ? habit.entries : {}} today={today()}/> : <table><thead><tr><th>Date</th><th>Outcome / code</th>{habit.office && <th>30-min check*</th>}<th>Notes</th></tr></thead><tbody>{Array.from({length:days},(_,i) => {const d = `${month}-${String(i+1).padStart(2,'0')}`; const e = filled ? habit.entries[d] : undefined; return <tr key={d} className={sheetDays(month)[i]?.weekend ? 'weekend' : undefined}><td>{d}</td><td>{e?.status}</td>{habit.office && <td>{e?.early}</td>}<td>{p.notes ? e?.note : ''}</td></tr>;})}</tbody></table>}
      {!minimalPrint && habit.office && <p className="paper-legend">* Early / Work still needs screen / N/A. Turning the screen off when work ends remains the main check.</p>}
      {!minimalPrint && <div className="paper-review"><b>Review:</b> What helped? What got missed? What will I adjust?<div>________________________________________________________________</div></div>}
      </article>)}</div></div>, document.body)}
  </div>;
}
