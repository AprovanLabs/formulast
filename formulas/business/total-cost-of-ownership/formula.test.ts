import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const o = (option: string, upfront: number, yearly: number, escalation = 0, resale = 0) => ({
  option,
  upfront,
  yearly,
  escalation,
  resale,
});

describe('total cost of ownership', () => {
  it('matches the growing annuity formula', () => {
    const [r, g, n, c] = [0.07, 0.03, 20, 1000];
    const out = run(formula, { options: [o('A', 0, c, 3), o('B', 1e6, 0)], years: n, discount: 7 });
    expect(out.total).toBeCloseTo((c / (r - g)) * (1 - ((1 + g) / (1 + r)) ** n), 6);
    expect(out.comparison[0].perYear).toBeCloseTo((out.total * r) / (1 - (1 + r) ** -n), 6);
  });

  it('finds a fractional crossover and both crossings of a curved pair', () => {
    const one = run(formula, { options: [o('A', 1000, 100), o('B', 0, 400)], years: 5 });
    expect(one.takeover).toBeCloseTo(10 / 3);
    const two = run(formula, {
      options: [o('A', 100, 10, 50), o('B', 0, 60)],
      years: 15,
    });
    expect(two.crossovers.map((c: any) => c.cheaper)).toEqual(['A', 'B']);
    expect(two.cheapest).toBe('B');
  });

  it('ignores ties that never cross', () => {
    const out = run(formula, { options: [o('A', 0, 10), o('B', 0, 20)], years: 3 });
    expect(out.crossovers).toEqual([]);
    expect(out.takeover).toBeNull();
    const same = run(formula, { options: [o('A', 5, 10), o('B', 5, 10)], years: 3 });
    expect(same.cheapest).toBe('Tie: A and B');
    expect(same.savings).toBe(0);
    const meet = run(formula, { options: [o('A', 30, 0), o('B', 0, 10)], years: 3 });
    expect(meet.crossovers).toEqual([]);
  });

  it('adds disposal costs', () => {
    const out = run(formula, { options: [o('A', 100, 0, 0, -50), o('B', 200, 0)], years: 2 });
    expect(out.total).toBe(150);
    expect(out.cumulative.labels.at(-1)).toBe('After resale');
  });

  it('charts only the four cheapest', () => {
    const out = run(formula, {
      options: Array.from({ length: 6 }, (_, i) => o(`O${i}`, 600 - i * 100, 0)),
      years: 2,
    });
    expect(out.lines[0].line1).toBe(100);
    expect(out.chartKey).toContain('2 more not charted');
    expect(out.cumulative.columns).toHaveLength(6);
  });

  it('refuses blank names', () => {
    expect(refusal(formula, { options: [o(' ', 1, 1), o('B', 1, 1)], years: 1 })).toContain('name');
  });
});
