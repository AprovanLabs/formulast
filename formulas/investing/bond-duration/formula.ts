import { defineFormula, f } from 'formulast';
import { bondInputs, price, risk, terms, yieldInput } from '../_shared/bonds';
import { ADVICE, money, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Bond duration',
  summary: 'Measures how sensitive a bond’s price is to a change in interest rates.',
  about:
    'Macaulay duration is the weighted average time until a bond’s cash flows arrive. Modified duration turns that into the approximate percentage price change for a one-point move in yield. Convexity corrects the estimate for the curve in the price–yield relationship. Longer maturities and lower coupons raise duration. The measures apply to plain fixed-rate bonds valued on a coupon date and assume the whole yield curve shifts in parallel.',
  tags: [
    'duration',
    'macaulay duration',
    'modified duration',
    'convexity',
    'dv01',
    'interest rate risk',
    'fixed income',
    'bonds',
    'what if interest rates rise',
  ],
  equation:
    'Macaulay = Σ (t ÷ k) × PV(CFₜ) ÷ price\nmodified = Macaulay ÷ (1 + y)\nconvexity = Σ t(t + 1) × PV(CFₜ) ÷ [price × (1 + y)² × k²]\nΔP/P ≈ −modified × Δy + ½ × convexity × Δy²\ny = yield per period, k = periods per year',
  sources: [{ title: 'Frank J. Fabozzi, Bond Markets, Analysis, and Strategies' }],
  caution: ADVICE,
  inputs: {
    ...bondInputs(),
    yield: yieldInput(),
    shift: f.number({
      label: 'Yield change to test',
      unit: 'bp',
      min: -1000,
      max: 1000,
      step: 25,
      default: 100,
      help: 'In basis points: 100 bp is one percentage point.',
    }),
  },
  outputs: {
    modified: num('Modified duration', 3),
    macaulay: num('Macaulay duration', 3, 'years'),
    convexity: num('Convexity', 2),
    price: money('Bond price'),
    dv01: f.money({ label: 'Value of one basis point', decimals: 4 }),
    estimate: pct('Estimated price change'),
    actual: pct('Exact price change'),
    scenarios: f.table({
      label: 'Yield scenarios',
      columns: { move: num('Yield move', 0, 'bp'), approx: pct('Estimate'), exact: pct('Exact') },
    }),
  },
  chart: {
    type: 'line',
    table: 'scenarios',
    x: 'move',
    y: ['exact', 'approx'],
    title: 'Price change by yield move',
  },
  compute: (i) => {
    const t = terms(i);
    const y = i.yield / 100;
    const p = price(t, y / t.k);
    const r = risk(t, y / t.k);
    const est = (d: number) => (-r.modified * d + 0.5 * r.convexity * d * d) * 100;
    const exact = (d: number) => (price(t, (y + d) / t.k) / p - 1) * 100;
    return {
      modified: r.modified,
      macaulay: r.macaulay,
      convexity: r.convexity,
      price: p,
      dv01: (p * r.modified) / 10000,
      estimate: est(i.shift / 10000),
      actual: exact(i.shift / 10000),
      scenarios: [-300, -200, -100, -50, 0, 50, 100, 200, 300].map((move) => ({
        move,
        approx: est(move / 10000),
        exact: exact(move / 10000),
      })),
    };
  },
  examples: [
    {
      title: 'Ten-year Treasury-style bond',
      inputs: { face: 1000, coupon: 4, years: 10, yield: 4.5 },
      outputs: {
        modified: 8.115205718,
        macaulay: 8.297797846,
        convexity: 78.00525062,
        price: 960.0907191,
        dv01: 0.7791333693,
        estimate: -7.725179465,
        actual: -7.738342701,
      },
    },
    {
      title: 'Zero coupon, falling yields',
      inputs: { face: 1000, coupon: 0, years: 5, frequency: 'annually', shift: -200, yield: 5 },
      outputs: {
        modified: 4.761904762,
        macaulay: 5,
        convexity: 27.21088435,
        price: 783.5261665,
        dv01: 0.3731076983,
        estimate: 10.06802721,
        actual: 10.09316872,
      },
    },
    {
      title: 'Long bond, monthly coupons',
      inputs: { face: 10000, coupon: 6, years: 30, frequency: 'monthly', shift: 50, yield: 7 },
      outputs: {
        modified: 12.87373404,
        macaulay: 12.94883082,
        convexity: 265.7436212,
        price: 8747.436934,
        dv01: 11.26121766,
        estimate: -6.104687491,
        actual: -6.117875205,
      },
    },
  ],
});
