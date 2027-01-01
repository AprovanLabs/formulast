import { check, defineFormula, f } from 'formulast';
import { money, num, times } from '../_shared/fields';

export default defineFormula({
  title: 'Customer lifetime value',
  summary: 'Estimates the gross profit one customer brings over the whole relationship.',
  about:
    'Customer lifetime value (LTV or CLV) multiplies the gross profit a customer generates each month by the expected number of months they stay. Churn is assumed constant. An optional annual discount rate values later months less, and an optional horizon cuts the estimate off, which keeps very low churn from producing unrealistic figures. Average lifetime and lifetime revenue respect that cap and are never discounted. Compare the result with acquisition cost; a ratio near 3 is a common rule of thumb for subscription businesses.',
  tags: [
    'ltv',
    'clv',
    'cltv',
    'lifetime value',
    'ltv/cac',
    'unit economics',
    'saas',
    'churn',
    'subscription',
    'what is a customer worth',
  ],
  equation:
    'LTV = monthly revenue × gross margin ÷ monthly churn\nwith monthly discount d: LTV = margin per month × (1 + d) ÷ (churn + d)\nover N months: Σ margin per month × (1 − churn)^(t−1) ÷ (1 + d)^(t−1)',
  inputs: {
    revenue: f.money({ label: 'Monthly revenue per customer', min: 0.01, max: 1e9 }),
    margin: f.percent({ label: 'Gross margin', min: 0, max: 100, default: 80 }),
    churn: f.percent({ label: 'Monthly churn', min: 0, max: 100, step: 0.5 }),
    cac: f.optional(f.money({ label: 'Customer acquisition cost', min: 0.01, max: 1e9 })),
    discount: f.percent({
      label: 'Annual discount rate',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
    horizon: f.optional(
      f.integer({ label: 'Cap lifetime at', unit: 'months', min: 1, max: 600, advanced: true }),
    ),
  },
  outputs: {
    ltv: money('Customer lifetime value'),
    revenueLtv: f.optional(money('Lifetime revenue', 'Undiscounted, within any cap.')),
    lifetime: f.optional(
      num('Average lifetime', 1, 'months', 'Expected months as a customer, within any cap.'),
    ),
    monthlyProfit: money('Gross profit per month'),
    ratio: f.optional(times('LTV to CAC')),
    net: f.optional(money('LTV after acquisition cost')),
  },
  compute: ({ revenue, margin, churn, cac, discount, horizon }) => {
    const c = churn / 100;
    const d = (1 + discount / 100) ** (1 / 12) - 1;
    check(
      c + d > 0 || horizon !== null,
      'With no churn, set a discount rate or cap the lifetime under more options.',
      'churn',
    );
    // Expected months of revenue, with each month's revenue at its start.
    const months = (q: number) =>
      horizon === null ? 1 / (1 - q) : q === 1 ? horizon : (1 - q ** horizon) / (1 - q);
    const monthlyProfit = (revenue * margin) / 100;
    const ltv = monthlyProfit * months((1 - c) / (1 + d));
    const lifetime = c > 0 || horizon !== null ? months(1 - c) : null;
    return {
      ltv,
      revenueLtv: lifetime === null ? null : revenue * lifetime,
      lifetime,
      monthlyProfit,
      ratio: cac === null ? null : ltv / cac,
      net: cac === null ? null : ltv - cac,
    };
  },
  examples: [
    {
      title: 'B2B software',
      inputs: { revenue: 200, margin: 80, churn: 2.5, cac: 1800 },
      outputs: { ltv: 6400, revenueLtv: 8000, lifetime: 40, ratio: 3.555555556, net: 4600 },
    },
    {
      title: 'Discounted and capped',
      inputs: { revenue: 50, margin: 70, churn: 1, discount: 12, horizon: 60, cac: null },
      outputs: {
        ltv: 1250.077407,
        revenueLtv: 2264.216788,
        lifetime: 45.28433576,
        ratio: null,
        net: null,
      },
    },
    {
      title: 'Discounted, uncapped',
      inputs: { revenue: 100, margin: 100, churn: 4, discount: 10, cac: null },
      outputs: { ltv: 2101.078063, revenueLtv: 2500, lifetime: 25, ratio: null, net: null },
    },
    {
      title: 'Fixed term, no churn',
      inputs: { revenue: 30, margin: 50, churn: 0, horizon: 24, cac: null },
      outputs: { ltv: 360, revenueLtv: 720, lifetime: 24 },
    },
    {
      title: 'Very low churn, capped',
      inputs: { revenue: 100, margin: 80, churn: 0.5, discount: 12, horizon: 36, cac: null },
      outputs: { ltv: 2261.552165, revenueLtv: 3302.136654, lifetime: 33.02136654 },
    },
    {
      title: 'No churn, discounted',
      inputs: { revenue: 100, margin: 100, churn: 0, discount: 12, horizon: null, cac: null },
      outputs: { ltv: 10638.74826, revenueLtv: null, lifetime: null },
    },
  ],
  refusals: [{ inputs: { revenue: 50, churn: 0 }, message: 'no churn' }],
});
