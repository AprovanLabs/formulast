import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import {
  acceleration,
  jackknife,
  Rng,
  resampler,
  type Spec,
  type Stat,
  sorted,
  statistic,
} from './boot';
import formula from './formula';

// biome-ignore format: compact data
const orders = [42.0, 18.0, 65.0, 23.0, 120.0, 37.0, 29.0, 54.0, 210.0, 31.0, 46.0, 27.0, 88.0, 35.0, 19.0, 61.0, 44.0, 150.0, 33.0, 26.0, 72.0, 39.0, 58.0, 24.0, 95.0];
// biome-ignore format: compact data
const before = [310.0, 285.0, 402.0, 350.0, 298.0, 520.0, 333.0, 371.0, 289.0, 445.0, 362.0, 318.0, 610.0, 340.0, 305.0, 388.0];
// biome-ignore format: compact data
const after = [290.0, 301.0, 355.0, 322.0, 270.0, 430.0, 315.0, 340.0, 296.0, 380.0, 331.0, 300.0, 470.0, 352.0, 281.0, 349.0, 312.0, 366.0];
const after16 = after.slice(0, 16);
// biome-ignore format: compact data
const big = [20.1, 24.0, 17.0, 11.8, 15.3, 11.1, 20.8, 44.9, 14.9, 13.8, 26.9, 24.9, 21.4, 11.5, 19.7, 30.5, 9.0, 15.3, 6.4, 9.3, 6.7, 17.4, 9.4, 23.6, 22.1, 18.0, 4.4, 14.5, 19.5, 21.5, 8.0, 15.1, 11.2, 12.4, 38.0, 12.4, 19.7, 34.1, 14.2, 18.8, 21.5, 20.9, 9.6, 21.0, 45.4, 7.9, 33.6, 21.6, 13.7, 66.7, 31.7, 9.8, 21.0, 28.4, 17.9, 30.3, 19.3, 30.0, 47.6, 13.4, 22.7, 15.2, 21.7, 9.9, 14.2, 17.9, 34.4, 39.9, 9.1, 12.5, 29.6, 6.1, 15.2, 18.9, 42.7, 30.4, 16.5, 16.1, 17.3, 50.1];
// biome-ignore format: compact data
const big2 = [19.8, 21.1, 29.3, 23.1, 22.2, 14.1, 24.4, 19.7, 44.0, 34.0, 24.2, 34.3, 20.7, 41.5, 24.5, 32.8, 12.9, 29.2, 10.5, 8.9, 21.1, 15.6, 26.6, 75.4, 16.2, 18.0, 27.2, 31.4, 22.5, 22.1, 34.9, 31.8, 14.6, 23.6, 25.0, 14.5, 27.9, 16.0, 39.9, 27.0, 25.7, 18.3, 23.1, 9.0, 13.9, 29.4, 8.5, 37.5, 10.2, 35.8, 16.1, 36.2, 26.2, 11.4, 45.8, 50.4, 23.7, 21.4, 22.6, 15.1, 42.5];

// scipy.stats.bootstrap with 40,000 resamples: lower, upper, standard error.
const reference: [Record<string, any>, number, number, number][] = [
  [{ values: orders, statistic: 'mean', method: 'bca' }, 44.28, 81.64, 8.9103],
  [{ values: orders, statistic: 'median', method: 'bca' }, 31, 61, 7.4055],
  [{ values: orders, statistic: 'trimmed', method: 'bca' }, 37.952, 70.952, 8.3374],
  [{ values: orders, statistic: 'stdev', method: 'bca' }, 28.516, 72.573, 10.862],
  [{ values: orders, statistic: 'percentile', method: 'bca' }, 69.2, 210, 31.997],
  [{ values: orders, statistic: 'iqr', method: 'bca' }, 18, 87, 15.092],
  [{ values: orders, statistic: 'cv', method: 'bca' }, 0.58788, 1.0669, 0.12212],
  [{ values: orders, statistic: 'geometric', method: 'bca' }, 37.011, 60.89, 5.9664],
  [{ values: orders, method: 'percentile', level: 90.0 }, 44.16, 73.44, 8.9103],
  [{ values: orders, method: 'basic', level: 90.0 }, 42.24, 71.52, 8.9103],
  [{ values: big, statistic: 'median', method: 'percentile' }, 15.3, 20.9, 1.2632],
  [{ values: big, statistic: 'iqr', method: 'percentile' }, 7.7, 17.825, 2.922],
  [{ values: big, statistic: 'percentile', method: 'percentile' }, 30.3, 44.95, 4.3377],
  [{ values: big2, statistic: 'median', method: 'percentile' }, 21.1, 26.6, 1.2128],
  [{ values: big2, statistic: 'iqr', method: 'bca' }, 11.1, 21.4, 2.736],
  [{ values: after, other: before, compare: 'difference', method: 'bca' }, -90.943, 7.6867, 24.603],
  [
    { values: after, other: before, compare: 'ratio', statistic: 'stdev', method: 'bca' },
    0.26493,
    1.2164,
    0.26938,
  ],
  [{ values: after16, other: before, compare: 'paired', method: 'bca' }, -57.5, -19.062, 9.4404],
  [
    { values: big2, other: big, compare: 'difference', statistic: 'median', method: 'percentile' },
    1.9,
    8.9,
    1.7559,
  ],
];

