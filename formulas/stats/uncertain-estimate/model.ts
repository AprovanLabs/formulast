import { check, formatNumber, refuse } from 'formulast';
import { budget, type Expr, parse } from 'formulast/lib/expr';
import type { Random } from 'formulast/lib/random';
import { normIsf } from 'formulast/lib/stats';
import { nodes } from '../_shared/w2-models-expr';

export const SHAPES = {
  normal: 'Normal',
  lognormal: 'Lognormal',
  uniform: 'Uniform',
  triangular: 'Triangle',
  pert: 'PERT',
  integer: 'Integers',
  chance: 'Chance %',
  fixed: 'Fixed',
};
export type Shape = keyof typeof SHAPES;

export interface Input {
  name: string;
  shape: Shape;
  low: number;
  high: number | null;
  likely: number | null;
}

export interface Dist {
  /** The value at cumulative probability `p`. */
  at: (p: number) => number;
  /** How the range was read. */
  reading: string;
  varies: boolean;
}

/** Looks up a table of quantiles at evenly spaced probabilities. */
function table(q: Float64Array): (p: number) => number {
  const n = q.length - 1;
  return (p) => {
    const pos = p * n;
    const i = Math.min(n - 1, Math.floor(pos));
    return q[i] + (q[i + 1] - q[i]) * (pos - i);
  };
}

const KNOTS = 400;

/** Standard normal quantiles. The ends stop at the middle of the outermost stratum. */
export function normalTable(n: number): (p: number) => number {
  const q = new Float64Array(KNOTS + 1);
  for (let i = 0; i <= KNOTS / 2; i++) {
    const p = i === 0 ? 0.25 / n : i / KNOTS;
    q[i] = i === KNOTS / 2 ? 0 : -normIsf(p);
    q[KNOTS - i] = -q[i];
  }
  return table(q);
}

/** Quantiles of a Beta(a, b) with a and b at least 1, from its tabulated density. */
function betaTable(a: number, b: number): (p: number) => number {
  const m = 500;
  const cdf = new Float64Array(m + 1);
  const dens = (x: number) =>
    x <= 0 ? (a === 1 ? 1 : 0) : x >= 1 ? (b === 1 ? 1 : 0) : x ** (a - 1) * (1 - x) ** (b - 1);
  let prev = dens(0);
  for (let i = 1; i <= m; i++) {
    const next = dens(i / m);
    cdf[i] = cdf[i - 1] + prev + 4 * dens((i - 0.5) / m) + next;
    prev = next;
  }
  const q = new Float64Array(KNOTS + 1);
  q[KNOTS] = 1;
  let j = 1;
  for (let i = 1; i < KNOTS; i++) {
    const want = (cdf[m] * i) / KNOTS;
    while (cdf[j] < want) j++;
    q[i] = (j - 1 + (want - cdf[j - 1]) / (cdf[j] - cdf[j - 1] || 1)) / m;
  }
  return table(q);
}

const t = (x: number) => formatNumber(x);

/**
 * Reads one row. `z` is the normal score at the edge of the stated interval and `gauss`
 * gives standard normal quantiles.
 */
