import { defineFormula, f } from 'formulast';
import { amount, extra, money, owed, pct, times } from '../_shared/fields';

export default defineFormula({
  title: 'Return on investment',
  summary: 'Measures the gain on an investment as a percentage of its cost, in total and per year.',
  about:
    'Return on investment (ROI) compares what came back with what went in. Count all money received, including income along the way and the final value, and add any further costs to the initial outlay. Give a holding period to convert the total into an annualized rate, which makes investments of different lengths comparable. ROI says nothing about risk or about the timing of cash in between.',
  tags: [
    'roi',
    'return on investment',
    'annualized roi',
    'profit',
    'gain',
    'multiple on invested capital',
    'moic',
    'what was my return',
  ],
  equation:
    'net gain = total returned − total cost\nROI = net gain ÷ total cost × 100\nannualized ROI = (total returned ÷ total cost)^(1 ÷ years) − 1',
  inputs: {
    cost: owed('Initial investment'),
    returned: amount('Total returned', 'Final value plus any income received.'),
    costs: extra('Additional costs'),
    years: f.optional(
      f.number({ label: 'Holding period', unit: 'years', min: 0.1, max: 100, step: 0.5 }),
    ),
  },
  outputs: {
    roi: pct('Return on investment', 2),
    gain: money('Net gain'),
    annualized: f.optional(pct('Annualized ROI', 2)),
    multiple: times('Multiple of cost'),
    totalCost: money('Total cost'),
  },
  compute: ({ cost, returned, costs, years }) => {
    const totalCost = cost + costs;
    const gain = returned - totalCost;
    const multiple = returned / totalCost;
    return {
      roi: (gain / totalCost) * 100,
      gain,
      annualized: years === null ? null : (multiple ** (1 / years) - 1) * 100,
      multiple,
      totalCost,
    };
  },
  examples: [
    {
      title: 'Three-year project',
      inputs: { cost: 20000, returned: 31000, costs: 2000, years: 3 },
      outputs: { roi: 40.90909091, gain: 9000, annualized: 12.11051244, multiple: 1.409090909 },
    },
    {
      title: 'A loss',
      inputs: { cost: 5000, returned: 4000, costs: 0, years: null },
      outputs: { roi: -20, annualized: null },
    },
  ],
});
