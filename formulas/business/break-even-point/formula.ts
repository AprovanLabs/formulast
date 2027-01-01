import { check, defineFormula, f, steps } from 'formulast';
import { amount, extra, money, pct, up } from '../_shared/fields';

export default defineFormula({
  title: 'Break-even point',
  summary: 'Finds how many units a business must sell to cover its costs or reach a profit target.',
  about:
    'Each sale contributes its price less its variable cost toward fixed costs such as rent and salaries. The break-even point is the volume at which those contributions exactly cover fixed costs. Use fixed costs for the same period you are planning, such as a month. The model assumes one product, or a steady mix, with constant prices and unit costs. Units are rounded up to whole units.',
  tags: [
    'breakeven',
    'break even',
    'contribution margin',
    'fixed costs',
    'pricing',
    'unit economics',
    'margin of safety',
    'cvp',
    'how many units to break even',
  ],
  equation:
    'contribution = price − variable cost\nbreak-even units = fixed costs ÷ contribution\nunits for target = (fixed costs + target profit) ÷ contribution\nmargin of safety = (expected units − break-even units) ÷ expected units',
  inputs: {
    fixed: amount('Fixed costs per period'),
    price: f.money({ label: 'Price per unit', min: 0.01, max: 1e9 }),
    variable: f.money({ label: 'Variable cost per unit', min: 0, max: 1e9 }),
    target: extra('Target profit per period'),
    expected: f.optional(f.integer({ label: 'Expected units sold', min: 1, max: 1e10 })),
  },
  outputs: {
    units: f.integer({ label: 'Units to break even' }),
    revenue: money('Break-even revenue'),
    contribution: money('Contribution per unit'),
    ratio: pct('Contribution margin ratio'),
    targetUnits: f.integer({ label: 'Units for target profit' }),
    profit: f.optional(money('Profit at expected volume')),
    safety: f.optional(pct('Margin of safety')),
    curve: f.table({
      label: 'Revenue and cost by volume',
      columns: {
        volume: f.integer({ label: 'Units' }),
        sales: money('Revenue'),
        costs: money('Total costs'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'volume',
    y: ['sales', 'costs'],
    title: 'Revenue against total costs',
  },
  compute: ({ fixed, price, variable, target, expected }) => {
    const c = price - variable;
    check(c > 0, 'The price must be above the variable cost, or no volume breaks even.', 'price');
    const exact = fixed / c;
    check(
      (fixed + target) / c < 1e13,
      'The margin per unit is too thin to reach break-even at a realistic volume.',
      'variable',
    );
    const top = Math.max(10, Math.ceil(Math.max((fixed + target) / c, expected ?? 0) * 1.6));
    const xs = [...new Set(steps(0, top, 21).map(Math.round))];
    return {
      units: up(exact),
      revenue: exact * price,
      contribution: c,
      ratio: (c / price) * 100,
      targetUnits: up((fixed + target) / c),
      profit: expected === null ? null : expected * c - fixed,
      safety: expected === null ? null : ((expected - exact) / expected) * 100,
      curve: xs.map((volume) => ({
        volume,
        sales: volume * price,
        costs: fixed + volume * variable,
      })),
    };
  },
  examples: [
    {
      title: 'Coffee cart, monthly',
      inputs: { fixed: 6000, price: 5, variable: 1.5, target: 3000, expected: 2500 },
      outputs: {
        units: 1715,
        revenue: 8571.428571,
        contribution: 3.5,
        ratio: 70,
        targetUnits: 2572,
        profit: 2750,
        safety: 31.42857143,
      },
    },
    {
      title: 'Exact break-even',
      inputs: { fixed: 10000, price: 50, variable: 30, target: 0, expected: null },
      outputs: { units: 500, revenue: 25000, profit: null },
    },
  ],
  refusals: [
    { inputs: { fixed: 1000, price: 10, variable: 12 }, message: 'above the variable cost' },
  ],
});
