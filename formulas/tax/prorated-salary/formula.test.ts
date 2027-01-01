import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('pays the full amount for a whole period', () => {
  for (const frequency of ['monthly', 'semimonthly', 'annually'])
    for (const method of ['working', 'calendar']) {
      const r = run(formula, { salary: 90000, frequency, method, start: '2028-01-01' });
      expect(r.pay).toBeCloseTo(r.full, 8);
    }
});

it('counts the working days of 2027 and other weekends', () => {
  const year = { salary: 50000, frequency: 'annually', start: '2027-01-01' };
  expect(run(formula, year).total).toBe(261);
  // 2027 starts on a Friday, so it has 53 Fridays and 52 Saturdays.
  expect(run(formula, { ...year, weekend: 'friSat' }).total).toBe(260);
  expect(run(formula, { ...year, weekend: 'sun' }).total).toBe(313);
});

it('ends the first half of a month on the 15th', () => {
  const r = run(formula, {
    salary: 48000,
    frequency: 'semimonthly',
    method: 'calendar',
    start: '2027-02-10',
  });
  expect(r.to).toBe('2027-02-15');
  expect(r.pay).toBeCloseTo(800, 8);
  expect(
    refusal(formula, {
      salary: 1,
      frequency: 'weekly',
      periodStart: '2027-02-01',
      start: '2027-02-08',
    }),
  ).toContain('inside');
});
