import { useEffect, useState, type ReactNode } from 'react';
import { eventText, eventTime, isUnnamed, runLine, runs, say, statuses, streak, today, type Entry, type Habit } from '../lib/habits';
import { HabitPlan, planDays, type Plan } from '../components/HabitPlan';
import { ScreenOffDashboard } from '../components/ScreenOffDashboard';
import { WeekBars } from '../components/WeekBars';
import { Go, H2, List, Page, card, field, note, plain, second } from '../components/kit';
import { groupName, setGroup } from '../lib/groups';
import { tapHabit } from '../lib/ideas';
import { Practice, TOOLS } from '../components/Practice';
import { AUTO_SOURCES } from '../lib/practiceDone';

export const planOf = (h: Habit): Plan => h.plan ?? { start: '', duration: 21, weekdaysOnly: h.office };
const NONE: Entry = { status: '', early: '', note: '' };
const named = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const move = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const empty = (e: Entry) => !e.status && !e.early && !e.note && !e.events?.length;

interface Common { h: Habit; blocked: boolean; back: string; onBack: () => void; problem: ReactNode }
type Update = (f: (h: Habit) => Habit) => void;
const arrow = 'min-h-12 w-12 flex-none rounded-card border border-line-2 bg-panel text-2xl leading-none text-ink-2 disabled:opacity-30';

