import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('recovers the rate that generated an annuity', () => {
  for (const r of [-0.2, -0.01, 0, 0.004, 0.07, 0.5, 3]) {
    const n = 24;
    const pay = r === 0 ? 1000 / n : (1000 * r) / (1 - (1 + r) ** -n);
    const out = run(formula, { flows: [-1000, ...Array(n).fill(pay)] });
    expect(out.irr).toBeCloseTo(r * 100, 6);
  }
});
