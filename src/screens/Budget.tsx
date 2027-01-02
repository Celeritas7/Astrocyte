import { useEffect, useState } from 'react';
import { BUDGET_KEY, MAX, add, changeBudget, edit, monthView, pastMonths, readBudget, remove, setTarget, shiftMonth, type BudgetItem, type Tried } from '../lib/budget';
import { today as localDay } from '../lib/habits';
import { SYNCED } from '../lib/sync';
import { budgetIsMine } from '../lib/useLists';
import { syncLabel, useSyncState } from '../lib/useSync';
import { Page, card, field, note, plain, primary, second } from '../components/kit';

const W = 350, H = 96;
const name = (month: string, o: Intl.DateTimeFormatOptions = { month: 'long' }) => new Date(`${month}-01T12:00:00`).toLocaleDateString('en-GB', o);
const short = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function Stepper({ start, label, onSave, onCancel }: { start: number; label: string; onSave: (n: number) => void; onCancel?: () => void }) {
  const [n, setN] = useState(start);
  const step = `${second} w-14 !px-0 text-xl`;
  return (
    <div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label="One fewer" disabled={n <= 1} onClick={() => setN(n - 1)} className={step}>−</button>
        <output aria-label="Number for the month" className="w-14 text-center font-mono text-[32px] leading-none">{n}</output>
        <button type="button" aria-label="One more" disabled={n >= MAX} onClick={() => setN(n + 1)} className={step}>+</button>
      </div>
      <div className="mt-4 flex gap-2.5">
        <button type="button" onClick={() => onSave(n)} className={`${primary} flex-1`}>{label}</button>
        {onCancel && <button type="button" onClick={onCancel} className={second}>Cancel</button>}
      </div>
    </div>
  );
}

function Row({ t, today, change }: { t: Tried; today: string; change: (f: (l: BudgetItem[]) => BudgetItem[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="grid min-h-12 w-full grid-cols-[56px_1fr_16px] items-center gap-3 rounded-none py-2 text-left text-[15px] leading-[1.4]">
        <span className="text-sm text-ink-2">{short(t.day)}</span><span className={`[overflow-wrap:anywhere] ${t.note ? '' : 'text-ink-3'}`}>{t.note ?? 'No note'}</span><span aria-hidden="true" className="text-ink-3">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-2.5 pb-3">
          <input aria-label="What it was" placeholder="What was it?" maxLength={200} value={t.note ?? ''} onChange={(e) => change((l) => edit(l, t.id, { note: e.target.value }))} className={field} />
          <input type="date" aria-label="Day" max={today} value={t.day} onChange={(e) => { const day = e.target.value; if (day && day <= today) change((l) => edit(l, t.id, { day })); }} className={field} />
          <button type="button" onClick={() => change((l) => remove(l, t.id))} className={`${plain} self-start`}>Remove this one</button>
        </div>
      )}
    </li>
  );
}

