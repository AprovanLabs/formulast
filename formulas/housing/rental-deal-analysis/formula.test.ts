import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { price: 300000, rent: 2700, closing: 9000, tax: 3300, insurance: 1600 };
const close = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

it('matches a one-year return worked by hand', () => {
  const r = run(formula, {
    price: 100000,
    rent: 1000,
    downShare: 100,
    vacancy: 0,
    management: 0,
    reserves: 0,
    hold: 1,
    appreciation: 5,
    selling: 0,
  });
  close(r.irr, 17);
  close(r.proceeds, 105000);
  expect(r.projection).toHaveLength(1);
});

it('ends mortgage payments once the loan is repaid', () => {
  const r = run(formula, { ...base, years: 5, hold: 8 });
  expect(r.projection[4].debt).toBeGreaterThan(0);
  expect(r.projection[4].balance).toBe(0);
  expect(r.projection[5].debt).toBe(0);
  close(r.projection[5].flow, r.projection[5].noi);
});

it('prices the sale from the following year at the exit cap rate', () => {
  const r = run(formula, { ...base, method: 'cap', exitCap: 6, hold: 5 });
  const next = run(formula, { ...base, hold: 6 }).projection[5].noi;
  close(r.sale[0].amount, next / 0.06);
  close(r.sale[0].amount + r.sale[1].amount + r.sale[2].amount, r.proceeds);
});

it('gives zero net present value when the hurdle equals the IRR', () => {
  const { irr } = run(formula, base);
  const r = run(formula, { ...base, hurdle: irr });
  expect(Math.abs(r.value)).toBeLessThan(1e-6 * base.price);
});

it('reports a total loss without an IRR', () => {
  const r = run(formula, { price: 300000, rent: 500, tax: 20000, hold: 3, appreciation: -10 });
  expect(r.irr).toBeNull();
  expect(r.note).toBeTruthy();
  expect(r.multiple).toBe(0);
  expect(r.proceeds).toBeLessThan(0);
});

it('handles flat income and costs', () => {
  const r = run(formula, { ...base, rentGrowth: 0, costGrowth: 0, appreciation: 0 });
  close(r.projection[9].flow, r.projection[0].flow);
  close(r.projection[9].worth, base.price);
});

it('handles an interest-free loan and the longest hold', () => {
  const r = run(formula, { ...base, rate: 0, years: 30, hold: 30 });
  close(r.projection[0].debt, 225000 / 30);
  expect(r.projection[29].balance).toBe(0);
});

it('refuses an exit cap rate without income', () => {
  expect(refusal(formula, { ...base, rent: 100, method: 'cap' })).toContain('net operating income');
});
