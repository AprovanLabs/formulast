import { defineFormula, f } from 'formulast';
import { bondInputs, price, terms, yieldInput } from '../_shared/bonds';
import { ADVICE, axis, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Bond price',
  summary: 'Prices a fixed-coupon bond from the yield the market demands.',
  about:
    'A bond is worth the present value of its remaining coupons and the face value repaid at maturity. When the market yield is above the coupon rate the bond trades below face value, and when it is below the coupon rate the bond trades above it. The price assumes a valuation on a coupon date, so no interest has accrued, and that the issuer pays in full with no early call.',
  tags: [
    'bond valuation',
    'fixed income',
    'coupon',
    'treasury',
    'yield',
    'current yield',
    'premium',
    'discount bond',
    'what is a bond worth',
  ],
  equation:
    'price = C × (1 − (1 + y)^−n) ÷ y + F ÷ (1 + y)^n\nC = coupon per period, y = yield ÷ periods per year, n = periods left\ncurrent yield = annual coupon ÷ price',
  caution: ADVICE,
  inputs: { ...bondInputs(), yield: yieldInput() },
  outputs: {
    price: money('Bond price'),
    ofPar: pct('Price as a share of face value'),
    premium: money('Premium (or discount) to face'),
    payment: money('Each coupon payment'),
    currentYield: pct('Current yield'),
    status: f.text({ label: 'Trades at' }),
    curve: f.table({
      label: 'Price by yield',
      columns: { marketYield: pct('Yield'), value: money('Price') },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'marketYield',
    y: ['value'],
    title: 'How the price moves with yield',
    scale: 'fit',
  },
  compute: (i) => {
    const t = terms(i);
    const p = price(t, i.yield / 100 / t.k);
    const gap = p - i.face;
    return {
      price: p,
      ofPar: (p / i.face) * 100,
      premium: gap,
      payment: t.c,
      currentYield: ((t.c * t.k) / p) * 100,
      status: Math.abs(gap) < i.face * 1e-9 ? 'Par' : gap > 0 ? 'A premium' : 'A discount',
      curve: axis(Math.max(-5, i.yield - 4), i.yield + 4, -10).map((y) => ({
        marketYield: y,
        value: price(t, y / 100 / t.k),
      })),
    };
  },
  examples: [
    {
      title: 'Ten-year bond at a discount',
      inputs: { face: 1000, coupon: 5, years: 10, yield: 6 },
      outputs: {
        price: 925.6126257,
        ofPar: 92.56126257,
        premium: -74.3873743,
        payment: 25,
        currentYield: 5.401827785,
      },
    },
    {
      title: 'Premium bond, annual coupons',
      inputs: { face: 1000, coupon: 8, years: 5, frequency: 'annually', yield: 6 },
      outputs: {
        price: 1084.247276,
        ofPar: 108.4247276,
        premium: 84.24727571,
        payment: 80,
        currentYield: 7.378390686,
      },
    },
    {
      title: 'At par',
      inputs: { face: 5000, coupon: 4, years: 7.5, yield: 4 },
      outputs: { price: 5000, status: 'Par' },
    },
    {
      title: 'Zero coupon',
      inputs: { face: 1000, coupon: 0, years: 20, frequency: 'annually', yield: 5 },
      outputs: { price: 376.8894829, currentYield: 0 },
    },
  ],
  refusals: [{ inputs: { coupon: 5, years: 7.3, yield: 5 }, message: 'whole number' }],
});