/** One habit: how it is going, any one day, and the pages behind it. */
export function HabitPage({ h, blocked, back, onBack, problem, day, update, onDay, onOpen }: Common & { day: string; update: Update; onDay: (day: string) => void; onOpen: (v: 'plan' | 'history' | 'edit' | 'sheet') => void }) {
  const now = today(), entry = h.entries[day] ?? NONE, breaking = h.kind === 'breaking';
  const [cleared, setCleared] = useState<{ day: string; entry: Entry } | null>(null);
  useEffect(() => { if (!cleared) return; const t = setTimeout(() => setCleared(null), 7000); return () => clearTimeout(t); }, [cleared]);
  const write = (d: string, patch: Partial<Entry>) => update((x) => {
    const next = { ...(x.entries[d] ?? NONE), ...patch }, entries = { ...x.entries, [d]: next };
    if (empty(next)) delete entries[d];
    return { ...x, entries };
  });
  const clear = () => { const old = h.entries[day]; if (old) { write(day, { ...NONE, events: undefined }); setCleared({ day, entry: old }); } };
  // Hidden once that day has been filled in again, so Undo can't overwrite a newer answer.
  const canUndo = cleared && !h.entries[cleared.day];
  const found = runs(h, now).slice(0, 3), recorded = Object.values(h.entries).filter((e) => !empty(e)).length, plan = planOf(h);
  return (
    <Page title={h.name} back={back} onBack={onBack} sub={streak(h, now)}>
      {problem}
      <WeekBars h={h} now={now} />
      {found.map((r) => <p key={r.from} className="mt-3 text-[15px] leading-[1.45]">{runLine(h, r)}</p>)}
      {h.office && !breaking && <ScreenOffDashboard title={h.name} date={now} entry={h.entries[now] ?? NONE} completed={Object.values(h.entries).filter((e) => e.status === 'Screen off confirmed').length} disabled={blocked} onRecord={(p) => write(now, p)} onCalendar={() => onOpen('plan')} onPrint={() => onOpen('sheet')} />}

      {!breaking && (h.prompt?.text.trim() || h.auto) && <>
        <H2>Practice</H2>
        <section aria-label="Practice" className={`${card} flex flex-col gap-2 p-4`}>
          <Practice h={h} done={['Full', 'Partial', 'Screen off confirmed'].includes(h.entries[now]?.status ?? '')} onDone={() => update((x) => tapHabit(x, now, new Date()) ?? x)} onEdit={() => onOpen('edit')} />
          {h.entries[now]?.events?.filter((e) => e.by).map((e) => <p key={e.id} className={note}>Ticked by {e.by} at {eventTime(e)}</p>)}
          {h.auto && <p className={note}>Ticks itself when {AUTO_SOURCES.find((a) => a.app === h.auto!.app && (a.source ?? '') === (h.auto!.source ?? ''))?.label ?? h.auto.app} sends a done note through Akatsuki.</p>}
        </section>
      </>}
      <H2>{day === now ? 'Today' : named(day)}</H2>
      <section aria-label="One day" className={`${card} flex flex-col gap-3 p-4`}>
        <div className="flex gap-2">
          <button type="button" aria-label="Day before" onClick={() => onDay(move(day, -1))} className={arrow}>‹</button>
          <input type="date" aria-label="Day" value={day} max={now} onChange={(e) => { if (e.target.value && e.target.value <= now) onDay(e.target.value); }} className={`${field} !min-h-12 text-center`} />
          <button type="button" aria-label="Day after" disabled={day >= now} onClick={() => onDay(move(day, 1))} className={arrow}>›</button>
        </div>
        <div role="group" aria-label="How it went" className="flex flex-wrap gap-2">
          {statuses(h).map((s) => <button key={s} type="button" disabled={blocked} aria-pressed={entry.status === s} onClick={() => write(day, { status: s })} className={`min-h-12 flex-[1_0_40%] rounded-card border px-3 text-[15px] font-medium ${entry.status === s ? 'border-violet bg-violet-soft text-violet-ink' : 'border-line-2 bg-panel'}`}>{say(s)}</button>)}
        </div>
        {h.office && <label className={note}>Last 30 minutes<select value={entry.early} disabled={blocked} onChange={(e) => write(day, { early: e.target.value })} className={`${field} mt-1.5 text-ink-1`}><option value="">Not recorded</option><option>Stopped 30 minutes early</option><option>Screen still needed for work</option><option>Not applicable</option></select></label>}
        {!!entry.events?.length && <ul className={note}>{entry.events.map((e) => <li key={e.id}>{eventText(e)}</li>)}</ul>}
        <textarea value={entry.note} maxLength={700} rows={2} disabled={blocked} aria-label="Note for this day" placeholder={breaking ? 'What set it off, or what helped (optional)' : 'Note (optional)'} onChange={(e) => write(day, { note: e.target.value })} className={`${field} py-3`} />
        {h.entries[day] && <button type="button" disabled={blocked} onClick={clear} className={`${plain} self-start`}>Clear this day</button>}
        <div role="status">{canUndo && <p className="flex items-center gap-3 text-[15px]">Day cleared<button type="button" onClick={() => { write(cleared.day, cleared.entry); setCleared(null); }} className="min-h-11 px-3 font-medium text-amber">Undo</button></p>}</div>
      </section>

      <H2>More</H2>
      <List>
        <Go sub={!h.plan ? 'Ongoing, no end date' : plan.start ? `From ${plan.start}` : 'Not started'} onClick={() => onOpen('plan')}>{h.plan ? `${plan.duration}-day training` : 'Ongoing'}</Go>
        <Go side={recorded} onClick={() => onOpen('history')}>Earlier days</Go>
        <Go onClick={() => onOpen('sheet')}>Print this habit</Go>
        <Go sub={h.trigger || h.action ? [h.trigger, h.action].filter(Boolean).join(' · ') : 'Name, when, what you do'} onClick={() => onOpen('edit')}>Edit this habit</Go>
      </List>
    </Page>
  );
}

