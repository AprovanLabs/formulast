import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const holdings = [
  { name: 'A', value: 5000, target: 25 },
  { name: 'B', value: 1200, target: 35 },
  { name: 'C', value: 0, target: 15 },
  { name: 'D', value: 3000, target: 25 },
  { name: 'E', value: 800, target: 0 },
];

it('invests exactly the new cash without selling', () => {
  for (const cash of [10, 900, 4000, 20000]) {
    const r = run(formula, { holdings, cash, mode: 'buyOnly' });
    expect(r.bought).toBeCloseTo(cash, 6);
    expect(r.sold).toBe(0);
    expect(r.driftAfter).toBeLessThanOrEqual(r.driftBefore);
  }
});
