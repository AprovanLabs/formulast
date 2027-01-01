import { check, defineFormula, f, solve } from 'formulast';
import { bondInputs, price, terms } from '../_shared/bonds';
import { ADVICE, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Bond yield to maturity',
  summary: 'Finds the annual return a bond earns if bought at a given price and held to maturity.',
  about:
    'Yield to maturity is the single discount rate that equates a bond’s remaining payments with its price. It is quoted the usual way, as the rate per coupon period times the number of periods a year; the effective annual yield compounds it. The figure assumes every payment arrives on time, the bond is held to the end, and coupons can be reinvested at the same yield. Valuation is on a coupon date.',
  tags: [
    'ytm',
    'yield to maturity',
    'bond yield',
    'fixed income',
    'current yield',
    'coupon',
    'treasury',
    'bonds',
    'what yield does this bond pay',
  ],
  equation:
    'price = Σ C ÷ (1 + y)^t + F ÷ (1 + y)^n\nYTM = y × periods per year\neffective annual yield = (1 + y)^periods per year − 1',
  caution: ADVICE,
  inputs: {
    price: f.money({ label: 'Bond price', min: 0.01, max: 1e11 }),
    ...bondInputs(),
  },
  outputs: {
    ytm: pct('Yield to maturity', 3),
    effective: pct('Effective annual yield', 3),
    currentYield: pct('Current yield', 3),
    income: money('Total coupons remaining'),
    gain: money('Total gain to maturity'),
  },
  compute: (i) => {
    const t = terms(i);
    const y = solve((r) => price(t, r) - i.price, -0.5 / t.k, 10 / t.k);
    check(
      y !== null,
      'That price implies a yield outside −50% to 1,000%. Check the price and face value.',
      'price',
    );
    const income = t.c * t.n;
    return {
      ytm: y * t.k * 100,
      effective: ((1 + y) ** t.k - 1) * 100,
      currentYield: ((t.c * t.k) / i.price) * 100,
      income,
      gain: income + i.face - i.price,
    };
  },
  examples: [
    {
      title: 'Discount bond',
      inputs: { price: 950, face: 1000, coupon: 5, years: 10 },
      outputs: {
        ytm: 5.661689077,
        effective: 5.741825885,
        currentYield: 5.263157895,
        income: 500,
        gain: 550,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Premium bond, quarterly',
      inputs: { price: 1080, face: 1000, coupon: 7, years: 6, frequency: 'quarterly' },
      outputs: {
        ytm: 5.428798,
        effective: 5.540320801,
        currentYield: 6.481481481,
        income: 420,
        gain: 340,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Negative yield',
      inputs: { price: 1010, face: 1000, coupon: 0, years: 2, frequency: 'annually' },
      outputs: {
        ytm: -0.496280979,
        effective: -0.496280979,
        currentYield: 0,
        income: 0,
        gain: -10,
      },
      tolerance: 1e-5,
    },
  ],
  refusals: [{ inputs: { price: 100000, coupon: 0, years: 5 }, message: 'outside' }],
});
