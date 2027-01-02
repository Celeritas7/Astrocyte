import { useMemo } from 'react';
import { rng } from '../lib/chart';

/* ---------- Dendrite field: fills leftover space at the foot of a screen; never sits under text ---------- */
const field = (() => {
  const r = rng(7);
  const branches: string[] = [];
  const tips: [number, number][] = [];
  let all = '';
  for (let i = 0; i < 10; i++) {
    let x = 356;
    let y = 6 + r() * 128;
    let d = `M${x},${y.toFixed(1)}`;
    let main = d;
    const len = 5 + Math.floor(r() * 6);
    let dy = (r() - 0.5) * 8;
    for (let j = 0; j < len; j++) {
      x -= 9 + r() * 13; y += dy; dy += (r() - 0.5) * 9;
      const seg = ` L${x.toFixed(1)},${y.toFixed(1)}`;
      d += seg; main += seg;
      if (r() < 0.4) {
        const bx = x - (5 + r() * 10);
        const by = y + (r() - 0.5) * 26;
        d += ` L${bx.toFixed(1)},${by.toFixed(1)} M${x.toFixed(1)},${y.toFixed(1)}`;
        if (r() < 0.5) tips.push([bx, by]);
      }
    }
    tips.push([x, y]);
    all += d + ' ';
    branches.push(main);
  }
  return { all, branches, tips };
})();

export function DendriteField({ live = true, className = '' }: { live?: boolean; className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none relative flex-1 overflow-hidden ${className}`}>
      <svg viewBox="0 0 356 140" className="absolute bottom-1.5 right-0 h-[140px] w-[356px] overflow-visible">
        <path d={field.all} fill="none" stroke="var(--color-dendrite)" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
        {field.tips.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.6} fill={live ? 'var(--color-violet)' : 'var(--color-ink-3)'} fillOpacity={live ? 0.55 : 0.5} />
        ))}
        {live && field.branches.map((b, i) => (
          <path key={i} d={b} pathLength={100} className="signal flow"
            style={{ animationDuration: `${(2.6 + ((i * 37) % 17) / 10).toFixed(1)}s`, animationDelay: `${-(i * 0.73).toFixed(2)}s` }} />
        ))}
      </svg>
    </div>
  );
}
