import { paths } from '../lib/chart';
import type { Trajectory } from '../types';

const PAD = 4;

export function TrajectoryChart({ t, className = '' }: { t: Trajectory; className?: string }) {
  const p = paths(t.points, PAD);
  const last = p.at(t.points.length - 1);
  return (
    <div className={`relative ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <line x1="0" x2="100" y1={p.thr} y2={p.thr} stroke="var(--color-ink-4)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={p.band} fill="var(--color-violet)" fillOpacity={0.14} />
        <path d={p.line} fill="none" stroke="var(--color-violet)" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-1 text-ink-1"
        style={{ left: `${last.x}%`, top: `${last.y}%` }}>
        <span className="signal ring-html" />
      </span>
    </div>
  );
}
