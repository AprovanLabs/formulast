import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { loan: 300000, rate: 6, index: 3.25, margin: 2.75 };

it('equals a fixed-rate loan when the rate never moves', () => {
  const r = run(formula, base);
  const m = 0.005;
  const pay = (300000 * m) / (1 - (1 + m) ** -360);
  expect(r.firstPayment).toBeCloseTo(pay, 6);
  expect(r.interest).toBeCloseTo(pay * 360 - 300000, 3);
});

it('respects every cap and the floor', () => {
  for (const drift of [-2, 0.7, 3]) {
    for (const every of ['three', 'six', 'twelve']) {
      const r = run(formula, { ...base, index: 9, drift, every, firstCap: 2, laterCap: 1 });
      const rows = r.schedule.slice(1);
      for (let k = 1; k < rows.length; k++) {
        const move = Math.abs(rows[k].pathRate - rows[k - 1].pathRate);
        expect(move).toBeLessThanOrEqual((k === 1 ? 2 : 1) + 1e-9);
        expect(rows[k].pathRate).toBeLessThanOrEqual(11);
        expect(rows[k].pathRate).toBeGreaterThanOrEqual(2.75);
        expect(rows[k].topRate).toBeGreaterThanOrEqual(rows[k].pathRate);
      }
      expect(r.worstPeak).toBeGreaterThanOrEqual(r.peak - 1e-6);
    }
  }
});

it('rounds exact halves of an eighth down', () => {
  expect(run(formula, { ...base, index: 3.3125, rounding: true }).indexed).toBe(6);
  expect(run(formula, { ...base, index: 3.32, rounding: true }).indexed).toBe(6.125);
});

it('reports no later peak when caps forbid any rise', () => {
  const r = run(formula, { ...base, lifeCap: 0 });
  expect(r.worstWhen).toBe('From the start');
});
