import { check, type Field, f, formatNumber, mean, type Spec, stdev } from 'formulast';
import { tIsf, tSf } from './dist';

export const BIG = 1e12;

export const value = (label: string, help?: string) =>
  f.number({ label, help, min: -BIG, max: BIG });
export const spread = (label: string, help?: string) =>
  f.number({ label, help, min: 1e-9, max: BIG });
export const out = (label: string, help?: string) => f.number({ label, help });

export const sample = (label: string, min = 2, help?: string, max = 1000) =>
  f.list({ label, help, of: value('Value'), min, max });

export const pairs = (x = 'x', y = 'y', min = 3) =>
  f.table({
    label: 'Data points',
    columns: { x: value(x), y: value(y) },
    min,
    max: 500,
  });

/** A probability between 0 and 1. */
export const chance = (label: string, help?: string) => f.number({ label, help });

export const confidenceField = (advanced = false) =>
  f.percent({
    label: 'Confidence level',
    min: 50,
    max: 99.99,
    default: 95,
    advanced: advanced || undefined,
  });
export const confidence = confidenceField();

export const alpha = f.number({
  label: 'Significance level (α)',
  help: 'The p-value below which a result counts as significant.',
  min: 0.0001,
  max: 0.5,
  default: 0.05,
  advanced: true,
});

export type Tail = 'two' | 'greater' | 'less';
export const tails = (greater: string, less: string) =>
  f.choice({
    label: 'Alternative hypothesis',
    default: 'two',
    options: { two: 'Different (two-sided)', greater, less },
  });

export const pValue = f.number({ label: 'p-value' });
export const verdictField = f.text({ label: 'Conclusion' });

export const verdict = (p: number, a: number) =>
  p < a ? `Significant at α = ${formatNumber(a)}` : `Not significant at α = ${formatNumber(a)}`;

/** p-value from the upper tail of a symmetric statistic. */
export function tailP(stat: number, sf: (x: number) => number, tail: Tail): number {
  if (tail === 'greater') return sf(stat);
  if (tail === 'less') return sf(-stat);
  return Math.min(1, 2 * sf(Math.abs(stat)));
}

/** Count, mean, and sample standard deviation, with rounding dust in the spread read as 0. */
export function moments(xs: number[]) {
  const m = mean(xs);
  const s = stdev(xs);
  const scale = Math.max(Math.abs(m), 1e-300);
  return { n: xs.length, m, s: s > scale * 1e-13 ? s : 0 };
}

export function describe(xs: number[], field: string) {
  const { n, m, s } = moments(xs);
  check(s > 0, 'These values have no spread. Enter values that vary.', field);
  return { n, m, s };
}

/** t statistic, p-value, critical value, and a two-sided interval at 1 − α. */
export function tTest(diff: number, se: number, df: number, tail: Tail, a: number) {
  const t = diff / se;
  const p = tailP(t, (x) => tSf(x, df), tail);
  const critical =
    tail === 'two' ? tIsf(a / 2, df) : tail === 'greater' ? tIsf(a, df) : -tIsf(a, df);
  const half = tIsf(a / 2, df) * se;
  return { t, p, critical, half, conclusion: verdict(p, a) };
}

export const tOutputs = {
  pValue,
  conclusion: verdictField,
  t: out('t statistic'),
  df: out('Degrees of freedom'),
  critical: out('Critical t'),
  standardError: out('Standard error'),
};

export const intervalLow = out('Interval lower bound', 'Two-sided interval at 1 − α.');
export const intervalHigh = out('Interval upper bound', 'Two-sided interval at 1 − α.');

/** Least-squares fit of y on x. */
export function fit(xs: number[], ys: number[], field: string) {
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const tiny = (s: number, m: number) => s <= n * (Math.abs(m) * 1e-13) ** 2 || s === 0;
  check(!tiny(sxx, mx), 'The first values are all the same. Enter values that vary.', field);
  check(!tiny(syy, my), 'The second values are all the same. Enter values that vary.', field);
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const slope = sxy / sxx;
  return { n, mx, my, sxx, syy, r, slope, intercept: my - slope * mx };
}

