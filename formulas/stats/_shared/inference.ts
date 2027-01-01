import { check, type Field, f, type Spec } from 'formulast';
import { readNumbers, type Tail } from './common';
import { betaTails, binomTails, lgamma, normSf } from './dist';

/** The same field with conditions or changes that depend on other inputs. */
export const depend = <T>(field: Field<T>, links: Partial<Spec>): Field<T> => ({
  spec: { ...field.spec, ...links },
});

export const unit = (p: number) => Math.min(1, Math.max(0, p));

/** A whole-number count input. */
export const count = (label: string, max = 1e6, help?: string, min = 0) =>
  f.integer({ label, help, min, max });

/** A probability between 0 and 1 that may be absent. */
export const maybe = (label: string, help?: string) => f.optional(f.number({ label, help }));

export const scipy = (name: string) => ({
  title: `SciPy reference: scipy.stats.${name}`,
  url: `https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.${name}.html`,
});

export const nist = (section: string, path: string) => ({
  title: `NIST/SEMATECH e-Handbook of Statistical Methods, ${section}`,
  url: `https://www.itl.nist.gov/div898/handbook/${path}.htm`,
});

// Data entry

export const groupsField = (min = 3, max = 20, each = 2000) =>
  f.list({
    label: 'Groups',
    help: 'One group per line, such as “Control: 4, 5, 6”.',
    of: f.text({ label: 'Group', maxLength: each }),
    min,
    max,
  });

/** Reads groups written “Name: 1, 2, 3”. */
export function readGroups(lines: string[], least: number, most = 2000, field = 'groups') {
  let total = 0;
  return lines.map((line, i) => {
    const at = line.indexOf(':');
    const name = (at >= 0 ? line.slice(0, at).trim().slice(0, 40) : '') || `Group ${i + 1}`;
    const xs = readNumbers(line.slice(at + 1), field);
    check(xs.length >= least, `${name} needs at least ${least} values.`, field);
    total += xs.length;
    check(total <= most, `Use at most ${most} values in total.`, field);
    return { name, xs };
  });
}

/** Reads a grid with one row per line or semicolon. */
export function readGrid(
  text: string,
  field: string,
  lim: { rows: [number, number]; cols: [number, number]; cells?: number },
  what = 'rows',
  across = 'columns',
): number[][] {
  const grid = text
    .split(/[\n;|]/)
    .map((line) => readNumbers(line, field))
    .filter((r) => r.length);
  const R = grid.length;
  check(R >= lim.rows[0], `Enter at least ${lim.rows[0]} ${what}.`, field);
  check(R <= lim.rows[1], `Use at most ${lim.rows[1]} ${what}.`, field);
  const C = grid[0].length;
  check(
    grid.every((r) => r.length === C),
    'Give every row the same number of values.',
    field,
  );
  check(C >= lim.cols[0], `Enter at least ${lim.cols[0]} ${across}.`, field);
  check(C <= lim.cols[1], `Use at most ${lim.cols[1]} ${across}.`, field);
  if (lim.cells) check(R * C <= lim.cells, `Use at most ${lim.cells} values in total.`, field);
  return grid;
}

export const columnsOf = (g: number[][]) => g[0].map((_, j) => g.map((r) => r[j]));

/** Names for `n` columns from optional comma-separated text. */
export function namesFor(text: string | null, n: number, noun: string, field = 'names') {
  if (text === null || !text.trim()) return Array.from({ length: n }, (_, i) => `${noun} ${i + 1}`);
  const names = text.split(',').map((s) => s.trim().slice(0, 40));
  check(names.length === n, `Give ${n} names separated by commas, one per column.`, field);
  return names.map((s, i) => s || `${noun} ${i + 1}`);
}

export const namesField = f.optional(
  f.text({
    label: 'Column names',
    help: 'Optional names separated by commas.',
    maxLength: 400,
    advanced: true,
  }),
);

// Ranks

/** Midranks from 1, and Σ(t³ − t) over groups of ties. */
export function rank(xs: number[]) {
  const n = xs.length;
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const ranks = new Array<number>(n);
  let ties = 0;
  for (let i = 0; i < n; ) {
    let j = i + 1;
    while (j < n && xs[order[j]] === xs[order[i]]) j++;
    const t = j - i;
    const r = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) ranks[order[k]] = r;
    ties += t * t * t - t;
    i = j;
  }
  return { ranks, ties };
}

/** p-value from [P(X ≤ x), P(X ≥ x)] of a symmetric discrete statistic. */
export function discreteP(lower: number, upper: number, tail: Tail) {
  if (tail === 'less') return unit(lower);
  if (tail === 'greater') return unit(upper);
  return unit(2 * Math.min(lower, upper));
}

/** z for a rank statistic, with an optional continuity correction of 0.5. */
export function rankZ(stat: number, mean: number, sd: number, tail: Tail, correct: boolean) {
  const d = stat - mean;
  const c = !correct ? 0 : tail === 'greater' ? 0.5 : tail === 'less' ? -0.5 : 0.5 * Math.sign(d);
  return (d - c) / sd;
}

