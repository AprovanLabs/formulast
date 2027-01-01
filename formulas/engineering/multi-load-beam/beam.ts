// Euler–Bernoulli beam on a unit length with EI = 1. Upward forces, sagging moments, and
// upward deflections are positive. A couple adds to the moment as x crosses it.
import { solveLinear, TIE } from '../_shared/w3-engineering-structure';

export interface Force {
  x: number;
  f: number;
}
export interface Couple {
  x: number;
  m: number;
}
export interface Spread {
  a: number;
  b: number;
  qa: number;
  qb: number;
}
export interface Support {
  x: number;
  fixed: boolean;
}
export interface Loads {
  forces: Force[];
  couples: Couple[];
  spreads: Spread[];
}

/** A singularity term: `kind` 0 couple, 1 force, 2 uniform, 3 ramp. */
type Term = [kind: number, at: number, size: number];

function termsOf(l: Loads): Term[] {
  const t: Term[] = [];
  for (const c of l.couples) t.push([0, c.x, c.m]);
  for (const p of l.forces) t.push([1, p.x, p.f]);
  for (const s of l.spreads) {
    const k = (s.qb - s.qa) / (s.b - s.a);
    t.push([2, s.a, s.qa], [2, s.b, -s.qb]);
    if (k !== 0) t.push([3, s.a, k], [3, s.b, -k]);
  }
  return t;
}

/** The `n`th integral of the load (0 shear, 1 moment, 2 slope, 3 deflection) at x. */
function integral(terms: Term[], x: number, n: number): number {
  let total = 0;
  for (const [kind, at, size] of terms) {
    const s = x - at;
    if (s < 0) continue;
    const p = kind + n - 1;
    if (p < 0) continue;
    let v = size;
    for (let i = 1; i <= p; i++) v *= s / i;
    total += v;
  }
  return total;
}

export interface Reaction {
  x: number;
  f: number;
  /** Couple on the beam, positive when it raises the moment. */
  m: number;
  fixed: boolean;
}

/** Reactions that satisfy equilibrium and hold every support. Null when unstable. */
export function reactions(l: Loads, supports: Support[]): Reaction[] | null {
  const terms = termsOf(l);
  const cons: { s: number; kind: number; x: number }[] = [];
  supports.forEach((s, i) => {
    cons.push({ s: i, kind: 1, x: s.x });
    if (s.fixed) cons.push({ s: i, kind: 0, x: s.x });
  });
  const n = cons.length + 2;
  const A = new Float64Array(n * n);
  const b = new Float64Array(n);
  // Unknowns: deflection and slope at x = 0, then one per constraint.
  // Moments are taken about x = 1 so that the arm of each reaction is 1 - x.
  b[0] = -integral(terms, 1, 0);
  b[1] = -integral(terms, 1, 1);
  cons.forEach((c, j) => {
    A[2 + j] = c.kind;
    A[n + 2 + j] = c.kind ? 1 - c.x : 1;
    const row = (2 + j) * n;
    const order = c.kind ? 3 : 2;
    A[row] = c.kind;
    A[row + 1] = c.kind ? c.x : 1;
    cons.forEach((d, k) => {
      A[row + 2 + k] = integral([[d.kind, d.x, 1]], c.x, order);
    });
    b[2 + j] = -integral(terms, c.x, order);
  });
  const u = solveLinear(A, b, n, 1e-13);
  if (!u) return null;
  const out = supports.map((s) => ({ x: s.x, f: 0, m: 0, fixed: s.fixed }));
  cons.forEach((c, j) => {
    if (c.kind) out[c.s].f = u[2 + j];
    else out[c.s].m = u[2 + j];
  });
  return out;
}

/** Polynomials in s = x - a, lowest power first. */
export interface Piece {
  a: number;
  b: number;
  v: number[];
  m: number[];
  t: number[];
  d: number[];
}

export const poly = (p: number[], s: number) => {
  let y = 0;
  for (let i = p.length - 1; i >= 0; i--) y = y * s + p[i];
  return y;
};
const integrate = (p: number[], c: number) => [c, ...p.map((k, i) => k / (i + 1))];

