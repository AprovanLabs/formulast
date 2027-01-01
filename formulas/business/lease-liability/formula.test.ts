import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('rolls the liability down to zero', () => {
  for (const frequency of ['monthly', 'quarterly', 'annual'])
    for (const timing of ['start', 'end'])
      for (const detail of ['period', 'year'])
        for (const final of [0, 7000]) {
          const r = run(formula, {
            payment: 1000,
            frequency,
            periods: 30,
            rate: 9,
            timing,
            detail,
            final,
            escalation: 4,
          });
          let open = r.liability;
          let interest = 0;
          let paid = 0;
          for (const row of r.schedule) {
            expect(row.opening).toBeCloseTo(open, 6);
            expect(row.opening + row.charge - row.paid).toBeCloseTo(row.closing, 6);
            open = row.closing;
            interest += row.charge;
            paid += row.paid;
          }
          expect(open).toBe(0);
          expect(interest).toBeCloseTo(r.interest, 5);
          expect(paid).toBeCloseTo(r.unpaid, 5);
        }
});

it('matches the closed-form annuity', () => {
  const annuity = (1000 * (1 - 1.005 ** -60)) / 0.005;
  expect(run(formula, { payment: 1000, periods: 60, rate: 6 }).liability).toBeCloseTo(annuity, 6);
  const ahead = run(formula, { payment: 1000, periods: 60, rate: 6, timing: 'start' });
  expect(ahead.asset).toBeCloseTo(annuity * 1.005, 6);
});

it('refuses terms beyond 50 years', () =>
  expect(
    refusal(formula, { payment: 10, frequency: 'quarterly', periods: 201, rate: 5 }),
  ).toContain('50 years'));
