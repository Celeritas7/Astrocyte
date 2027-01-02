// Phase 1 mock data. Only the self-model and the examples in Habits still read from here.
import { pts } from '../lib/chart';
import type { DayState, Trajectory } from '../types';

export const trajectories: Trajectory[] = [
  {
    dim: 'F1', name: 'Autopilot', meta: '28 D · DAILY · n=28', source: 'location, calendar', estimable: true,
    points: pts([.42, .38, .45, .51, .36, .33, .47, .52, .44, .39, .41, .48, .55, .43, .37, .46, .5, .44, .41, .49, .53, .47, .44, .52, .61, .68, .74, .78], 0.05),
    now: 0.78, delta: '+0.34', deltaWindow: '/ 7 d', warn: true, band: '±0.05', flags: { raised: 12, right: 8, wrong: 2 },
    axis: ['26 Sep', 'today'],
  },
  {
    dim: 'F2', name: 'Easy belief', meta: '90 D · WEEKLY · n=13', source: 'logged claims, answers', estimable: true,
    points: pts([.41, .44, .39, .42, .46, .4, .38, .43, .45, .41, .39, .42, .4], 0.09),
    now: 0.4, delta: '−0.02', deltaWindow: '/ 30 d', band: '±0.09', flags: { raised: 5, right: 4, wrong: 1 },
    axis: ['26 Jul', 'today'],
  },
  {
    dim: 'F3', name: 'Mimicry', meta: '90 D · WEEKLY · n=13', source: 'adoptions × social exposure', estimable: true,
    points: pts([.33, .36, .31, .4, .47, .52, .58, .64, .49, .41, .36, .34, .35], 0.07),
    now: 0.35, delta: '−0.29', deltaWindow: 'since #27', band: '±0.07', flags: { raised: 12, right: 7, wrong: 3 },
    axis: ['26 Jul', 'today'], axisNote: '#27 withdrawn', markIndex: 7,
  },
  {
    dim: 'F4', name: 'Rigidity', meta: '18 MO · MONTHLY · n=18', source: 'opinion revisits, Δ per revisit', estimable: true,
    points: pts([.36, .37, .37, .39, .38, .4, .41, .41, .43, .42, .44, .45, .45, .47, .46, .48, .49, .49], (i) => 0.1 - i * 0.0025),
    now: 0.49, delta: '+0.13', deltaWindow: '/ 18 mo', band: '±0.06', flags: { raised: 0, right: 0, wrong: 0 },
    axis: ['May 2025', 'Oct 2026'], axisNote: '+0.007 / mo · 0.60 ≈ Feb 2028',
  },
  {
    dim: 'F5', name: 'Lost exploring', meta: '90 D · WEEKLY · n=13', source: 'decisions logged, budget spend', estimable: true,
    points: pts([.28, .31, .3, .35, .38, .37, .42, .45, .44, .49, .52, .51, .55], 0.08),
    now: 0.55, delta: '+0.27', deltaWindow: '/ 90 d', warn: true, band: '±0.08', flags: { raised: 2, right: 2, wrong: 0 },
    axis: ['26 Jul', 'today'], axisNote: 'upper band over 0.60',
  },
];

/** Day 9 of use — what the Self-model looks like before there is anything to say. */
export const thinTrajectories: Trajectory[] = [
  {
    dim: 'F1', name: 'Autopilot', meta: '9 D · DAILY · n=9', source: 'location, calendar', estimable: true,
    points: pts([.44, .39, .47, .52, .41, .38, .45, .5, .46], 0.18),
    now: 0.46, delta: '±0.18', axis: ['15 Oct', 'today'], axisNote: 'band halves ≈ n=28',
  },
  {
    dim: 'F2', name: 'Easy belief', meta: 'n=2', source: 'logged claims', estimable: false, points: [],
    dots: [{ t: 0.3, v: 0.41 }, { t: 0.8, v: 0.47 }], now: null,
    axis: ['2 claims logged', 'trend needs 8 · ≈3 weeks'],
  },
  {
    dim: 'F3', name: 'Mimicry', meta: 'n=0', source: 'adoptions × exposure', estimable: false, points: [],
    empty: 'no adoption events · nothing to estimate', now: null,
    axis: ['needs logged adoptions + social exposure'],
  },
  {
    dim: 'F4', name: 'Rigidity', meta: '0 OF 6 MO', source: 'opinion revisits', estimable: false, points: [],
    empty: 'measured in months · first point ≈ Apr 2027', now: null,
    axis: ['needs 6 monthly opinion revisits', '0 / 6'],
  },
  {
    dim: 'F5', name: 'Lost exploring', meta: 'n=1', source: 'decisions logged', estimable: false, points: [],
    dots: [{ t: 0.6, v: 0.33 }], now: null,
    axis: ['1 decision in 9 days', 'not enough to say anything'],
  },
];

export const making = {
  name: 'Strength, 06:30',
  month: 'October 2026',
  firstWeekday: 3, // 1 Oct 2026 is a Thursday; grid starts Monday
  days: 31,
  since: 4,
  today: 24,
  states: {
    4: 'rest', 5: 'full', 6: 'full', 7: 'partial', 8: 'full', 9: 'full', 10: 'partial', 11: 'rest',
    12: 'full', 13: 'full', 14: 'partial', 15: 'full', 16: 'partial', 17: 'full', 18: 'rest',
    19: 'full', 20: 'full', 21: 'partial', 22: 'full', 23: 'partial', 24: 'full',
  } as Record<number, DayState>,
};

export const breaking = { name: 'Phone before 08:00', since: 16, today: 24, lapses: [17, 19] };