export function distribution(
  row: Input,
  z: number,
  level: string,
  gauss: () => (p: number) => number,
): Dist {
  const { name, shape, low, high, likely } = row;
  const need = (ok: unknown, m: string) => check(ok, `${name}: ${m}`, 'estimates');
  const fixed = (v: number): Dist => ({ at: () => v, reading: `Always ${t(v)}`, varies: false });
  if (shape === 'fixed') return fixed(low);
  if (shape === 'chance') {
    need(low >= 0 && low <= 100, 'put the chance in percent, from 0 to 100, under Low.');
    if (low === 0 || low === 100) return fixed(low / 100);
    return {
      at: (p) => (p >= 1 - low / 100 ? 1 : 0),
      reading: `1 with ${t(low)}% chance, otherwise 0`,
      varies: true,
    };
  }
  need(high !== null, 'enter a high value, or choose Fixed.');
  const hi = high!;
  need(hi >= low, 'the high value is below the low value.');
  if (shape === 'integer')
    need(Number.isInteger(low) && Number.isInteger(hi), 'use whole numbers for both ends.');
  if (shape === 'lognormal') need(low > 0, 'a lognormal range must be above zero. Try Normal.');
  if (hi === low) return fixed(low);
  const span = hi - low;
  const limits = `Between ${t(low)} and ${t(hi)}`;
  switch (shape) {
    case 'normal': {
      const m = low + span / 2;
      const sd = span / (2 * z);
      const g = gauss();
      return {
        at: (p) => m + sd * g(p),
        reading: `${level}% between ${t(low)} and ${t(hi)} (mean ${t(m)}, SD ${t(sd)})`,
        varies: true,
      };
    }
    case 'lognormal': {
      const mu = (Math.log(low) + Math.log(hi)) / 2;
      const sigma = Math.log(hi / low) / (2 * z);
      need(mu + 5 * sigma < 200, 'that range is too wide for a lognormal.');
      const g = gauss();
      return {
        at: (p) => Math.exp(mu + sigma * g(p)),
        reading: `${level}% between ${t(low)} and ${t(hi)} (median ${t(Math.exp(mu))})`,
        varies: true,
      };
    }
    case 'uniform':
      return { at: (p) => low + span * p, reading: `${limits}, equally likely`, varies: true };
    case 'integer':
      return {
        at: (p) => Math.min(hi, low + Math.floor(p * (span + 1))),
        reading: `Whole numbers ${t(low)} to ${t(hi)}, equally likely`,
        varies: true,
      };
  }
  const mode = likely ?? low + span / 2;
  need(mode >= low && mode <= hi, 'the most likely value must lie between low and high.');
  const reading = `${limits}, most likely ${t(mode)}`;
  if (shape === 'triangular') {
    const c = (mode - low) / span;
    return {
      at: (p) =>
        p < c
          ? low + Math.sqrt(p * span * (mode - low))
          : hi - Math.sqrt((1 - p) * span * (hi - mode)),
      reading,
      varies: true,
    };
  }
  const beta = betaTable(1 + (4 * (mode - low)) / span, 1 + (4 * (hi - mode)) / span);
  return { at: (p) => low + span * beta(p), reading, varies: true };
}

/** One probability from each of `n` equal strata, in random order. */
export function strata(r: Random, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = Math.floor(r.next() * (i + 1));
    out[i] = out[j];
    out[j] = (i + r.next()) / n;
  }
  return out;
}

export interface Model {
  run: (env: Record<string, number>) => number;
  /** Evaluation steps one run can take. */
  cost: number;
  used: Set<string>;
}

const HEAVY = new Set(['fact', 'gcd', 'lcm', 'median', 'stdev']);

/** Parses lines of `name = expression`; the last line is the result. */
export function model(text: string, names: string[]): Model {
  const lines = text
    .split(/\r?\n|;/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter(Boolean);
  check(lines.length, 'Enter a formula.', 'formula');
  check(lines.length <= 15, 'Keep the formula to 15 lines.', 'formula');
  const work = budget();
  const known = [...names];
  const used = new Set<string>();
  const steps: { name?: string; e: Expr }[] = [];
  let cost = 0;
  lines.forEach((line, i) => {
    const m = /^([A-Za-z_][A-Za-z0-9_]{0,23})\s*:?=(?!=)\s*(.*)$/.exec(line);
    const last = i === lines.length - 1;
    if (!m && !last)
      refuse(
        `Line ${i + 1} needs a name, as in "total = a * b". Only the last line can go unnamed.`,
        'formula',
      );
    const e = parse(m ? m[2] : line, { field: 'formula', variables: known, budget: work });
    for (const v of e.variables) used.add(v);
    for (const n of nodes(e.ast)) cost += n.op === 'call' && HEAVY.has(n.name) ? 8 : 1;
    if (m) {
      check(!known.includes(m[1]), `"${m[1]}" already has a value.`, 'formula');
      check(
        !['__proto__', 'constructor', 'and', 'or', 'not', 'if', 'of'].includes(m[1]),
        `"${m[1]}" can't be used as a name.`,
        'formula',
      );
      known.push(m[1]);
    }
    steps.push({ name: m?.[1], e });
  });
  return {
    cost,
    used,
    run: (env) => {
      let v = 0;
      for (const s of steps) {
        v = s.e.evaluate(env);
        if (s.name) env[s.name] = v;
      }
      return v;
    },
  };
}

/** Ranks from 0, with ties sharing their average. */
export function ranks(xs: ArrayLike<number>): Float64Array {
  const n = xs.length;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const out = new Float64Array(n);
  for (let i = 0; i < n; ) {
    let j = i + 1;
    while (j < n && xs[order[j]] === xs[order[i]]) j++;
    for (let k = i; k < j; k++) out[order[k]] = (i + j - 1) / 2;
    i = j;
  }
  return out;
}

export function pearson(a: Float64Array, b: Float64Array): number {
  const n = a.length;
  const m = (n - 1) / 2;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - m;
    const y = b[i] - m;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** Quantile of sorted values, interpolating between neighbors. */
export function at(s: ArrayLike<number>, p: number): number {
  const pos = (s.length - 1) * p;
  const i = Math.floor(pos);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (pos - i) : s[i];
}