export function pieces(l: Loads, supports: Support[], r: Reaction[]): Piece[] {
  const forces = [...l.forces, ...r.map((q) => ({ x: q.x, f: q.f }))];
  const couples = [...l.couples, ...r.filter((q) => q.fixed).map((q) => ({ x: q.x, m: q.m }))];
  const all = termsOf({ forces, couples, spreads: l.spreads });
  const cuts = [0, 1];
  for (const p of forces) cuts.push(p.x);
  for (const c of couples) cuts.push(c.x);
  for (const s of l.spreads) cuts.push(s.a, s.b);
  cuts.sort((p, q) => p - q);
  const xs = cuts.filter((x, i) => i === 0 || x > cuts[i - 1]);

  // Rigid-body offset and tilt that put the supports back in place.
  const s0 = supports[0];
  let t0: number;
  if (s0.fixed) t0 = -integral(all, s0.x, 2);
  else {
    const s1 = supports[supports.length - 1];
    t0 = s1.fixed
      ? -integral(all, s1.x, 2)
      : -(integral(all, s1.x, 3) - integral(all, s0.x, 3)) / (s1.x - s0.x);
  }
  let d = -integral(all, s0.x, 3) - t0 * s0.x;
  let t = t0;
  let v = 0;
  let m = 0;
  const out: Piece[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i];
    const b = xs[i + 1];
    for (const p of forces) if (p.x === a) v += p.f;
    for (const c of couples) if (c.x === a) m += c.m;
    let q = 0;
    let k = 0;
    for (const s of l.spreads)
      if (s.a <= a && s.b >= b) {
        const g = (s.qb - s.qa) / (s.b - s.a);
        q += s.qa + g * (a - s.a);
        k += g;
      }
    const pv = [v, q, k / 2];
    const pm = integrate(pv, m);
    const pt = integrate(pm, t);
    const pd = integrate(pt, d);
    out.push({ a, b, v: pv, m: pm, t: pt, d: pd });
    const h = b - a;
    v = poly(pv, h);
    m = poly(pm, h);
    t = poly(pt, h);
    d = poly(pd, h);
  }
  return out;
}

/** Roots of a polynomial inside (0, h), isolated between the roots of its derivative. */
export function roots(p: number[], h: number): number[] {
  let n = p.length - 1;
  while (n > 0 && p[n] === 0) n--;
  if (n === 0) return [];
  if (n === 1) {
    const r = -p[0] / p[1];
    return r > 0 && r < h ? [r] : [];
  }
  const q = p.slice(0, n + 1);
  const marks = [
    0,
    ...roots(
      q.slice(1).map((c, i) => c * (i + 1)),
      h,
    ),
    h,
  ];
  const out: number[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    let lo = marks[i];
    let hi = marks[i + 1];
    const flo = poly(q, lo);
    const fhi = poly(q, hi);
    if (fhi === 0 && hi < h) {
      out.push(hi);
      continue;
    }
    if (flo === 0 || flo * fhi > 0) continue;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      if (poly(q, mid) * flo > 0) lo = mid;
      else hi = mid;
    }
    out.push((lo + hi) / 2);
  }
  return out;
}

/** Where a quantity peaks in magnitude, with its signed value there. */
export function peak(ps: Piece[], key: 'v' | 'm' | 'd'): { x: number; y: number } {
  const all: { x: number; y: number }[] = [];
  let most = 0;
  const see = (x: number, y: number) => {
    all.push({ x, y });
    most = Math.max(most, Math.abs(y));
  };
  for (const p of ps) {
    const h = p.b - p.a;
    const c = p[key];
    see(p.a, c[0]);
    for (const s of roots(
      c.slice(1).map((k, i) => k * (i + 1)),
      h,
    ))
      see(p.a + s, poly(c, s));
    see(p.b, poly(c, h));
  }
  // Ties go to the leftmost peak. Neighboring points near the top count as one peak.
  let best = { x: 0, y: 0 };
  if (most === 0) return best;
  for (const q of all) {
    const near = Math.abs(q.y) >= most * (1 - TIE);
    if (best.y !== 0 && (!near || q.y * best.y < 0)) break;
    if (near && Math.abs(q.y) > Math.abs(best.y) * (1 + 1e-9)) best = q;
  }
  return best;
}
