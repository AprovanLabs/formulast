import { normBetween, normPdf, normSf } from 'formulast/lib/stats';

export type Kind = 'call' | 'put' | 'stock';

export interface Market {
  /** Years to expiry. */
  t: number;
  vol: number;
  r: number;
  q: number;
}

export interface Leg {
  kind: Kind;
  /** Signed number of shares covered. */
  n: number;
  k: number;
  /** Entry price per share. */
  cost: number;
}

/** Upper tail of the normal; beyond 9σ it is below 1e-19. */
const tail = (z: number) => (z > 9 ? 0 : z < -9 ? 1 : normSf(z));

export const intrinsic = (kind: Kind, s: number, k: number) =>
  kind === 'stock' ? s : Math.max(0, kind === 'call' ? s - k : k - s);

/** d₁ and d₂ for S > 0 and T > 0. */
function d(s: number, k: number, m: Market): [number, number] {
  const root = m.vol * Math.sqrt(m.t);
  const d1 = (Math.log(s / k) + (m.r - m.q + (m.vol * m.vol) / 2) * m.t) / root;
  return [d1, d1 - root];
}

/** Black–Scholes–Merton value per share. */
export function value(kind: Kind, s: number, k: number, m: Market): number {
  if (kind === 'stock' || m.t <= 0) return intrinsic(kind, s, k);
  const fs = s * Math.exp(-m.q * m.t);
  const fk = k * Math.exp(-m.r * m.t);
  if (s <= 0) return kind === 'call' ? 0 : fk;
  const [d1, d2] = d(s, k, m);
  return kind === 'call'
    ? Math.max(0, fs * tail(-d1) - fk * tail(-d2))
    : Math.max(0, fk * tail(d2) - fs * tail(d1));
}

export interface Greeks {
  delta: number;
  gamma: number;
  /** Per calendar day. */
  theta: number;
  /** Per volatility point. */
  vega: number;
}

export function greeks(kind: Kind, s: number, k: number, m: Market): Greeks {
  if (kind === 'stock') return { delta: 1, gamma: 0, theta: 0, vega: 0 };
  if (m.t <= 0 || s <= 0) {
    const delta = kind === 'call' ? (s > k ? 1 : 0) : s < k ? -1 : 0;
    return { delta, gamma: 0, theta: 0, vega: 0 };
  }
  const [d1, d2] = d(s, k, m);
  const dq = Math.exp(-m.q * m.t);
  const dr = Math.exp(-m.r * m.t);
  const root = Math.sqrt(m.t);
  const pdf = normPdf(d1);
  const decay = (-s * dq * pdf * m.vol) / (2 * root);
  const call = kind === 'call';
  const n1 = call ? tail(-d1) : tail(d1);
  const n2 = call ? tail(-d2) : tail(d2);
  const carry = m.q * s * dq * n1 - m.r * k * dr * n2;
  return {
    delta: (call ? 1 : -1) * dq * n1,
    gamma: (dq * pdf) / (s * m.vol * root),
    theta: (decay + (call ? carry : -carry)) / 365,
    vega: (s * dq * pdf * root) / 100,
  };
}

export const payoff = (legs: Leg[], s: number, fee: number) => {
  let t = -fee;
  for (const l of legs) t += l.n * (intrinsic(l.kind, s, l.k) - l.cost);
  return t;
};

export const marked = (legs: Leg[], s: number, m: Market, fee: number) => {
  let t = -fee;
  for (const l of legs) t += l.n * (value(l.kind, s, l.k, m) - l.cost);
  return t;
};

export interface Profile {
  /** Null when unlimited. */
  maxProfit: number | null;
  /** As a positive amount, null when unlimited. */
  maxLoss: number | null;
  breakevens: number[];
  /** Price ranges [from, to] where profit is positive; `to` may be Infinity. */
  winning: [number, number][];
  eps: number;
}

