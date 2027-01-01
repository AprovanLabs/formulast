import { check, defineFormula, f } from 'formulast';
import { cash, extra, pct, positive } from '../_shared/fields';

export default defineFormula({
  title: 'Free shipping threshold',
  summary:
    'Finds the order value at which you can pay for shipping and still keep your target margin.',
  about:
    'Free shipping is paid for out of gross margin. This finds the smallest order whose margin covers shipping and other per-order costs and still leaves the contribution margin you want. It assumes every order has the same product margin and shipping cost. Many stores set the threshold somewhat above their current average order so that shoppers add an item to reach it; if the answer here is far above that average, few customers will get there.',
  tags: [
    'free shipping',
    'free shipping threshold',
    'minimum order',
    'shipping cost',
    'average order value',
    'ecommerce',
    'contribution margin',
  ],
  equation:
    'threshold = (shipping + other fixed costs) ÷ (gross margin % − fee % − target margin %)\nbreak-even order = (shipping + other fixed costs) ÷ (gross margin % − fee %)',
  inputs: {
    gross: f.percent({
      label: 'Gross margin on products',
      min: 0.1,
      max: 100,
      help: 'Before shipping and fees.',
    }),
    shipping: positive('Shipping cost per order'),
    target: f.percent({ label: 'Margin to keep after shipping', min: 0, max: 99 }),
    aov: f.optional(
      f.money({
        label: 'Current average order value',
        min: 0.01,
        max: 1e9,
        help: 'Optional. Compares the threshold with today’s orders.',
      }),
    ),
    fixed: extra('Other fixed costs per order', 'Packaging, picking, and flat payment fees.', true),
    feePct: f.percent({
      label: 'Percentage fees per order',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
      help: 'Card processing or commission.',
    }),
  },
  outputs: {
    threshold: cash('Free shipping threshold'),
    breakEven: cash('Break-even order value'),
    profitAt: cash('Profit on an order at the threshold'),
    aboveAov: f.optional(
      pct(
        'Threshold compared with average order',
        'Negative when the threshold is below the average.',
      ),
    ),
    profitAov: f.optional(cash('Profit if an average order shipped free')),
    ladder: f.table({
      label: 'Profit by order value',
      columns: { order: cash('Order value'), profit: cash('Profit'), margin: pct('Margin') },
    }),
  },
  chart: {
    type: 'bar',
    table: 'ladder',
    x: 'order',
    y: ['profit'],
    title: 'Profit after free shipping',
  },
  compute: ({ gross, shipping, target, aov, fixed, feePct }) => {
    const keep = (gross - feePct) / 100;
    check(keep > 0, 'Fees take the whole gross margin.', 'feePct');
    const room = keep - target / 100;
    check(
      room > 1e-9,
      'The margin to keep must be lower than the gross margin after fees.',
      'target',
    );
    const costs = shipping + fixed;
    const threshold = costs / room;
    const profit = (v: number) => v * keep - costs;
    return {
      threshold,
      breakEven: costs / keep,
      profitAt: profit(threshold),
      aboveAov: aov === null ? null : 100 * (threshold / aov - 1),
      profitAov: aov === null ? null : profit(aov),
      ladder: [0.5, 0.75, 1, 1.25, 1.5, 2].map((k) => ({
        order: k * threshold,
        profit: profit(k * threshold),
        margin: (100 * profit(k * threshold)) / (k * threshold),
      })),
    };
  },
  examples: [
    {
      title: 'Online gift shop',
      inputs: { gross: 55, shipping: 8, target: 35, aov: 32 },
      outputs: {
        threshold: 40,
        breakEven: 14.54545455,
        profitAt: 14,
        aboveAov: 25,
        profitAov: 9.6,
      },
    },
    {
      title: 'With packing and card fees',
      inputs: { gross: 40, shipping: 12, target: 10, fixed: 3, feePct: 3, aov: 60 },
      outputs: {
        threshold: 55.55555556,
        breakEven: 40.54054054,
        profitAt: 5.555555556,
        aboveAov: -7.407407407,
        profitAov: 7.2,
      },
    },
  ],
  refusals: [{ inputs: { gross: 30, shipping: 8, target: 30 }, message: 'lower than' }],
});
