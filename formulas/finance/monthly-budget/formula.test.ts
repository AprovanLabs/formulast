import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const income = [{ source: 'Pay', amount: 1200 }];

it('converts every frequency', () => {
  const want: Record<string, number> = {
    weekly: 520,
    biweekly: 260,
    semimonthly: 240,
    monthly: 120,
    quarterly: 40,
    halfYearly: 20,
    yearly: 10,
  };
  for (const every in want)
    expect(run(formula, { income: [{ source: 'P', amount: 120, every }] }).monthlyIncome).toBe(
      want[every],
    );
  expect(
    run(formula, { income: [{ source: 'P', amount: 100, every: 'weekly' }], payBasis: 'lean' })
      .monthlyIncome,
  ).toBe(400);
});

it('reports overspending and zero income', () => {
  const o = run(formula, { income, expenses: [{ item: 'Rent', amount: 1500 }] });
  expect(o.unassigned).toBe(-300);
  expect(o.status).toContain('$300.00');
  const z = run(formula, {
    income: [{ source: 'None', amount: 0 }],
    expenses: [{ item: 'Rent', amount: 10 }],
  });
  expect(z.assignedShare).toBeNull();
});

it('handles funds due this month, across years, and already full', () => {
  const o = run(formula, {
    income,
    month: '2027-11-20',
    funds: [
      { goal: 'Now', target: 100, by: '2027-11-01' },
      { goal: 'Later', target: 400, saved: 100, by: '2028-01-05' },
      { goal: '__proto__', target: 50, saved: 80, by: '2029-01-01' },
    ],
  });
  expect(o.fundPlan.map((x: any) => [x.months, x.monthly])).toEqual([
    [1, 100],
    [3, 100],
    [15, 0],
  ]);
});

it('refuses past funds and duplicates', () => {
  expect(
    refusal(formula, {
      income,
      month: '2027-05-01',
      funds: [{ goal: 'Old', target: 5, by: '2027-04-30' }],
    }),
  ).toContain('before the budget month');
  expect(
    refusal(formula, {
      income,
      expenses: [
        { item: 'A', amount: 1 },
        { item: 'a ', amount: 2 },
      ],
    }),
  ).toContain('twice');
});
