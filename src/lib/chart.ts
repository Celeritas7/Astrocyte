import type { Point } from '../types';

export const THRESHOLD = 0.6;

const f = (n: number) => n.toFixed(2);

/** Paths in a 0–100 × 0–100 box (use with preserveAspectRatio="none"). */
export function paths(points: Point[], pad = 4) {
  const n = points.length;
  const X = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const Y = (v: number) => pad + (1 - v) * (100 - 2 * pad);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${f(X(i))},${f(Y(p.v))}`).join(' ');
  const upper = points.map((p, i) => `${i ? 'L' : 'M'}${f(X(i))},${f(Y(p.hi))}`).join(' ');
  const lower = points.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => `L${f(X(i))},${f(Y(p.lo))}`).join(' ');
  return {
    line,
    band: `${upper} ${lower} Z`,
    thr: Y(THRESHOLD),
    y: Y,
    at: (i: number) => ({ x: X(i), y: Y(points[i].v) }),
  };
}

/** Deterministic PRNG so decorative fields don't jump between renders. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
