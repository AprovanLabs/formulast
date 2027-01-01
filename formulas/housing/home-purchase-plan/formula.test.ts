import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { income: 130000, debts: 450, cash: 90000, reserve: 15000, rate: 6.5 };
const close = (a: number, b: number, tol = 1e-6) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

it('finds a ceiling that fits exactly and fails just above', () => {
  const cases: Record<string, number>[] = [
    {},
    { minDown: 10 },
    { credits: 20000 },
    { credits: 9000, transfer: 2 },
    { cash: 400000, debts: 2500 },
    { rate: 0, hoa: 300 },
  ];
  for (const extra of cases) {
    const i = { ...base, ...extra };
    const top = run(formula, i);
    const at = run(formula, { ...i, goal: 'test', price: top.homePrice });
    expect(at.verdict).toMatch(/^Fits/);
    close(at.ceiling, top.homePrice);
    const over = run(formula, { ...i, goal: 'test', price: top.homePrice * 1.01 });
    expect(over.verdict).toMatch(/^Does not fit/);
  }
});

it('raises the ceiling with more savings or income', () => {
  const top = run(formula, base).homePrice;
  expect(run(formula, { ...base, cash: 100000 }).homePrice).toBeGreaterThan(top);
  expect(run(formula, { ...base, income: 140000 }).homePrice).toBeGreaterThan(top);
});

it('caps credits at the closing costs', () => {
  const r = run(formula, { ...base, goal: 'test', price: 300000, share: 10, credits: 1e6 });
  close(r.cashNeeded, 30000);
});

it('reports a cash shortfall and a down payment below the minimum', () => {
  const r = run(formula, { ...base, goal: 'test', price: 300000, share: 40 });
  expect(r.verdict).toContain('short on cash');
  expect(r.cashLeft).toBeLessThan(0);
  const s = run(formula, { ...base, goal: 'test', price: 300000, share: 5, minDown: 10 });
  expect(s.verdict).toContain('minimum down payment');
});

it('buys outright when the whole price is required down', () => {
  const r = run(formula, { ...base, minDown: 100 });
  expect(r.loan).toBe(0);
  expect(r.verdict).toContain('outright');
  close(r.cashNeeded, 75000);
});

it('stops where closing costs alone use up the savings', () => {
  const r = run(formula, { income: 1e6, cash: 8000, rate: 6, minDown: 0 });
  close(r.down, 0);
  close(r.cashNeeded, 8000);
});

it('handles a home with no monthly cost', () => {
  const r = run(formula, {
    ...base,
    goal: 'test',
    price: 50000,
    share: 100,
    taxRate: 0,
    insurance: 0,
  });
  expect(r.monthly).toBe(0);
  expect(r.parts).toEqual([]);
});

it('still tests a listing when nothing is affordable', () => {
  const r = run(formula, { ...base, cash: 0, reserve: 0, goal: 'test', price: 200000 });
  expect(r.ceiling).toBe(0);
  expect(r.verdict).toContain('short on cash');
});

it('refuses impossible budgets', () => {
  expect(refusal(formula, { ...base, debts: 10000 })).toContain('whole budget');
  expect(refusal(formula, { ...base, reserve: 100000 })).toContain('reserve');
  expect(refusal(formula, { ...base, cash: 15000 })).toContain('closing costs');
  expect(
    refusal(formula, {
      income: 1e9,
      cash: 0,
      rate: 0,
      years: 40,
      taxRate: 0,
      insurance: 0,
      titleFees: 0,
      origination: 0,
      minDown: 0,
      frontEnd: 80,
      backEnd: 80,
    }),
  ).toContain('too large');
});

it('holds the limits when credits or escrow make costs jump', () => {
  for (const i of [
    {
      income: 256995.90761074607,
      debts: 2444.2779748921816,
      cash: 0,
      rate: 4.155798288134765,
      years: 23,
      minDown: 0,
      credits: 29563.98133168182,
      transfer: 3.639040262735933,
      origination: 1.0797566422632694,
      taxRate: 2.6024148890759866,
      insurance: 2978.401166842506,
      hoa: 298.8411121996311,
      titleFees: 1470.8728704000232,
    },
    {
      income: 25537.81166930581,
      debts: 94.49083022805448,
      cash: 11351.190419565508,
      rate: 6.804263634050388,
      years: 37,
      minDown: 0,
      credits: 0,
      transfer: 4.0491509316717975,
      origination: 3.263766886323582,
      taxRate: 1.5975438303302711,
      insurance: 4865.260601446619,
      hoa: 43.492851333456514,
      titleFees: 5812.228336842837,
    },
    {
      income: 51987.04730346195,
      debts: 276.3216299497017,
      cash: 170420.397990579,
      rate: 11.141357888999096,
      years: 19,
      minDown: 99.19590940661539,
      credits: 2824.5364282394466,
      transfer: 1.9972915700624192,
      origination: 2.7835344312635875,
      taxRate: 2.1473896853380787,
      insurance: 1964.0691284854286,
      hoa: 10.984245460007454,
      titleFees: 1346.5613561433559,
    },
  ]) {
    const r = run(formula, i);
    expect(r.cashLeft).toBeGreaterThanOrEqual(-1e-6);
    expect(r.downShare).toBeGreaterThanOrEqual(i.minDown - 1e-6);
  }
});

it('tests the outright ceiling as an outright purchase', () => {
  const i = {
    income: 60861.887876345725,
    debts: 808.7009284639807,
    cash: 414564.24445592065,
    rate: 7.583661081075511,
    years: 24,
    minDown: 0,
    credits: 0,
    transfer: 4.261144958092433,
    origination: 1.6506485276160057,
    taxRate: 1.3873609264322373,
    insurance: 2291.8175776916637,
    hoa: 357.802826379334,
    titleFees: 1105.235489599982,
    escrow: 5,
    pmiRate: 1.3761306122765553,
  };
  const { homePrice } = run(formula, i);
  const r = run(formula, { ...i, goal: 'test', price: homePrice });
  expect(r.loan).toBe(0);
  expect(r.verdict).toMatch(/^Fits/);
});

it('requires 3% down by default and warns below that', () => {
  const i = { income: 150000, cash: 15000, rate: 6.5 };
  const r = run(formula, i);
  close(r.homePrice, 216468.9781);
  close(r.downShare, 3);
  expect(r.verdict).not.toContain('VA or USDA');
  const zero = run(formula, { ...i, minDown: 0 });
  close(zero.homePrice, 440317.5952);
  expect(zero.verdict).toContain('Few lenders accept less than 3% down');
  expect(run(formula, { ...base, minDown: 2 }).verdict).toContain('below 3%');
  const listing = run(formula, { ...base, minDown: 0, goal: 'test', price: 300000, share: 1 });
  expect(listing.verdict).toContain('Few lenders accept less than 3% down');
});
