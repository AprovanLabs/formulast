import { check, defineFormula, f } from 'formulast';
import { amount, cash, count, pct, positive, up } from '../_shared/fields';

export default defineFormula({
  title: 'Markdown impact',
  summary: 'Shows how many more units a price cut must sell to earn the same gross profit.',
  about:
    'A discount comes straight out of margin, so sales have to rise by much more than the size of the cut to stand still. Halving the margin per unit means doubling the units sold. Use this before running a promotion to judge whether the lift it needs is realistic. Unit cost is held constant. For clearing old stock the comparison matters less, since recovering cash may be the goal.',
  tags: [
    'markdown',
    'discount impact',
    'promotion break even',
    'price cut',
    'sale pricing',
    'discount break even',
    'retail math',
  ],
  equation:
    'sale price = price × (1 − discount)\nunits needed = units × (price − cost) ÷ (sale price − cost)\nlift needed = (price − cost) ÷ (sale price − cost) − 1',
  inputs: {
    price: positive('Regular price'),
    cost: amount('Unit cost'),
    discount: f.percent({ label: 'Discount', min: 0.1, max: 99 }),
    units: count('Units sold at the regular price', 1),
    expected: f.optional(
      f.percent({
        label: 'Expected rise in units sold',
        min: -100,
        max: 10000,
        help: 'Optional. Shows the profit change if this happens.',
      }),
    ),
  },
  outputs: {
    lift: pct('Rise in units needed'),
    unitsNeeded: f.integer({ label: 'Units needed at the sale price' }),
    salePrice: cash('Sale price'),
    unitMargin: cash('Margin per unit on sale'),
    marginBefore: pct('Margin before'),
    marginAfter: pct('Margin after'),
    profitBefore: cash('Gross profit before'),
    change: f.optional(cash('Change in gross profit at the expected rise')),
    ladder: f.table({
      label: 'Other discounts',
      columns: { off: pct('Discount'), price: cash('Price'), lift: f.optional(pct('Rise needed')) },
    }),
  },
  compute: ({ price, cost, discount, units, expected }) => {
    check(price > cost, 'The regular price must be above the unit cost.', 'cost');
    const m0 = price - cost;
    const salePrice = price * (1 - discount / 100);
    const m1 = salePrice - cost;
    check(
      m1 > 1e-9 * price,
      'At this discount each sale earns nothing, so no amount of extra sales can make up for it.',
      'discount',
    );
    const steps = [...new Set([5, 10, 15, 20, 25, 30, 40, 50, discount])].sort((a, b) => a - b);
    return {
      lift: 100 * (m0 / m1 - 1),
      unitsNeeded: up((units * m0) / m1),
      salePrice,
      unitMargin: m1,
      marginBefore: (100 * m0) / price,
      marginAfter: (100 * m1) / salePrice,
      profitBefore: units * m0,
      change: expected === null ? null : units * (1 + expected / 100) * m1 - units * m0,
      ladder: steps.map((off) => {
        const p = price * (1 - off / 100);
        return {
          off,
          price: p,
          lift: p - cost > 1e-9 * price ? 100 * (m0 / (p - cost) - 1) : null,
        };
      }),
    };
  },
  examples: [
    {
      title: '25% off a jacket',
      inputs: { price: 80, cost: 40, discount: 25, units: 200, expected: 50 },
      outputs: {
        salePrice: 60,
        lift: 100,
        unitsNeeded: 400,
        unitMargin: 20,
        marginAfter: 33.33333333,
        change: -2000,
      },
    },
    {
      title: '10% promotion',
      inputs: { price: 25, cost: 10, discount: 10, units: 1000 },
      outputs: {
        salePrice: 22.5,
        lift: 20,
        unitsNeeded: 1200,
        unitMargin: 12.5,
        marginAfter: 55.55555556,
      },
    },
  ],
  refusals: [
    { inputs: { price: 50, cost: 40, discount: 25, units: 10 }, message: 'earns nothing' },
  ],
});
