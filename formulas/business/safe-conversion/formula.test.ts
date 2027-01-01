import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('prices every SAFE at the lower of cap and discount', () => {
  const safes = [
    { name: 'A', amount: 400000, cap: 6000000, discount: 20 },
    { name: 'B', amount: 600000, cap: 15000000, discount: 10 },
    { name: 'C', amount: 100000, cap: 0, discount: 25 },
  ];
  const r = run(formula, { shares: 8e6, safes, preMoney: 14e6, investment: 4e6, pool: 10 });
  const cap = 8e6 + r.conversions.reduce((t: number, c: any) => t + c.count, 0);
  safes.forEach((s, i) => {
    const disc = r.price * (1 - s.discount / 100);
    const want = s.cap ? Math.min(disc, s.cap / cap) : disc;
    expect(r.conversions[i].at).toBeCloseTo(want, 10);
  });
  expect(r.safeShare + r.existingShare + r.investorShare + 10).toBeCloseTo(100, 8);
});
