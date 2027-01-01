import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { cost, lognormal } from './simulate';

const avg = (inputs: Record<string, any>, pick: (o: any) => number, n = 8) => {
  let t = 0;
  for (let s = 1; s <= n; s++) t += pick(run(formula, { ...inputs, seed: s * 101 }));
  return t / n;
};

describe('matches an independent 400,000-path simulation', () => {
  const cases: [Record<string, any>, number, number, number][] = [
    [
      {
        savings: 1e6,
        spending: 55000,
        fee: 0.5,
        income: [{ source: 'Pension', perYear: 20000, from: 6 }],
      },
      84.17,
      743636,
      2902501,
    ],
    [{ savings: 8e5, spending: 40000, volatility: 15, timing: 'end' }, 60.47, 245252, 2774061],
    [
      {
        savings: 5e5,
        spending: 30000,
        years: 20,
        delay: 5,
        meanReturn: 4,
        fee: 1,
        timing: 'monthly',
      },
      63.31,
      104381,
      781121,
    ],
  ];
  for (const [inputs, chance, mid, high] of cases)
    it(`${chance}%`, () => {
      const outs = Array.from({ length: 8 }, (_, s) => run(formula, { ...inputs, seed: 7 + s }));
      const m = (k: string) => outs.reduce((t, o) => t + o[k], 0) / outs.length;
      expect(Math.abs(m('success') - chance)).toBeLessThan(2);
      expect(Math.abs(m('medianEnd') - mid)).toBeLessThan(Math.max(40000, mid * 0.08));
      expect(Math.abs(m('highEnd') / high - 1)).toBeLessThan(0.08);
    });
});

it('matches the closed-form lognormal quantiles with no withdrawals', () => {
  const { mu, sigma } = lognormal(0.06, 0.15);
  const inputs = { savings: 1000, spending: 0, years: 20, meanReturn: 6, volatility: 15 };
  const exact = (z: number) => 1000 * Math.exp(20 * mu + z * sigma * Math.sqrt(20));
  expect(Math.abs(avg(inputs, (o) => o.medianEnd) / exact(0) - 1)).toBeLessThan(0.04);
  expect(Math.abs(avg(inputs, (o) => o.lowEnd) / exact(-1.2815516) - 1)).toBeLessThan(0.05);
  expect(Math.abs(avg(inputs, (o) => o.highEnd) / exact(1.2815516) - 1)).toBeLessThan(0.05);
});

it('keeps the stated arithmetic mean and deviation', () => {
  const { mu, sigma } = lognormal(0.05, 0.2);
  const mean = Math.exp(mu + sigma ** 2 / 2);
  expect(mean).toBeCloseTo(1.05, 12);
  expect(mean * Math.sqrt(Math.expm1(sigma ** 2))).toBeCloseTo(0.2, 12);
});

it('matches exact deterministic results', () => {
  const o = run(formula, {
    savings: 400000,
    spending: 24000,
    years: 13,
    delay: 2,
    volatility: 0,
    fee: 1,
    timing: 'monthly',
  });
  expect(o.medianEnd).toBeCloseTo(308948.6949, 2);
  expect(o.path).toHaveLength(16);
  let b = 0;
  const k = 1.1 ** (1 / 12);
  for (let i = 0; i < 12; i++) b = (b + 1 / 12) * k;
  expect(cost(1.1, 'monthly')).toBeCloseTo(b, 12);
  // Exactly enough money succeeds.
  expect(
    run(formula, { savings: 1000, spending: 100, years: 10, meanReturn: 0, volatility: 0 }).success,
  ).toBe(100);
});

it('finds the spend that lasts in 90% of paths', () => {
  const base = { savings: 1e6, income: [{ source: 'constructor', perYear: 15000, from: 8 }] };
  const s = run(formula, { ...base, spending: 50000 }).sustainable;
  expect(run(formula, { ...base, spending: s * 0.9999 }).success).toBeGreaterThanOrEqual(90);
  expect(run(formula, { ...base, spending: s * 1.0001 }).success).toBeLessThan(90);
});

it('saves surplus income and is repeatable', () => {
  const o = run(formula, {
    savings: 1000,
    spending: 100,
    years: 2,
    meanReturn: 0,
    volatility: 0,
    income: [{ source: 'Rent', perYear: 300, from: 2, until: 40 }],
  });
  expect(o.medianEnd).toBe(1100);
  const a = { savings: 1e5, spending: 6000, seed: 5 };
  expect(run(formula, a)).toEqual(run(formula, a));
});

it('refuses bad income rows', () => {
  const a = { savings: 1e5, spending: 6000 };
  const r = { source: 'Pension', perYear: 100 };
  expect(refusal(formula, { ...a, income: [r, r] })).toContain('twice');
  expect(refusal(formula, { ...a, income: [{ ...r, from: 4, until: 3 }] })).toContain('ends');
});

it('measures the withdrawal rate against savings when withdrawals begin', () => {
  const base = { savings: 500000, spending: 60000 };
  expect(run(formula, base).withdrawalRate).toBeCloseTo(12, 10);
  const o = run(formula, { ...base, delay: 15 });
  expect(o.withdrawalRate).toBeCloseTo((60000 / o.path[15].p50) * 100, 10);
  // Closed-form median balance after 15 years.
  const exact = (60000 / (500000 * Math.exp(15 * lognormal(0.05, 0.12).mu))) * 100;
  expect(Math.abs(avg({ ...base, delay: 15 }, (x) => x.withdrawalRate) / exact - 1)).toBeLessThan(
    0.03,
  );
  for (const timing of ['start', 'monthly', 'end']) {
    const r = run(formula, {
      ...base,
      delay: 2,
      meanReturn: 10,
      volatility: 0,
      fee: 1,
      timing,
      income: [
        { source: 'Rent', perYear: 6000 },
        { source: 'Later', perYear: 9000, from: 2 },
      ],
    });
    expect(r.withdrawalRate).toBeCloseTo((54000 / (500000 * (1.1 * 0.99) ** 2)) * 100, 8);
  }
  const covered = run(formula, {
    ...base,
    delay: 5,
    income: [{ source: 'Pension', perYear: 70000 }],
  });
  expect(covered.withdrawalRate).toBe(0);
  const worst = run(formula, {
    savings: 1,
    spending: 1e9,
    delay: 20,
    meanReturn: -5,
    volatility: 40,
    fee: 5,
  });
  expect(Number.isFinite(worst.withdrawalRate)).toBe(true);
});
