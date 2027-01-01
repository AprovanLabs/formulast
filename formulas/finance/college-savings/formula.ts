import { defineFormula, f } from 'formulast';
import { amount, extra, growth, money, PLAN, pct, rate, sinking } from '../_shared/money';

export default defineFormula({
  title: 'College savings',
  summary: 'Projects the future cost of college and the monthly saving needed to cover it.',
  about:
    'Today’s yearly cost is inflated to each year of study, and each year’s bill is paid at its start. The fund needed at enrollment is the amount that covers every bill while the remainder keeps earning. Deposits are monthly and stop when study begins. Use the net price after grants if you expect aid. Returns are assumed steady, and taxes on withdrawals are ignored.',
  tags: [
    'college savings',
    '529 plan',
    'tuition',
    'education fund',
    'university',
    'savings',
    'college cost',
    'how much should i save',
    'save for college',
  ],
  equation:
    'cost in year j = today’s cost × (1 + inflation)^(years + j)\nneeded at start = Σ cost in year j ÷ (1 + return)^j\ndeposit = (needed − grown savings) × r ÷ ((1 + r)^n − 1)',
  caution: PLAN,
  inputs: {
    cost: amount('Cost per year today', { max: 1e7, help: 'Tuition, fees, housing, and books.' }),
    yearsAway: f.integer({ label: 'Years until college', unit: 'years', min: 1, max: 25 }),
    length: f.integer({ label: 'Years of study', unit: 'years', min: 1, max: 10, default: 4 }),
    saved: extra('Already saved'),
    coverage: rate('Share you plan to cover', { min: 1, default: 100, step: 5 }),
    inflation: rate('Annual rise in college costs', { max: 20, default: 4, advanced: true }),
    returns: rate('Annual return on savings', { max: 20, default: 6, advanced: true }),
  },
  outputs: {
    deposit: money('Monthly saving needed'),
    needed: money('Needed when college starts'),
    totalCost: money('Total projected cost'),
    firstYear: money('Cost of the first year'),
    fromSaved: money('Current savings will grow to'),
    funded: pct('Covered by current savings', 1),
    bills: f.table({
      label: 'Projected bills',
      columns: {
        year: f.text({ label: 'Year of study' }),
        bill: money('Full cost'),
        yours: money('Your share'),
      },
    }),
  },
  chart: { type: 'bar', table: 'bills', x: 'year', y: ['bill'], title: 'Projected cost by year' },
  compute: ({ cost, yearsAway, length, saved, coverage, inflation, returns }) => {
    const g = returns / 100;
    let needed = 0;
    let totalCost = 0;
    const bills = [];
    for (let j = 0; j < length; j++) {
      const bill = cost * (1 + growth(inflation / 100, yearsAway + j));
      const yours = (bill * coverage) / 100;
      totalCost += bill;
      needed += yours * (1 + growth(g, -j));
      bills.push({ year: `Year ${j + 1}`, bill, yours });
    }
    const fromSaved = saved * (1 + growth(g, yearsAway));
    const gap = Math.max(0, needed - fromSaved);
    const r = growth(g, 1 / 12);
    return {
      deposit: gap === 0 ? 0 : gap / sinking(r, yearsAway * 12),
      needed,
      totalCost,
      firstYear: bills[0].bill,
      fromSaved,
      funded: (fromSaved / needed) * 100,
      bills,
    };
  },
  examples: [
    {
      title: 'Ten years to go',
      inputs: { cost: 28000, yearsAway: 10, saved: 10000 },
      outputs: {
        deposit: 881.655,
        needed: 161154.0065,
        totalCost: 176002.5139,
        firstYear: 41446.84,
      },
      tolerance: 0.001,
    },
    {
      title: 'Flat costs, half covered',
      inputs: {
        cost: 20000,
        yearsAway: 5,
        length: 2,
        saved: 8000,
        coverage: 50,
        inflation: 0,
        returns: 0,
      },
      outputs: { needed: 20000, totalCost: 40000, deposit: 200, funded: 40 },
    },
    {
      title: 'Fully funded already',
      inputs: { cost: 10000, yearsAway: 2, length: 1, saved: 12000, inflation: 0, returns: 0 },
      outputs: { deposit: 0, funded: 120 },
    },
  ],
});