/** Two-sided p-value for a correlation. */
export function corrP(r: number, n: number): number {
  const rest = 1 - r * r;
  if (rest <= 1e-15) return 0;
  return Math.min(1, 2 * tSf(Math.abs(r) * Math.sqrt((n - 2) / rest), n - 2));
}

/** Reads numbers separated by commas, semicolons, or spaces. */
export function readNumbers(text: string, field: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  return parts.map((s) => {
    const t = s.replace(/^−/, '-');
    check(
      /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t),
      `“${s.slice(0, 20)}” isn’t a number.`,
      field,
    );
    const v = Number(t);
    check(Math.abs(v) <= BIG, 'Keep every number between −1e12 and 1e12.', field);
    return v;
  });
}

/**
 * Decimal places for showing percentages or percentage points. Keeps `least` unless a
 * nonzero size is small, then adds places to show about three significant digits of it.
 */
export function places(sizes: number[], least = 2): number {
  let d = least;
  for (const s of sizes) {
    const a = Math.abs(s);
    if (a > 0 && a < 10 ** (1 - least)) d = Math.max(d, 2 - Math.floor(Math.log10(a)));
  }
  return Math.min(d, 20);
}

/** Distance of a percentage from the nearer of 0 and 100, ignoring rounding dust. */
export function fromEdge(v: number): number {
  const a = Math.min(Math.abs(v), Math.abs(100 - v));
  return v > 50 && a < 1e-10 ? 0 : a;
}

/**
 * The results layout with extra decimals on percentages and percentage points that would
 * otherwise round away. `groups` gives several fields one precision, set by `sizes`.
 * Values too small for eight places come back as text in scientific notation.
 */
export function precise<S extends { outputs: Record<string, Spec> }>(
  spec: S,
  outputs: Record<string, any>,
  groups: { keys: string[]; sizes: number[] }[] = [],
) {
  const rate = (s: Spec) => s.format === 'percent' || s.unit === 'pts';
  const size = (s: Spec, v: number | null) =>
    v === null ? 0 : s.format === 'percent' ? fromEdge(v) : v;
  const widen = (s: Spec, sizes: number[]): Spec => {
    const least = s.decimals ?? 2;
    const d = places(sizes, least);
    return d > least ? { ...s, decimals: d } : s;
  };
  const next = { ...spec.outputs };
  for (const [k, s] of Object.entries(spec.outputs)) {
    if (rate(s)) next[k] = widen(s, [size(s, outputs[k])]);
    else if (s.columns) {
      const columns = { ...s.columns };
      for (const [c, col] of Object.entries(s.columns))
        if (rate(col))
          columns[c] = widen(col, [
            Math.max(0, ...outputs[k].map((r: Record<string, number>) => size(col, r[c]))),
          ]);
      next[k] = { ...s, columns };
    }
  }
  for (const g of groups) for (const k of g.keys) next[k] = widen(spec.outputs[k], g.sizes);
  const values = { ...outputs };
  for (const [k, s] of Object.entries(next)) {
    const v = outputs[k];
    if (rate(s) && (s.decimals ?? 0) > 8 && v !== null && v !== 0 && Math.abs(v) < 1e-6) {
      const n = v.toExponential(2).replace(/\.?0+e/, 'e');
      values[k] = s.format === 'percent' ? `${n}%` : `${n} ${s.unit}`;
      next[k] = { kind: 'text', label: s.label, help: s.help };
    }
  }
  return { spec: { ...spec, outputs: next }, outputs: values };
}

/** The same field with conditions or changes that depend on other inputs. */
export const linked = <T>(field: Field<T>, links: Pick<Spec, 'when' | 'follows'>): Field<T> => ({
  spec: { ...field.spec, ...links },
});