export function HabitPlanPage({ h, blocked, back, onBack, problem, update, onDay }: Common & { update: Update; onDay: (day: string) => void }) {
  const plan = planOf(h), set = (p: Partial<Plan>) => update((x) => ({ ...x, plan: { ...planOf(x), ...p } }));
  const last = planDays(plan).pop();
  return (
    <Page title={`${plan.duration}-day plan`} back={back} onBack={onBack} sub={plan.start ? `${h.name}, until ${last && named(last.date)}` : h.name}>
      {problem}
      <div className="habit-form">
        <section className="habit-card">
          <label className="habit-field !mt-0">First day<input type="date" disabled={blocked} value={plan.start} onChange={(e) => set({ start: e.target.value })} /></label>
          <div className="grid grid-cols-4 gap-2 [&>button]:!px-0 [&>button]:!text-center" role="group" aria-label="Plan length">{[7, 14, 21, 28].map((n) => <button type="button" key={n} disabled={blocked} aria-pressed={plan.duration === n} onClick={() => set({ duration: n })}>{n} days</button>)}</div>
          <label className="habit-check mt-2"><input type="checkbox" disabled={blocked} checked={plan.weekdaysOnly} onChange={(e) => set({ weekdaysOnly: e.target.checked })} />Weekdays only</label>
          {!plan.start && <button type="button" className="habit-primary" disabled={blocked} onClick={() => set({ start: today() })}>Start today</button>}
          <p className="habit-muted mt-3">{h.plan ? 'Training: a set number of days, then you look back and decide.' : 'Ongoing: no end date. Pick a length above to make it a training.'}</p>
          {h.plan && <button type="button" disabled={blocked} onClick={() => update((x) => { const { plan: _p, ...rest } = x; return rest; })}>Make it ongoing (no end)</button>}
        </section>
        <HabitPlan plan={plan} title={h.name} action={h.action} kind={h.kind} entries={h.entries} today={today()} onSelect={onDay} />
      </div>
    </Page>
  );
}

