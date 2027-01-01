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

it('budgets yen in whole yen', () => {
  const jpy = { currency: 'JPY', income: [{ source: 'Pay', amount: 300000 }] };
  const o = run(formula, {
    ...jpy,
    expenses: [
      { item: 'Insurance', amount: 100000, every: 'yearly' },
      { item: 'Rent', amount: 291667 },
    ],
  });
  expect(o.unassigned).toBe(0);
  expect(o.status).toContain('Balanced');
  expect(o.lines[1].monthly).toBe(8333);

  const p = run(formula, {
    ...jpy,
    month: '2027-01-01',
    expenses: [{ item: 'Food', amount: 10001.4, every: 'weekly' }],
    funds: [{ goal: 'Trip', target: 100000, saved: 0.2, by: '2027-03-01' }],
  });
  expect(p.monthlyExpenses).toBe(43338);
  expect(p.lines[1].yearly).toBe(520052);
  expect(p.fundPlan[0]).toMatchObject({ remaining: 100000, monthly: 33334 });
  expect(p.lines[2].yearly).toBe(100000);
  expect(p.unassigned).toBe(300000 - 43338 - 33334);
  expect(p.status).toContain('¥223,328');
});

it('balances once the shown remainder is assigned', () => {
  for (const currency of ['USD', 'EUR', 'JPY'])
    for (const every of ['weekly', 'biweekly', 'quarterly', 'halfYearly', 'yearly']) {
      const base = {
        currency,
        month: '2027-01-01',
        income: [{ source: 'Pay', amount: 23456.67, every }],
        expenses: [{ item: 'A', amount: 777.77, every: 'yearly' }],
        funds: [{ goal: 'G', target: 999.99, by: '2027-07-01' }],
      };
      const left = run(formula, base).unassigned;
      const unit = currency === 'JPY' ? 1 : 100;
      expect(Math.abs(left * unit - Math.round(left * unit))).toBeLessThan(1e-6);
      const done = run(formula, {
        ...base,
        expenses: [...base.expenses, { item: 'Rest', amount: left }],
      });
      expect(done.unassigned).toBe(0);
      expect(done.status).toContain('Balanced');
    }
});
