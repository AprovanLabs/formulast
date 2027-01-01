import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const data = (i: number) => formula.spec.examples[i].inputs.series as number[];
const [monthly, steady, rising, slowing, weekly, quarterly] = [0, 1, 2, 3, 7, 8].map(data);

describe('time series forecast', () => {
  // AICc of the optimum statsmodels ETSModel found on the same series.
  it.each([
    [monthly, 'holtWinters', 12, 355.53],
    [steady, 'simple', 1, 176.9],
    [rising, 'holt', 1, 158.38],
    [slowing, 'damped', 1, 178.97],
    [quarterly, 'holtWintersDamped', 4, 192.71],
    [weekly, 'seasonal', 7, 141.22],
  ] as [number[], string, number, number][])(
    'fits about as well as statsmodels (%#)',
    (series, model, season, aicc) => {
      const o = run(formula, { series, model, season });
      expect(o.aicc).toBeLessThan(aicc + 0.5);
      expect(o.aicc).toBeGreaterThan(aicc - 3);
    },
  );

  it('matches the closed-form variance for Holt’s method', () => {
    const [a, b] = [0.5, 0.2];
    const o = run(formula, { series: rising, model: 'holt', alpha: a, beta: b, horizon: 10 });
    const w = (r: any) => r.high - r.low;
    const h = 10;
    const v = 1 + (h - 1) * (a * a + a * b * h + (b * b * h * (2 * h - 1)) / 6);
    expect((w(o.forecast[9]) / w(o.forecast[0])) ** 2).toBeCloseTo(v, 8);
  });

  it('gives the same fit at any scale', () => {
    const o = run(formula, { series: rising });
    const p = run(formula, { series: rising.map((v) => v * 1000 + 5e6) });
    expect(p.chosen).toBe(o.chosen);
    expect((p.next - 5e6) / 1000).toBeCloseTo(o.next, 3);
  });

  it('handles flat and perfectly regular series', () => {
    const flat = run(formula, { series: [7, 7, 7, 7, 7, 7, 7, 7, 7, 7] });
    expect(flat.next).toBe(7);
    expect(flat.nextHigh).toBe(7);
    const line = run(formula, {
      series: Array.from({ length: 12 }, (_, i) => 10 + 3 * i),
      model: 'holt',
    });
    expect(line.next).toBeCloseTo(46, 3);
    const cyc = run(formula, {
      series: Array.from({ length: 16 }, (_, i) => [5, 9, 7, 3][i % 4]),
      season: 4,
    });
    expect(cyc.next).toBeCloseTo(5, 3);
  });

  it('fits the parameters left open', () => {
    const o = run(formula, { series: rising, model: 'holt', alpha: 0.4 });
    expect(o.fittedAlpha).toBe(0.4);
    expect(o.fittedBeta).toBeLessThanOrEqual(0.4);
  });

  it('labels periods with dates', () => {
    const o = run(formula, {
      series: quarterly,
      season: 4,
      start: '2027-01-31',
      spacing: 'quarter',
    });
    expect(o.forecast[0].date).toBe('2033-01-31');
    expect(o.chart[1].at).toBe('Q2 2027');
  });

  it('refuses series too short for the model', () => {
    expect(refusal(formula, { series: rising, season: 24 })).toContain('at least 48');
    expect(refusal(formula, { series: rising, start: '0500-01-01' })).toContain('start date');
  });
});
