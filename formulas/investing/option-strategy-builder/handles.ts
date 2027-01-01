import { type Kind, nice, type Row, type Setup } from './pricing';

/** Each leg of a preset: kind, signed contracts, and steps away from the current price. */
export type Preset = [Kind, number, number][];

export const PRESETS: [string, Preset][] = [
  ['Long call', [['call', 1, 0]]],
  ['Long put', [['put', 1, 0]]],
  [
    'Bull call spread',
    [
      ['call', 1, 0],
      ['call', -1, 1],
    ],
  ],
  [
    'Bear put spread',
    [
      ['put', 1, 0],
      ['put', -1, -1],
    ],
  ],
  [
    'Straddle',
    [
      ['call', 1, 0],
      ['put', 1, 0],
    ],
  ],
  [
    'Strangle',
    [
      ['put', 1, -1],
      ['call', 1, 1],
    ],
  ],
  [
    'Butterfly',
    [
      ['call', 1, -1],
      ['call', -2, 0],
      ['call', 1, 1],
    ],
  ],
  [
    'Iron condor',
    [
      ['put', 1, -2],
      ['put', -1, -1],
      ['call', -1, 1],
      ['call', 1, 2],
    ],
  ],
  [
    'Covered call',
    [
      ['stock', 1, 0],
      ['call', -1, 1],
    ],
  ],
  [
    'Collar',
    [
      ['stock', 1, 0],
      ['put', 1, -1],
      ['call', -1, 1],
    ],
  ],
];

const LOWEST = 0.01;
const HIGHEST = 1e7;
/** Widest gap between preset strikes, as a share of the price. */
const WIDEST = 0.2;
const tidy = (v: number) => Number(v.toPrecision(12));

/** The largest round step no wider than `most`. */
function below(most: number) {
  const mag = 10 ** Math.floor(Math.log10(most));
  return [10, 5, 2.5, 2, 1].map((m) => m * mag).find((s) => s <= most * 1.001)!;
}

/** Legs of a preset on evenly spaced strikes around the current price. */
export function preset(list: Preset, { spot, volatility, days }: Setup): Row[] {
  const spread = (volatility / 100) * Math.sqrt(days / 365) * 0.8;
  const step = nice(spot, 100);
  const offsets = list.map(([, , o]) => o);
  const [down, up] = [-Math.min(0, ...offsets), Math.max(0, ...offsets)];
  let mid = Math.round(spot / step) * step;
  // Near either end of the allowed prices, narrow the ladder, then slide it inside.
  const room = Math.min(
    down ? (mid - LOWEST) / down : Infinity,
    up ? (HIGHEST - mid) / up : Infinity,
  );
  const most = Math.min(spot * WIDEST, Math.max(room, spot * 0.04));
  const width = Math.min(nice(spot * Math.max(0.04, spread), 1), below(most));
  const [lo, hi] = [LOWEST + down * width, HIGHEST - up * width];
  if (mid < lo) mid = Math.ceil(lo / step - 1e-9) * step;
  if (mid > hi) mid = Math.floor(hi / step + 1e-9) * step;
  return list.map(([kind, n, o]) => ({
    kind,
    side: n > 0 ? 'buy' : 'sell',
    contracts: Math.abs(n),
    strike: kind === 'stock' ? null : Math.min(HIGHEST, Math.max(LOWEST, tidy(mid + o * width))),
    price: null,
  }));
}

/** Which legs each strike handle moves, and the legs that grouping belongs to. */
export interface Grip {
  key: string;
  groups: number[][];
  /** First leg of the handle moved last. */
  top?: number;
}

const strikeOf = (l: Row, spot: number) => (l.kind === 'stock' ? null : (l.strike ?? spot));
const keyOf = (legs: Row[], spot: number) =>
  legs.map((l) => `${l.kind}:${strikeOf(l, spot)}`).join();

/**
 * Legs that start on one strike share a handle. Moving handles keeps that grouping, so a
 * strike moved onto another stays separate. Any other change to the legs regroups them.
 */
export function grip(legs: Row[], spot: number, kept: Grip | null): Grip {
  const key = keyOf(legs, spot);
  if (kept?.key === key) return kept;
  const groups = new Map<number, number[]>();
  legs.forEach((l, j) => {
    const k = strikeOf(l, spot);
    if (k !== null) groups.set(k, [...(groups.get(k) ?? []), j]);
  });
  return { key, groups: [...groups.values()] };
}

/** Moves one handle's legs to a new strike, to be repriced. */
export function moveGrip(g: Grip, legs: Row[], spot: number, which: number[], k: number) {
  const next = legs.map((l, j) => (which.includes(j) ? { ...l, strike: k, price: null } : l));
  return { legs: next, grip: { key: keyOf(next, spot), groups: g.groups, top: which[0] } };
}

/** Whether another handle on the same strike covers this one. The one moved last stays on top. */
export function covered(g: Grip, legs: Row[], spot: number, which: number[]): boolean {
  const k = strikeOf(legs[which[0]], spot);
  const same = g.groups.filter((o) => strikeOf(legs[o[0]], spot) === k).map((o) => o[0]);
  const top = g.top !== undefined && same.includes(g.top) ? g.top : same[same.length - 1];
  return which[0] !== top;
}
