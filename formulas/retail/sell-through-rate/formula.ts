import { check, defineFormula, f } from 'formulast';
import { count, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Sell-through rate',
  summary:
    'Measures the share of available stock sold in a period and how many weeks the rest will last.',
  about:
    'Sell-through shows how quickly merchandise is moving. It divides units sold by the units that were available, meaning opening stock plus receipts. A low rate early in a season warns of overbuying, and a very high one can mean lost sales from running out. Weeks of supply projects the remaining stock forward at the same average pace, so treat it with care for seasonal goods or when a promotion inflated sales.',
  tags: [
    'sell through',
    'sell-through rate',
    'weeks of supply',
    'wos',
    'weeks of cover',
    'sales velocity',
    'inventory',
    'how to calculate sell through',
  ],
  equation:
    'sell-through = units sold ÷ (opening stock + units received)\nweekly sales = units sold ÷ weeks\nweeks of supply = units left ÷ weekly sales',
  inputs: {
    received: count('Units received'),
    sold: count('Units sold'),
    weeks: f.number({ label: 'Length of the period', unit: 'weeks', min: 0.1, max: 520 }),
    opening: f.integer({
      label: 'Opening stock',
      min: 0,
      max: 1e10,
      default: 0,
      help: 'Units already on hand when the period began.',
    }),
    goal: f.optional(f.percent({ label: 'Target sell-through', min: 0, max: 100, advanced: true })),
  },
  outputs: {
    rate: pct('Sell-through rate'),
    supply: f.optional(f.number({ label: 'Weeks of supply left', unit: 'weeks', decimals: 1 })),
    left: f.integer({ label: 'Units left' }),
    weekly: f.number({ label: 'Units sold per week', decimals: 1 }),
    available: f.integer({ label: 'Units available' }),
    gap: f.optional(f.integer({ label: 'More units needed to reach the target' })),
  },
  compute: ({ received, sold, weeks, opening, goal }) => {
    const available = received + opening;
    check(available > 0, 'Enter some stock received or on hand.', 'received');
    check(sold <= available, 'Units sold can’t exceed the units available.', 'sold');
    const left = available - sold;
    const weekly = sold / weeks;
    return {
      rate: (100 * sold) / available,
      supply: left === 0 ? 0 : weekly > 0 ? left / weekly : null,
      left,
      weekly,
      available,
      gap: goal === null ? null : Math.max(0, Math.ceil((goal / 100) * available - 1e-9) - sold),
    };
  },
  examples: [
    {
      title: 'First month of a new style',
      inputs: { received: 400, sold: 260, weeks: 4 },
      outputs: { rate: 65, left: 140, weekly: 65, supply: 2.153846154 },
    },
    {
      title: 'With opening stock and a target',
      inputs: { received: 500, opening: 300, sold: 240, weeks: 6, goal: 50 },
      outputs: { rate: 30, supply: 14, gap: 160 },
    },
    {
      title: 'Nothing sold yet',
      inputs: { received: 50, sold: 0, weeks: 2 },
      outputs: { rate: 0, supply: null, left: 50 },
    },
  ],
  refusals: [{ inputs: { received: 10, sold: 11, weeks: 1 }, message: 'exceed' }],
});
