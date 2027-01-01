import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('repays exactly the principal', () => {
  const r = run(formula, { principal: 200000, rate: 5, years: 15, extra: 250 });
  const paid = r.schedule.reduce((t: number, y: any) => t + y.principalPaid, 0);
  expect(paid).toBeCloseTo(200000, 4);
  expect(r.schedule.at(-1).balance).toBeCloseTo(0, 4);
  expect(r.saved).toBeGreaterThan(0);
});
