import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const go = (amount: number, w: number[], extra: Record<string, any> = {}) =>
  run(formula, { amount, shares: w.map((weight) => ({ weight })), ...extra });
const got = (amount: number, w: number[], extra: Record<string, any> = {}) =>
  go(amount, w, extra).allocation.map((a: any) => a.amount);

/** One unit at a time, with exact integer comparison. */
function greedy(units: number, w: number[], odd: boolean) {
  const s = w.map(() => 0);
  const d = (k: number) => (odd ? 2 * k + 1 : k + 1);
  for (let u = 0; u < units; u++) {
    let b = -1;
    for (let i = 0; i < w.length; i++)
      if (w[i] > 0 && (b < 0 || w[i] * d(s[b]) > w[b] * d(s[i]))) b = i;
    s[b]++;
  }
  return s;
}

describe('proportional allocation', () => {
  it('reproduces the published largest remainder example', () => {
    expect(got(11, [47000, 16000, 15800, 12000, 6100, 3100], { increment: 1 })).toEqual([
      5, 2, 2, 1, 1, 0,
    ]);
  });

  it('matches unit-by-unit divisor methods', () => {
    const rnd = seeded(3);
    for (let t = 0; t < 50; t++) {
      const w = Array.from({ length: 2 + (t % 7) }, () => Math.floor(rnd() * 30));
      w[0] += 1;
      const units = Math.floor(rnd() * 300);
      expect(got(units, w, { increment: 1, method: 'jefferson' })).toEqual(greedy(units, w, false));
      expect(got(units, w, { increment: 1, method: 'webster' })).toEqual(greedy(units, w, true));
    }
  });

  it('is exact where floating point drifts', () => {
    expect(got(0.3, [0.1, 0.2])).toEqual([0.1, 0.2]);
    expect(got(1.15, [1, 1])).toEqual([0.58, 0.57]);
    expect(go(1e12, [1, 1, 1]).allocation[0].amount).toBe(333333333333.34);
  });

  it('mirrors negative amounts and reads all-negative weights by size', () => {
    expect(got(-100, [1, 1, 1])).toEqual([-33.34, -33.33, -33.33]);
    expect(got(90, [-2, -1])).toEqual([60, 30]);
    expect(got(0, [1, 2])).toEqual([0, 0]);
    expect(got(10, [0, 3])).toEqual([0, 10]);
  });

  it('handles mixed signs', () => {
    expect(got(10, [3, -1], { increment: 1 })).toEqual([15, -5]);
    expect(got(1, [2, 2, -1], { increment: 0.01, method: 'largest' })).toEqual([0.66, 0.67, -0.33]);
  });

  it('rounds the amount only when asked', () => {
    expect(refusal(formula, { amount: 1.005, shares: [{ weight: 1 }] })).toContain('1.00 or 1.01');
    expect(go(1.005, [1], { snap: true }).allocated).toBe(1.01);
    expect(go(1000, [1, 2], { currency: 'JPY' }).allocation[1]).toMatchObject({
      name: 'Share 2',
      amount: 667,
    });
  });

  it('refuses unusable input', () => {
    const no = (w: number[], extra = {}) =>
      refusal(formula, { amount: 10, shares: w.map((weight) => ({ weight })), ...extra });
    expect(no([0, 0])).toContain('other than zero');
    expect(no([1, -2])).toContain('more than zero');
    expect(no([1e-12, 1])).toContain('too close');
    expect(no([1], { increment: 0.015 })).toContain('two decimal');
    expect(no([1], { increment: 0.5, currency: 'JPY' })).toContain('whole-number');
    expect(no([1e12, -999999999999.9], { amount: 1e12 })).toContain('too small');
  });
});
