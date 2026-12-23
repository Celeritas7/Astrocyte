import { useEffect, useState } from 'react';
import { addEvent, dayKey, editEvent, eventText, eventTime, isCurrent, isUnnamed, newEvent, removeEvent, runLine, runs, stats, today, type Habit, type HabitStore, type Mark, type Stats } from '../lib/habits';
import { syncLabel, useSyncState } from '../lib/useSync';
import './quick-log.css';

const WORDS: Record<Mark, string> = { done: 'done', part: 'partial', neutral: 'rest or not applicable', lapse: 'gave in', missed: 'missed', logged: 'logged', none: 'nothing logged' };
const letter = (day: string) => 'SMTWTFS'[new Date(`${day}T12:00:00`).getDay()];

function streak(h: Habit, s: Stats) {
  if (h.kind === 'making') return `${s.current} d in a row · best ${s.best}`;
  return `${s.current} d since${s.sinceLapse ? '' : ' first record'} · best ${s.best} · ${s.heldOff} held off`;
}

function Row({ h, store, history }: { h: Habit; store: HabitStore; history: boolean }) {
  const [undo, setUndo] = useState<{ id: string; date: string; at: string; before: string } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(t); }, [undo]);
  const now = today();
  const change = (f: (h: Habit) => Habit) => store.setData(d => ({ ...d, habits: d.habits.map(x => (x.id === h.id ? f(x) : x)) }));
  const events = h.entries[now]?.events ?? [];
  const last = events[events.length - 1];
  const breaking = h.kind === 'breaking';

  const log = (outcome?: 'held' | 'gave') => {
    const at = new Date(), e = newEvent(h, at, outcome), date = dayKey(at);
    setUndo({ id: e.id, date, at: eventTime(e), before: h.entries[date]?.status ?? '' });
    change(x => addEvent(x, date, e));
  };
  const takeBack = () => {
    if (!undo) return;
    change(x => {
      const next = removeEvent(x, undo.date, undo.id);
      // Put back an outcome that was there before the tap.
      return undo.before ? { ...next, entries: { ...next.entries, [undo.date]: { ...(next.entries[undo.date] ?? { early: '', note: '' }), status: undo.before } } } : next;
    });
    setUndo(null);
  };
  const outcome = (o: 'held' | 'gave') => (last ? change(x => editEvent(x, now, last.id, { outcome: o })) : log(o));

  const s = stats(h, now);
  const found = runs(h, now).filter(r => history || isCurrent(r, now)).slice(0, 3);
  return (
    <li className="ql-row">
      <div className="ql-main">
        <button type="button" className="ql-tap" disabled={store.blocked} onClick={() => log()}>
          <span className="ql-name">{h.name}</span>
          <span className="label ql-verb">{breaking ? 'Craving now' : 'Did it'}{events.length > 0 && <b> · {events.length} today</b>}</span>
        </button>
        <button type="button" className="ql-more" disabled={store.blocked} aria-expanded={open} aria-label={`More for ${h.name}`} onClick={() => setOpen(!open)}>⋯</button>
      </div>
      <div role="status">
        {undo && <div className="ql-undo"><span>Logged {undo.at}</span><button type="button" onClick={takeBack}>Undo</button></div>}
      </div>
      {open && (
        <div className="ql-panel">
          <p className="ql-line">{last ? `Last tap · ${eventText({ ...last, note: undefined })}` : breaking ? 'Nothing logged today. Choosing one logs it now.' : 'Nothing logged today. Tap the habit first, then add a note.'}</p>
          {breaking && (
            <div className="ql-pair">
              {(['held', 'gave'] as const).map(o => <button key={o} type="button" aria-pressed={last?.outcome === o} onClick={() => outcome(o)}>{o === 'held' ? 'Held off' : 'Gave in'}</button>)}
            </div>
          )}
          {last && (
            <>
              <input value={last.note ?? ''} maxLength={700} placeholder="Note" aria-label={`Note for the ${eventTime(last)} tap`}
                onChange={e => { const note = e.target.value; change(x => editEvent(x, now, last.id, { note: note || undefined })); }} />
              <button type="button" className="ql-remove" onClick={() => { change(x => removeEvent(x, now, last.id)); setUndo(null); }}>Remove this tap</button>
            </>
          )}
        </div>
      )}
      {s.current != null && <div className="ql-stats">
        <div className="ql-strip" role="img" aria-label={`Last 7 days: ${s.week.map(w => `${w.day} ${WORDS[w.mark]}`).join(', ')}`}>
          {s.week.map(w => <span key={w.day} className={`ql-${w.mark}`}>{letter(w.day)}</span>)}
        </div>
        <span className="ql-line">{streak(h, s)}</span>
      </div>}
      {found.map(r => <p key={r.from} className="ql-run">{runLine(h, r)}</p>)}
    </li>
  );
}

/** One tap logs "now". `history` also lists runs that have ended. */
export function QuickLog({ store, history = false }: { store: HabitStore; history?: boolean }) {
  const habits = store.data.habits.filter(h => !isUnnamed(h));
  const sync = useSyncState();
  const unnamed = store.data.habits.length - habits.length;
  return (
    <div className="quick-log">
      <div className="label ql-head"><span>One tap · now</span><span>{syncLabel(sync)}</span></div>
      {store.error && <p role="alert" className="ql-line">{store.error}</p>}
      {habits.length ? <ul>{habits.map(h => <Row key={h.id} h={h} store={store} history={history} />)}</ul>
        : <p className="ql-line">Name a habit in Habits to log it here with one tap.</p>}
      {habits.length > 0 && unnamed > 0 && <p className="ql-line ql-rest">{unnamed} unnamed habit{unnamed === 1 ? '' : 's'} in Habits</p>}
    </div>
  );
}
