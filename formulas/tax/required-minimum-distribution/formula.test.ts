import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('falls steadily from 72 to 120 and then holds', () => {
  let before = Number.POSITIVE_INFINITY;
  for (let age = 72; age <= 125; age++) {
    const { factor, rmd } = run(formula, { balance: 100000, age, startAge: 'a72' });
    if (age <= 120) expect(factor).toBeLessThan(before);
    else expect(factor).toBe(2);
    expect(rmd * factor).toBeCloseTo(100000, 6);
    before = factor;
  }
});

it('matches spot values from 26 CFR 1.401(a)(9)-9(c)', () => {
  const spots = { 72: 27.4, 80: 20.2, 85: 16, 96: 8.4, 100: 6.4, 110: 3.5, 119: 2.3 };
  for (const [age, factor] of Object.entries(spots))
    expect(run(formula, { balance: 1000, age: Number(age), startAge: 'a72' }).factor).toBe(factor);
});