export const zP = (z: number, tail: Tail) =>
  tail === 'greater'
    ? normSf(z)
    : tail === 'less'
      ? normSf(-z)
      : Math.min(1, 2 * normSf(Math.abs(z)));

export const methodField = f.choice({
  label: 'p-value method',
  default: 'auto',
  advanced: true,
  options: {
    auto: 'Automatic',
    exact: 'Exact',
    normal: 'Normal approximation',
  },
});

export const continuityField = f.boolean({
  label: 'Continuity correction',
  help: 'Applies to the normal approximation only.',
  default: true,
  advanced: true,
});

// Distributions

/** ln B(a, b). */
export const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);

/** The x in [lo, hi] where the rising function g(x) reaches `target`, by safeguarded secant steps. */
export function invertRising(
  g: (x: number) => number,
  target: number,
  lo: number,
  hi: number,
  tol = 1e-13,
): number {
  let a = g(lo) - target;
  let b = g(hi) - target;
  if (a >= 0) return lo;
  if (b <= 0) return hi;
  let side = 0;
  let x = (lo + hi) / 2;
  for (let i = 0; i < 150; i++) {
    // Illinois regula falsi, falling back to bisection now and then.
    x = i % 4 === 3 ? (lo + hi) / 2 : (lo * b - hi * a) / (b - a);
    if (!(x > lo && x < hi)) x = (lo + hi) / 2;
    if (x <= lo || x >= hi || hi - lo <= tol * Math.max(Math.abs(x), 1e-300)) break;
    const c = g(x) - target;
    if (c === 0) return x;
    if (c < 0) {
      lo = x;
      a = c;
      if (side === -1) b /= 2;
      side = -1;
    } else {
      hi = x;
      b = c;
      if (side === 1) a /= 2;
      side = 1;
    }
  }
  return x;
}

/** Quantile of Beta(a, b). */
export function betaInv(p: number, a: number, b: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  if (p > 0.5) return 1 - betaInv(1 - p, b, a);
  // Start from a bracket around the mean and search on a log scale for small values.
  let hi = Math.min(1, (a / (a + b)) * 2);
  while (hi < 1 && betaTails(a, b, hi)[0] < p) hi = Math.min(1, hi * 2);
  let lo = hi / 2;
  for (let i = 0; i < 200 && lo > 1e-300 && betaTails(a, b, lo)[0] > p; i++) {
    hi = lo;
    lo = lo < 1e-3 ? lo * lo : lo / 4;
  }
  if (lo < hi / 8) {
    const l = invertRising((t) => betaTails(a, b, Math.exp(t))[0], p, Math.log(lo), Math.log(hi));
    return Math.exp(l);
  }
  return invertRising((x) => betaTails(a, b, x)[0], p, lo, hi);
}

/** Clopper–Pearson interval for a binomial proportion. */
export const clopperPearson = (k: number, n: number, alpha: number): [number, number] => [
  k === 0 ? 0 : betaInv(alpha / 2, k, n - k + 1),
  k === n ? 1 : betaInv(1 - alpha / 2, k + 1, n - k),
];

/** Wilson score interval for a binomial proportion. */
export function wilson(k: number, n: number, z: number): [number, number] {
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [k === 0 ? 0 : unit(c - h), k === n ? 1 : unit(c + h)];
}

/**
 * Exact binomial p-value. Two-sided sums every outcome no likelier than the one seen,
 * with the relative tolerance 1e-7 that R and SciPy use.
 */
export function binomTest(k: number, n: number, p: number, tail: Tail): number {
  const lower = binomTails(k, n, p)[0];
  const upper = binomTails(k - 1, n, p)[1];
  if (tail === 'less') return lower;
  if (tail === 'greater') return upper;
  const mean = n * p;
  if (k === mean) return 1;
  const ratio = Math.log(p) - Math.log1p(-p);
  // ln of P(X = i) ÷ P(X = k), walked outward from the nearer side for precision.
  const lrel = (i: number) =>
    lgamma(k + 1) - lgamma(i + 1) + lgamma(n - k + 1) - lgamma(n - i + 1) + (i - k) * ratio;
  const limit = Math.log1p(1e-7);
  if (k < mean) {
    // Smallest i above the mean with P(i) ≤ P(k).
    let lo = Math.ceil(mean);
    let hi = n + 1;
    while (lo < hi) {
      const m = Math.floor((lo + hi) / 2);
      if (lrel(m) <= limit) hi = m;
      else lo = m + 1;
    }
    return unit(lower + binomTails(lo - 1, n, p)[1]);
  }
  // Largest i below the mean with P(i) ≤ P(k).
  let lo = -1;
  let hi = Math.floor(mean);
  while (lo < hi) {
    const m = Math.ceil((lo + hi) / 2);
    if (lrel(m) <= limit) lo = m;
    else hi = m - 1;
  }
  return unit(upper + binomTails(lo, n, p)[0]);
}

// Continuous distributions

export const percentileField = (d = 90) =>
  f.percent({ label: 'Percentile to look up', min: 0.001, max: 99.999, default: d });

/** P(a < X < b) from two tail pairs, without cancellation. */
export const between = (a: [number, number], b: [number, number]) =>
  unit(a[0] > 0.5 ? a[1] - b[1] : b[0] - a[0]);