export function Budget({ userId = null, onBack }: { userId?: string | null; onBack: () => void }) {
  const [list, setList] = useState<BudgetItem[]>(readBudget);
  const [today, setToday] = useState(localDay);
  const [changing, setChanging] = useState(false);
  /** The one just logged: it gets a note field and Undo. */
  const [last, setLast] = useState<string | null>(null);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const sync = useSyncState();
  useEffect(() => {
    const pulled = () => setList(readBudget());
    const stored = (e: StorageEvent) => { if (e.key === BUDGET_KEY) pulled(); };
    const front = () => setToday(localDay());
    window.addEventListener(SYNCED, pulled); window.addEventListener('storage', stored); document.addEventListener('visibilitychange', front);
    return () => { window.removeEventListener(SYNCED, pulled); window.removeEventListener('storage', stored); document.removeEventListener('visibilitychange', front); };
  }, []);
  const change = (f: (l: BudgetItem[]) => BudgetItem[]) => setList(changeBudget(f));

  // What is on this device was synced with another account: neither show it nor add to it.
  if (!budgetIsMine(userId)) return <Page title="New things" back="Explore" onBack={onBack}><p className="mt-4 text-[15px] text-ink-2">The record on this device belongs to a different account, so it is not shown.</p></Page>;

  const v = monthView(list, today), past = pastMonths(list, today), following = shiftMonth(v.month, 1);
  const spend = () => { const now = localDay(), id = crypto.randomUUID(); setToday(now); change((l) => add(l, { id, day: now, at: new Date().toISOString() })); setLast(id); };
  const begin = (month: string, n: number) => { change((l) => setTarget(l, month, n, today)); setChanging(false); };
  const fresh = v.tried.find((t) => t.id === last);
  const none = v.target == null && !v.next;
  // With a week or less left, a new budget starts with the next month.
  const startMonth = v.days - v.today <= 7 ? following : v.month;

  const X = (d: number) => (d / v.days) * W, Y = (r: number) => 4 + (1 - r / (v.target ?? 1)) * (H - 8);
  let r = v.target ?? 0, line = `M${X(v.from - 1)},${Y(r)}`;
  for (const t of [...v.tried].reverse()) { const x = X(Number(t.day.slice(8))); line += ` L${x},${Y(r)}`; r = Math.max(0, r - 1); line += ` L${x},${Y(r)}`; }
  line += ` L${X(v.today)},${Y(r)}`;
  const paceLine = `M${X(v.from - 1)},${Y(v.target ?? 0)} L${W},${Y(0)}`;

  return (
    <Page title="New things" back="Explore" onBack={onBack} sub={`${name(v.month)}, day ${v.today} of ${v.days}`}>

      {none ? (
        <div className="pt-6">
          <p className="text-[15px] leading-[1.45]">How many unfamiliar things do you want to try each month?</p>
          <p className="mt-2 mb-5 text-[15px] leading-[1.5] text-ink-2">A new route, food, person, place or way of doing something. Small ones count. You can change the number at any time.</p>
          <Stepper start={8} label={startMonth === v.month ? `Start now, in ${name(v.month)}` : `Start on 1 ${name(startMonth)}`} onSave={(n) => begin(startMonth, n)} />
        </div>
      ) : v.target != null ? (
        <div className="pt-6">
          <div className="flex items-baseline gap-3.5">
            <span className="text-[56px] font-semibold leading-none tracking-[-.03em]">{v.tried.length}</span>
            <span className="font-mono text-[15px] leading-[1.4] text-ink-2">of {v.target} tried<br />{v.left} left</span>
          </div>
          <div className="mt-[18px] flex gap-1" aria-hidden="true">
            {Array.from({ length: v.target }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < v.tried.length ? 'bg-violet' : 'bg-line-2'}`} />)}
          </div>
          <p className="mt-2.5 text-[15px] leading-[1.5] text-ink-2">{v.note}</p>
        </div>
      ) : (
        <div className="pt-6">
          <p className="text-[15px] leading-[1.45]">Starts on 1 {name(v.next!.month)} with {v.next!.n}.</p>
          <p className="mt-1.5 text-[15px] leading-[1.5] text-ink-2">{v.tried.length ? `${v.tried.length} tried in ${name(v.month)} so far.` : `You can already log things in ${name(v.month)}. They stay in that month.`}</p>
        </div>
      )}

      <button type="button" onClick={spend} className="mt-4 flex min-h-[56px] w-full items-center justify-between rounded-card border border-violet bg-panel px-4 text-base font-medium">
        <span>Tried something new</span><span className="text-violet-ink">+1</span>
      </button>
      <div role="status">
        {fresh && (
          <div className="mt-2 flex items-center gap-2 rounded-card border border-line-2 bg-panel pl-4">
            <input aria-label="What was it? Optional" placeholder="What was it? (optional)" maxLength={200} value={fresh.note ?? ''} onChange={(e) => change((l) => edit(l, fresh.id, { note: e.target.value }))}
              className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink-1 placeholder:text-ink-3 focus:outline-none" />
            <button type="button" aria-label="Undo the last one" onClick={() => { change((l) => remove(l, fresh.id)); setLast(null); }} className="min-h-12 px-3.5 text-[15px] font-medium text-amber">Undo</button>
          </div>
        )}
      </div>

      {v.target != null && (
        <div className="pt-[26px]">
          <div className="label flex justify-between text-ink-3"><span>This month</span><span>Dashed = even pace</span></div>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block w-full overflow-visible" role="img" aria-label={`${v.left} left; an even pace would have ${v.pace.toFixed(1)}`}>
            <path d={paceLine} fill="none" stroke="var(--color-ink-4)" strokeDasharray="3 4" />
            <line x1={X(v.today)} x2={X(v.today)} y1="0" y2={H} stroke="var(--color-line-2)" />
            <path d={line} fill="none" stroke="var(--color-violet)" strokeWidth={1.5} />
            <circle cx={X(v.today)} cy={Y(v.left)} r={3} fill="var(--color-ink-1)" />
          </svg>
          <div className="mt-1.5 flex justify-between text-[13px] leading-none text-ink-2"><span>1 {name(v.month, { month: 'short' })}</span><span>{v.days} {name(v.month, { month: 'short' })}</span></div>
        </div>
      )}

      {v.tried.length > 0 && (
        <div className="pt-[26px]">
          <div className="label flex justify-between text-ink-3"><span>Tried in {name(v.month)}</span><span>{v.tried.length}</span></div>
          <ul className="mt-1.5">{v.tried.map((t) => <Row key={t.id} t={t} today={today} change={change} />)}</ul>
        </div>
      )}

      {past.length > 0 && (
        <div className="pt-[26px]">
          <div className="label text-ink-3">Earlier months</div>
          <ul className="mt-1.5">{past.map((m) => (
            <li key={m.month} className="border-b border-line">
              <button type="button" aria-expanded={openMonth === m.month} onClick={() => setOpenMonth(openMonth === m.month ? null : m.month)} className="flex min-h-11 w-full items-center gap-3 text-left text-[15px]">
                <span className="w-[72px] flex-none">{name(m.month, { month: 'short', year: 'numeric' })}</span>
                <span className="relative h-[3px] flex-1 bg-line-2" aria-hidden="true"><span className="absolute inset-y-0 left-0 bg-violet" style={{ width: `${m.target ? Math.min(100, (m.tried.length / m.target) * 100) : 0}%` }} /></span>
                <span className="text-sm text-ink-2">{m.target ? `${m.tried.length} of ${m.target}` : `${m.tried.length} tried`}</span>
              </button>
              {openMonth === m.month && (m.tried.length ? <ul className="pb-3 pl-3">{m.tried.map((t) => <Row key={t.id} t={t} today={today} change={change} />)}</ul> : <p className="pb-3 text-[15px] text-ink-3">Nothing logged.</p>)}
            </li>
          ))}</ul>
        </div>
      )}

      {!none && (
        <div className="pt-[18px]">
          {changing ? <Stepper start={v.target ?? v.next!.n} label="Save number" onSave={(n) => begin(v.target != null ? v.month : v.next!.month, n)} onCancel={() => setChanging(false)} />
            : <button type="button" onClick={() => setChanging(true)} className="min-h-11 text-[15px] text-ink-2 underline underline-offset-2">Change the number</button>}
          <p className="mt-1.5 text-sm leading-[1.5] text-ink-2">A new number counts from {v.target != null ? 'this month' : name(v.next!.month)} on; earlier months keep theirs. What is left does not carry over. A decision logged with “Spend unit” counts here too.</p>
        </div>
      )}
      <p className="mt-2.5 text-sm leading-[1.5] text-ink-2">{sync.status === 'budget' || sync.status === 'flags' ? 'This list is saved on this device only. To sync it, run sql/astrocyte_items_extras_R5.sql in Supabase.' : syncLabel(sync)}</p>
    </Page>
  );
}