/** Exact extremes and crossings of the piecewise-linear payoff at expiry. */
export function profile(legs: Leg[], fee: number): Profile {
  const knots = [...new Set([0, ...legs.filter((l) => l.kind !== 'stock').map((l) => l.k)])].sort(
    (a, b) => a - b,
  );
  let size = Math.abs(fee);
  let gross = 0;
  let slope = 0;
  for (const l of legs) {
    size += Math.abs(l.n) * (l.cost + l.k);
    gross += Math.abs(l.n);
    if (l.kind !== 'put') slope += l.n;
  }
  if (Math.abs(slope) <= 1e-12 * gross) slope = 0;
  const eps = 1e-10 * Math.max(size, 1e-6);
  const at = (s: number) => {
    const v = payoff(legs, s, fee);
    return Math.abs(v) <= eps ? 0 : v;
  };
  const vals = knots.map(at);

  const breakevens: number[] = [];
  const winning: [number, number][] = [];
  const win = (a: number, b: number) => {
    const prev = winning[winning.length - 1];
    if (prev && prev[1] === a) prev[1] = b;
    else winning.push([a, b]);
  };
  // Where the payoff last came to rest at zero, until it leaves again.
  let rest: number | null = null;
  for (let i = 0; i < knots.length; i++) {
    const a = knots[i];
    const u = vals[i];
    const open = i === knots.length - 1;
    const b = open ? Infinity : knots[i + 1];
    const g = open ? slope : (vals[i + 1] - u) / (b - a);
    const v = open ? (slope === 0 ? u : slope > 0 ? 1 : -1) : vals[i + 1];
    if (u === 0) {
      if (v === 0) continue;
      if (rest !== null) breakevens.push(rest);
      if (rest !== a && a > 0) breakevens.push(a);
      rest = null;
      if (v > 0) win(a, b);
    } else if (v === 0) {
      if (u > 0) win(a, b);
      rest = b;
    } else if (u > 0 !== v > 0) {
      const x = a - u / g;
      breakevens.push(x);
      if (u > 0) win(a, x);
      else win(x, b);
    } else if (u > 0) win(a, b);
  }
  if (rest !== null) breakevens.push(rest);
  return {
    maxProfit: slope > 0 ? null : Math.max(0, ...vals),
    maxLoss: slope < 0 ? null : Math.max(0, -Math.min(...vals)),
    breakevens,
    winning,
    eps,
  };
}

/** Risk-neutral chance that the price at expiry lands in one of the ranges. */
export function chanceIn(ranges: [number, number][], s: number, m: Market): number {
  const root = m.vol * Math.sqrt(m.t);
  const drift = Math.log(s) + (m.r - m.q - (m.vol * m.vol) / 2) * m.t;
  const z = (x: number) =>
    x <= 0 ? -Infinity : x === Infinity ? Infinity : (Math.log(x) - drift) / root;
  let p = 0;
  for (const [a, b] of ranges) p += normBetween(z(a), z(b));
  return Math.min(1, Math.max(0, p));
}

export interface Row {
  kind: Kind;
  side: 'buy' | 'sell';
  contracts: number;
  strike: number | null;
  price: number | null;
}

export interface Setup {
  spot: number;
  legs: Row[];
  days: number;
  volatility: number;
  scenario: number | null;
  elapsed: number;
  shift: number;
  rate: number;
  dividend: number;
  multiplier: number;
  fee: number;
}

/** Turns form inputs into priced legs and the markets today and at the evaluation date. */
export function setup(i: Setup) {
  const now: Market = {
    t: i.days / 365,
    vol: i.volatility / 100,
    r: i.rate / 100,
    q: i.dividend / 100,
  };
  const after = Math.min(i.elapsed, i.days);
  const later: Market = {
    ...now,
    t: (i.days - after) / 365,
    vol: Math.max(1, i.volatility + i.shift) / 100,
  };
  let fees = 0;
  const legs: Leg[] = i.legs.map((l) => {
    const stock = l.kind === 'stock';
    const k = stock ? 0 : (l.strike ?? i.spot);
    if (!stock) fees += i.fee * l.contracts;
    return {
      kind: l.kind,
      n: (l.side === 'buy' ? 1 : -1) * l.contracts * i.multiplier,
      k,
      cost: l.price ?? value(l.kind, i.spot, k, now),
    };
  });
  return { now, later, after, fees, legs, at: i.scenario ?? i.spot };
}

/** A round step giving about `count` intervals over a span. */
export function nice(span: number, count: number) {
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999)!;
}
