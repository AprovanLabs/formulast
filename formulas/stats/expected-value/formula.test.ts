import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const r = (choice: string, outcome: string, probability: number, value: number) => ({
  choice,
  outcome,
  probability,
  value,
});

describe('expected value', () => {
  it('values a fair die', () => {
    const o = run(formula, {
      outcomes: [1, 2, 3, 4, 5, 6].map((v) => r('Die', String(v), 100 / 6, v)),
    });
    expect(o.bestValue).toBeCloseTo(3.5, 12);
    expect(o.comparison[0].spread).toBeCloseTo(Math.sqrt(35 / 12), 12);
    expect(o.evpi).toBeNull();
  });

  it('ignores impossible outcomes in best and worst', () => {
    const o = run(formula, { outcomes: [r('A', 'x', 100, 5), r('A', 'y', 0, -100)] });
    expect(o.comparison[0]).toMatchObject({ worst: 5, best: 5, spread: 0, loss: 0 });
  });

  it('matches scenarios across order and case', () => {
    const o = run(formula, {
      outcomes: [
        r('A', 'Rain', 50, 10),
        r('B', 'sun', 50, 10),
        r('a', 'Sun', 50, 0),
        r('B', 'rain', 50, 0),
      ],
    });
    expect(o.best).toBe('Tie: A and B');
    expect(o.evpi).toBe(5);
    expect(o.loss).toBeNull();
  });

  it('gives zero EVPI when one choice dominates or all are certain', () => {
    expect(
      run(formula, {
        outcomes: [r('A', 'x', 50, 10), r('A', 'y', 50, 8), r('B', 'x', 50, 1), r('B', 'y', 50, 2)],
      }).evpi,
    ).toBe(0);
    expect(
      run(formula, { outcomes: [r('__proto__', '', 100, 1), r('constructor', '', 100, 2)] }).evpi,
    ).toBe(0);
  });

  it('withholds EVPI without shared scenarios', () => {
    const base = [r('A', 'x', 50, 1), r('A', 'y', 50, 2)];
    for (const [other, why] of [
      [[r('B', 'x', 50, 1), r('B', 'z', 50, 2)], 'different outcomes'],
      [[r('B', '', 50, 1), r('B', 'y', 50, 2)], 'unnamed'],
      [[r('B', 'x', 50, 1), r('B', 'x', 50, 2)], 'repeats'],
    ] as const) {
      const o = run(formula, { outcomes: [...base, ...other] });
      expect(o.evpi).toBeNull();
      expect(o.note).toContain(why);
    }
  });

  it('requires probabilities to total 100%', () => {
    const thirds = [1, 2, 3].map((v) => r('A', `o${v}`, 33.33, v));
    expect(refusal(formula, { outcomes: thirds })).toContain('99.99%');
    expect(run(formula, { outcomes: thirds, rescale: true }).bestValue).toBeCloseTo(2, 12);
    expect(refusal(formula, { outcomes: [r('', 'x', 100, 1)] })).toContain('choice name');
  });
});