describe('bootstrap interval', () => {
  it.each(reference.map((r, i) => [i, ...r] as const))(
    'agrees with scipy case %i',
    (_i, inputs, lo, hi, se) => {
      const o = run(formula, { ...inputs, resamples: 5000 });
      expect(o.used).toBe(inputs.method);
      expect(Math.abs(o.lower - lo)).toBeLessThan(0.5 * se);
      expect(Math.abs(o.upper - hi)).toBeLessThan(0.5 * se);
      expect(Math.abs(o.standardError / se - 1)).toBeLessThan(0.1);
    },
  );

  it('repeats with the same seed', () => {
    const a = run(formula, { values: orders, seed: 3 });
    expect(run(formula, { values: orders, seed: 3 }).lower).toBe(a.lower);
    expect(run(formula, { values: orders, seed: 4 }).lower).not.toBe(a.lower);
  });

  it('caps resamples for large samples', () => {
    const values = Array.from({ length: 200 }, (_, i) => i + 1);
    const o = run(formula, { values, resamples: 5000 });
    expect(o.draws).toBeLessThan(5000);
    expect(o.note).toContain('resamples');
  });

  it('falls back to the percentile interval when BCa is undefined', () => {
    // Every jackknife median is 5, but some resamples differ.
    const o = run(formula, { values: [5, 5, 5, 5, 5, 9, 9], statistic: 'median' });
    expect(o.used).toBe('percentile');
    expect(o.note).toContain('BCa is undefined');
  });

  it('refuses a coefficient of variation that some resamples leave undefined', () => {
    const values = [...new Array(14).fill(0), 3, 5, 2, 8, 4, 6];
    for (let seed = 1; seed <= 20; seed++)
      expect(refusal(formula, { values, statistic: 'cv', seed })).toContain('undefined in some');
    expect(refusal(formula, { values: [0, 0, 0, 0, 0, 0, 2, 5, 3], statistic: 'cv' })).toContain(
      'undefined in some',
    );
    expect(
      refusal(formula, { values, other: orders, compare: 'difference', statistic: 'cv' }),
    ).toContain('undefined in some');
  });

  it('keeps resampled spreads exact', () => {
    const rng = new Rng(1);
    const sd = resampler(sorted([0.1, 0.1, 0.1, 0.7]), { stat: 'stdev', p: 0 }, rng);
    const cv = resampler(sorted([0.1, 0.1, 0.1, 0.7]), { stat: 'cv', p: 0 }, rng);
    const draws = Array.from({ length: 200 }, () => sd());
    expect(draws).toContain(0);
    expect(draws.every((d) => d === 0 || d > 0.1)).toBe(true);
    expect(Array.from({ length: 200 }, () => cv())).toContain(0);
    const odd = resampler(sorted([1, 1, 1, 1e12]), { stat: 'stdev', p: 0 }, rng);
    expect(Array.from({ length: 100 }, () => odd())).toContain(0);
  });

  it('refuses a ratio whose denominator is zero after trimming', () => {
    const other = [0, 0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.7];
    expect(
      refusal(formula, { values: orders, other, compare: 'ratio', statistic: 'trimmed', trim: 20 }),
    ).toContain('undefined in some');
  });

  it('shows enough digits for a narrow interval', () => {
    const values = [101325, 101330, 101322, 101328, 101326, 101324, 101331, 101327, 101329, 101323];
    const read = (t: string) => t.split(' to ').map((p) => Number(p.replace(/,/g, '')));
    for (const k of [1, 1e-10, 1e-6, 1e6, -1]) {
      const o = run(formula, { values: values.map((v) => v * k) });
      const [lo, hi] = read(o.interval);
      const width = o.upper - o.lower;
      expect(hi).toBeGreaterThan(lo);
      expect(Math.abs(lo - o.lower)).toBeLessThan(0.06 * width);
      expect(Math.abs(hi - o.upper)).toBeLessThan(0.06 * width);
    }
  });

  it('refuses unsuitable data', () => {
    expect(refusal(formula, { values: [0, 1, 2], statistic: 'geometric' })).toContain('above zero');
    expect(refusal(formula, { values: orders, compare: 'difference' })).toContain('sample B');
    expect(refusal(formula, { values: orders, other: before, compare: 'paired' })).toContain(
      'same length',
    );
    expect(
      refusal(formula, { values: orders, other: [5, 5, 5], compare: 'ratio', statistic: 'stdev' }),
    ).toContain('undefined');
  });
});

describe('jackknife', () => {
  const stats: Stat[] = [
    'mean',
    'median',
    'trimmed',
    'stdev',
    'percentile',
    'iqr',
    'cv',
    'geometric',
  ];
  it.each(stats)('matches leaving each value out for %s', (stat) => {
    const spec: Spec = { stat, p: stat === 'trimmed' ? 0.2 : 0.9 };
    for (const data of [orders, after16]) {
      const s = sorted(data);
      const fast = jackknife(s, spec);
      s.forEach((_, i) => {
        const rest = Array.from(s).filter((_v, j) => j !== i);
        expect(fast[i]).toBeCloseTo(statistic(rest, spec), 9);
      });
    }
  });

  it('gives the textbook acceleration for the mean', () => {
    const m = orders.reduce((a, b) => a + b, 0) / orders.length;
    const d = orders.map((v) => v - m);
    const want = d.reduce((a, b) => a + b ** 3, 0) / (6 * d.reduce((a, b) => a + b ** 2, 0) ** 1.5);
    expect(acceleration([jackknife(sorted(orders), { stat: 'mean', p: 0 })])).toBeCloseTo(want, 12);
  });
});
