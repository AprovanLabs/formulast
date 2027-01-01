import { check, defineFormula, f, steps } from 'formulast';
import { money, num, OPENSTAX, pct } from '../_shared/fields';
import {
  CURVES,
  consumerSurplus,
  curves,
  demandPrice,
  market,
  producerSurplus,
  supplyPrice,
  totalSurplus,
} from '../_shared/market';

export default defineFormula({
  title: 'Tax incidence',
  summary:
    'Splits a per-unit tax between buyers and sellers and measures the revenue and deadweight loss.',
  about:
    'A tax on each unit sold drives a wedge between what buyers pay and what sellers keep. With straight-line curves the side that responds less to price carries more of the tax, and the split is the same whichever side hands the money to the government. Deadweight loss is the value of the trades the tax prevents. Supply prices never fall below zero, so a large enough tax leaves sellers with nothing. Enter a negative tax to model a per-unit subsidy. The model assumes a competitive market and no other distortions.',
  tags: [
    'tax burden',
    'excise tax',
    'deadweight loss',
    'who pays the tax',
    'per unit tax',
    'tax revenue',
    'subsidy',
    'consumer surplus',
    'supply and demand',
  ],
  equation: `${CURVES}\nP buyers = P* + t × d ÷ (b + d), at least t\nP sellers = P buyers − t\nrevenue = t × Qₜ\ndeadweight loss = ½ × t × (Q* − Qₜ) while supply prices stay positive`,
  sources: [OPENSTAX],
  inputs: {
    ...curves,
    tax: f.money({
      label: 'Tax per unit',
      help: 'Use a negative amount for a subsidy.',
      min: -1e9,
      max: 1e9,
    }),
  },
  outputs: {
    buyerShare: pct('Share borne by buyers', 1),
    sellerShare: pct('Share borne by sellers', 1),
    buyerPrice: money('Price buyers pay'),
    sellerPrice: money('Price sellers keep'),
    buyerBurden: money('Tax per unit borne by buyers'),
    sellerBurden: money('Tax per unit borne by sellers'),
    quantity: num('Quantity with tax'),
    oldPrice: money('Price without tax'),
    oldQuantity: num('Quantity without tax'),
    revenue: money('Tax revenue', 'Negative for the cost of a subsidy.'),
    loss: money('Deadweight loss'),
    consumer: money('Consumer surplus with tax'),
    producer: money('Producer surplus with tax'),
    schedule: f.table({
      label: 'Schedule',
      columns: {
        q: num('Quantity'),
        demand: f.optional(money('Demand')),
        supply: f.optional(money('Supply')),
        taxed: f.optional(money('Supply plus tax')),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'q',
    y: ['demand', 'supply', 'taxed'],
    title: 'Market with the tax',
  },
  compute: (i) => {
    const m = market(i);
    const t = i.tax;
    check(t !== 0, 'Enter a tax other than zero.', 'tax');
    // Supply cost is floored at zero, as in producer surplus.
    const line = (m.a - m.c + m.d * t) / (m.b + m.d);
    const floored = line < t;
    const buyerPrice = floored ? t : line;
    const sellerPrice = buyerPrice - t;
    const q = m.a - m.b * buyerPrice;
    check(q > 1e-9, 'This tax is large enough to stop all trade. Try a smaller tax.', 'tax');
    check(
      buyerPrice >= 0,
      'This subsidy would push the price buyers pay below zero. Try a smaller subsidy.',
      'tax',
    );
    const share = floored ? (buyerPrice - m.price) / t : m.d / (m.b + m.d);
    const end = Math.min(m.a, 1.6 * Math.max(q, m.quantity));
    const qs = [...new Set([...steps(0, end, 11), q, m.quantity, ...(m.c > 0 ? [m.c] : [])])].sort(
      (x, y) => x - y,
    );
    const pos = (v: number) => (v < 0 ? null : v);
    const cost = (x: number) => (m.c > 0 ? Math.max(0, supplyPrice(m, x)) : supplyPrice(m, x));
    return {
      buyerShare: share * 100,
      sellerShare: (1 - share) * 100,
      buyerPrice,
      sellerPrice,
      buyerBurden: t * share,
      sellerBurden: t * (1 - share),
      quantity: q,
      oldPrice: m.price,
      oldQuantity: m.quantity,
      revenue: t * q,
      loss: totalSurplus(m, m.quantity) - totalSurplus(m, q),
      consumer: consumerSurplus(m, q, buyerPrice),
      producer: producerSurplus(m, q, sellerPrice),
      schedule: qs.map((x) => ({
        q: x,
        demand: pos(demandPrice(m, x)),
        supply: pos(cost(x)),
        taxed: pos(cost(x) + t),
      })),
    };
  },
  examples: [
    {
      title: 'A $5 tax with steeper demand',
      inputs: {
        demandIntercept: 100,
        demandSlope: 2,
        supplyIntercept: -20,
        supplySlope: 3,
        tax: 5,
      },
      outputs: {
        buyerShare: 60,
        sellerShare: 40,
        oldPrice: 24,
        oldQuantity: 52,
        buyerPrice: 27,
        sellerPrice: 22,
        quantity: 46,
        revenue: 230,
        loss: 15,
        consumer: 529,
        producer: 352.6667,
      },
      tolerance: 0.001,
    },
    {
      title: 'Equal slopes split the tax evenly',
      inputs: { demandIntercept: 100, demandSlope: 1, supplyIntercept: 0, supplySlope: 1, tax: 10 },
      outputs: {
        buyerPrice: 55,
        sellerPrice: 45,
        quantity: 45,
        revenue: 450,
        loss: 25,
        consumer: 1012.5,
        producer: 1012.5,
      },
    },
    {
      title: 'A $10 subsidy',
      inputs: {
        demandIntercept: 100,
        demandSlope: 1,
        supplyIntercept: 0,
        supplySlope: 1,
        tax: -10,
      },
      outputs: { buyerPrice: 45, sellerPrice: 55, quantity: 55, revenue: -550, loss: 25 },
    },
    {
      title: 'Tax that leaves sellers nothing',
      inputs: {
        demandIntercept: 100,
        demandSlope: 2,
        supplyIntercept: 20,
        supplySlope: 2,
        tax: 45,
      },
      outputs: {
        buyerPrice: 45,
        sellerPrice: 0,
        quantity: 10,
        producer: 0,
        revenue: 450,
        loss: 1225,
        buyerShare: 55.5556,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    {
      inputs: {
        demandIntercept: 100,
        demandSlope: 1,
        supplyIntercept: 0,
        supplySlope: 1,
        tax: 100,
      },
      message: 'stop all trade',
    },
  ],
});
