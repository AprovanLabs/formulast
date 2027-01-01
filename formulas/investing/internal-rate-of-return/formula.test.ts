import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import { irrs } from '../_shared/irr';
import formula from './formula';

it('recovers the rate that generated an annuity', () => {
  for (const r of [-0.2, -0.01, 0, 0.004, 0.07, 0.5, 3]) {
    const n = 24;
    const pay = r === 0 ? 1000 / n : (1000 * r) / (1 - (1 + r) ** -n);
    const out = run(formula, { flows: [-1000, ...Array(n).fill(pay)] });
    expect(out.irr).toBeCloseTo(r * 100, 6);
  }
});

it('finds close pairs of rates anywhere on the grid', () => {
  for (let r = -0.5; r < 2; r += 0.0137) {
    for (const gap of [0.002, 0.01, 0.03]) {
      const [x, y] = [1 + r, 1 + r + gap];
      const roots = irrs([-1000, 1000 * (x + y), -1000 * x * y]);
      expect(roots).toHaveLength(2);
      expect(roots[0]).toBeCloseTo(r, 6);
      expect(roots[1]).toBeCloseTo(r + gap, 6);
    }
  }
});

it('finds a single rate where NPV only touches zero', () => {
  const roots = irrs([-100, 220, -121]);
  expect(roots).toHaveLength(1);
  expect(roots[0]).toBeCloseTo(0.1, 5);
});
