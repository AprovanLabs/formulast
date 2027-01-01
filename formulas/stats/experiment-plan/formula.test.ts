import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import sampleSize from '../sample-size/formula';
import formula from './formula';

const base = { baseline: 10, lift: 10, traffic: 5000 };

describe('experiment plan', () => {
  it('agrees with the sample size formula for an even split', () => {
    for (const [b, l, conf, power, oneSided] of [
      [10, 20, 95, 80, false],
      [3, 15, 99, 90, true],
      [60, 5, 90, 70, false],
    ] as const) {
      const o = run(formula, {
        baseline: b,
        lift: l,
        traffic: 1e6,
        confidence: conf,
        power,
        oneSided,
      });
      const s = run(sampleSize, {
        goal: 'compare',
        baseline: b,
        target: b * (1 + l / 100),
        level: conf,
        power,
        oneSided,
      });
      expect(o.controlSize).toBe(s.size);
      // The unrounded search agrees with the composed size.
      const days = 100;
      const back = run(formula, {
        goal: 'effect',
        baseline: b,
        fixedDays: days,
        traffic: Math.ceil((2 * s.size) / days),
        confidence: conf,
        power,
        oneSided,
      });
      expect(back.detectable!).toBeLessThanOrEqual(l + 1e-6);
      expect(back.detectable!).toBeGreaterThan(l * 0.98);
    }
  });

  it('treats mirrored splits nearly alike and costs more than even', () => {
    const even = run(formula, base);
    const same = run(formula, { ...base, split: 'custom', controlShare: 50 });
    expect(same.controlSize).toBe(even.controlSize);
    const lopsided = run(formula, { ...base, split: 'custom', controlShare: 90 });
    expect(lopsided.total).toBeGreaterThan(even.total);
    expect(lopsided.controlSize / lopsided.variantSize).toBeCloseTo(9, 1);
  });

  it('needs more traffic with a correction for several variants', () => {
    const on = run(formula, { ...base, variants: 4 });
    const off = run(formula, { ...base, variants: 4, bonferroni: false });
    expect(on.alphaUsed).toBeCloseTo(1.25, 9);
    expect(on.controlSize).toBeGreaterThan(off.controlSize);
    expect(off.controlSize).toBe(run(formula, base).controlSize);
    expect(on.arms).toHaveLength(5);
  });

  it('detects smaller changes over longer runs', () => {
    for (const [baseline, lift, direction] of [
      [10, 10, 'up'],
      [10, 10, 'down'],
      [0.5, 50, 'up'],
      [90, 2, 'up'],
    ] as const) {
      const o = run(formula, { baseline, lift, direction, traffic: 1e5 });
      o.curve.forEach((r: { effect: number }, n: number) => {
        if (n) expect(r.effect).toBeLessThan(o.curve[n - 1].effect);
      });
    }
  });

  it('quarters the sample when the change doubles for an average', () => {
    const m = { metric: 'mean', average: 100, sd: 50, traffic: 1e5, scale: 'absolute' };
    const a = run(formula, { ...m, change: 1 }).controlSize;
    const b = run(formula, { ...m, change: 2 }).controlSize;
    expect(a / b).toBeCloseTo(4, 2);
    const c = run(formula, { ...m, change: 1, correlation: 0.6 }).controlSize;
    expect(c / a).toBeCloseTo(0.64, 3);
  });

  it('honors the shortest run', () => {
    const o = run(formula, { ...base, traffic: 1e8, minDays: 10 });
    expect(o.minRun).toBe(1);
    expect(o.days).toBe(14);
  });

  it('warns about an uneven split only when it costs traffic', () => {
    const m = { metric: 'mean', average: 100, sd: 20, lift: 5, traffic: 10000, variants: 4 };
    const shared = run(formula, { ...m, split: 'custom', controlShare: 33.3 });
    expect(shared.total).toBeLessThan(run(formula, m).total);
    expect(shared.note ?? '').not.toContain('even one');
    const fixed = run(formula, { ...m, goal: 'effect', split: 'custom', controlShare: 33.3 });
    expect(fixed.note ?? '').not.toContain('even one');
    // A 3:1 split of two groups needs (1 + 3)² ÷ (4 × 3) = 4/3 of the traffic.
    const one = run(formula, { ...m, variants: 1, split: 'custom', controlShare: 75 });
    expect(one.note).toContain('33.3% more total traffic');
    expect(run(formula, { ...base, split: 'custom', controlShare: 90 }).note).toContain('even one');
  });

  it('checks expected counts group by group', () => {
    const r = { baseline: 10, scale: 'absolute', change: 15, traffic: 1000, split: 'custom' };
    const o = run(formula, { ...r, controlShare: 90 });
    expect(o.controlSize * 0.1).toBeGreaterThan(10);
    expect(o.variantSize * 0.25).toBeGreaterThan(10);
    expect(o.note ?? '').not.toContain('Fewer than 10');
    expect(run(formula, { ...r, controlShare: 10 }).note).toContain('Fewer than 10');
  });

  it('refuses impossible plans', () => {
    expect(refusal(formula, { ...base, baseline: 1, lift: 0.5 })).toContain('0.01');
    expect(refusal(formula, { ...base, direction: 'down', lift: 100 })).toContain('outside');
    expect(refusal(formula, { goal: 'effect', baseline: 99.9, traffic: 100 })).toContain('no room');
    expect(
      refusal(formula, {
        metric: 'mean',
        average: 5,
        sd: 2,
        direction: 'down',
        lift: 150,
        traffic: 100,
      }),
    ).toContain('larger than');
    expect(refusal(formula, { ...base, traffic: 1 })).toContain('ten years');
  });
});