export function HabitHistory({ h, back, onBack, onDay }: Common & { onDay: (day: string) => void }) {
  const list = Object.entries(h.entries).filter(([, e]) => !empty(e)).sort(([a], [b]) => b.localeCompare(a));
  return (
    <Page title="Earlier days" back={back} onBack={onBack} sub={h.name}>
      {list.length ? <List className="mt-4">{list.map(([d, e]) => <Go key={d} sub={[e.status ? say(e.status) : e.events?.length ? `${e.events.length} logged` : '', e.note].filter(Boolean).join(' · ')} onClick={() => onDay(d)}>{new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</Go>)}</List>
        : <p className="mt-4 text-[15px] text-ink-2">Nothing recorded yet.</p>}
    </Page>
  );
}

const FIELDS = [['name', 'Name'], ['trigger', 'When you do it'], ['action', 'What you do'], ['issue', 'What gets in the way'], ['suggestion', 'A tip to yourself'], ['alias', 'Name on printed pages']] as const;
export function HabitEdit({ h, blocked, back, onBack, problem, update, onDelete, groups = [] }: Common & { update: Update; onDelete: () => void; groups?: string[][] }) {
  const fresh = isUnnamed(h), current = h.group?.length ? groupName(h.group) : '';
  return (
    <Page title={fresh ? 'Name this habit' : 'Edit habit'} back={back} onBack={onBack} sub="Changes are saved as you type.">
      {problem}
      <div className="mt-4 flex flex-col gap-4">
        {FIELDS.map(([k, label]) => <label key={k} className={note}>{k === 'action' && h.kind === 'breaking' ? 'What you do instead' : label}<textarea disabled={blocked} maxLength={700} rows={k === 'name' || k === 'alias' ? 1 : 2} value={h[k]} onChange={(e) => { const v = e.target.value; update((x) => ({ ...x, [k]: v })); }} className={`${field} mt-1.5 py-3 text-ink-1`} /></label>)}
        <label className={note}>Folder
          <select disabled={blocked} value={current} onChange={(e) => { const g = groups.find((x) => groupName(x) === e.target.value) ?? null; update((x) => setGroup(x, g)); }} className={`${field} mt-1.5 text-ink-1`}>
            <option value="">No folder</option>
            {groups.map((g) => <option key={groupName(g)} value={groupName(g)}>{groupName(g)}</option>)}
          </select>
          {!groups.length && <span className="mt-1 block">Make folders from the folder name at the top of Habits.</span>}
        </label>
        <div role="group" aria-label="Where you tick it" className={note}>Where you tick it
          <div className="mt-1.5 grid grid-cols-2 gap-2">{([['phone', 'Phone', 'Ticked in the app'], ['paper', 'Paper', 'Ticked on the printout']] as const).map(([k, l, sub]) => { const on = (h.track ?? 'phone') === k; return <button key={k} type="button" disabled={blocked} aria-pressed={on} onClick={() => update((x) => { const { track: _t, ...rest } = x; return k === 'paper' ? { ...rest, track: 'paper' } : rest; })} className={`min-h-12 rounded-card border px-3 py-1.5 text-left text-[15px] ${on ? 'border-violet bg-violet-soft text-violet-ink' : 'border-line-2 bg-panel text-ink-1'}`}>{l}<span className="block text-xs text-ink-2">{sub}</span></button>; })}</div>
        </div>
        {h.kind === 'making' && <>
          <label className={note}>Practice prompt (optional)
            <textarea disabled={blocked} maxLength={8000} rows={4} value={h.prompt?.text ?? ''} placeholder="Paste the prompt you use with your AI tool, e.g. your speaking practice prompt" onChange={(e) => { const text = e.target.value; update((x) => { if (!text) { const { prompt: _p, ...rest } = x; return rest; } return { ...x, prompt: { tool: x.prompt?.tool ?? 'chatgpt', ...(x.prompt?.url ? { url: x.prompt.url } : {}), text } }; }); }} className={`${field} mt-1.5 py-3 text-ink-1`} />
          </label>
          {h.prompt && <div className="grid grid-cols-2 gap-2">
            <label className={note}>Open it in<select disabled={blocked} value={h.prompt.tool} onChange={(e) => { const tool = e.target.value as typeof TOOLS[number]['id']; update((x) => (x.prompt ? { ...x, prompt: { ...x.prompt, tool } } : x)); }} className={`${field} mt-1.5 text-ink-1`}>{TOOLS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
            <label className={note}>Own link (optional)<input disabled={blocked} type="url" inputMode="url" maxLength={500} placeholder="https://…" defaultValue={h.prompt.url ?? ''} onChange={(e) => { const v = e.target.value.trim(); if (v && !/^https:\/\/\S+$/.test(v)) return; update((x) => { if (!x.prompt) return x; const { url: _u, ...p } = x.prompt; return { ...x, prompt: v ? { ...p, url: v } : p }; }); }} className={`${field} mt-1.5 text-ink-1`} /></label>
          </div>}
          <label className={note}>Tick it myself when
            <select disabled={blocked} value={h.auto ? `${h.auto.app}|${h.auto.source ?? ''}` : ''} onChange={(e) => { const v = e.target.value; update((x) => { const { auto: _a, ...rest } = x; if (!v) return rest; const [app, source] = v.split('|'); return { ...rest, auto: source ? { app, source } : { app } }; }); }} className={`${field} mt-1.5 text-ink-1`}>
              <option value="">Only when I tick it</option>
              {AUTO_SOURCES.map((a) => <option key={`${a.app}|${a.source ?? ''}`} value={`${a.app}|${a.source ?? ''}`}>{a.label} sends a done note</option>)}
            </select>
          </label>
        </>}
        {h.kind === 'making' && <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" disabled={blocked} checked={h.office} onChange={(e) => { const office = e.target.checked; update((x) => ({ ...x, office })); }} className="size-5 flex-none accent-violet" />This is turning my office screen off</label>}
      </div>
      <button type="button" disabled={blocked} onClick={onDelete} className={`${second} mt-8 self-start text-ink-2`}>Delete this habit</button>
    </Page>
  );
}
