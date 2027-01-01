import { defineFormula, f } from 'formulast';
import { nonzero, quantity } from '../_shared/common';

export default defineFormula({
  title: 'Percent change',
  summary: 'Measures the percentage increase or decrease from an old value to a new one.',
  about:
    'Use this when one value came before the other, such as last year’s price and this year’s. The change is measured against the starting value. It also shows the change needed to get back to where you started, which is why a 50% drop takes a 100% gain to undo. With a negative starting value the size of that value is used, so moving from −10 to −5 counts as an increase.',
  tags: [
    'percentage change',
    'percent increase',
    'percent decrease',
    'growth rate',
    'percentage',
    'year over year',
    'difference',
    'how much did it increase',
  ],
  equation: 'change % = (new − old) ÷ |old| × 100\nchange to return % = (old − new) ÷ |new| × 100',
  inputs: { before: quantity('Starting value'), after: quantity('New value') },
  outputs: {
    change: f.percent({ label: 'Percentage change', decimals: 2 }),
    difference: f.number({ label: 'Difference' }),
    direction: f.text({ label: 'Direction' }),
    ratio: f.number({ label: 'New value as a multiple of the old', unit: '×' }),
    toReturn: f.optional(f.percent({ label: 'Change needed to return to start', decimals: 2 })),
  },
  compute: ({ before, after }) => {
    nonzero(
      before,
      'Percentage change from zero is undefined. Enter a nonzero starting value.',
      'before',
    );
    const difference = after - before;
    return {
      change: (difference / Math.abs(before)) * 100,
      difference,
      direction: difference > 0 ? 'Increase' : difference < 0 ? 'Decrease' : 'No change',
      ratio: after / before,
      toReturn: Math.abs(after) < 1e-9 ? null : (-difference / Math.abs(after)) * 100,
    };
  },
  examples: [
    {
      title: 'A price rise',
      inputs: { before: 80, after: 100 },
      outputs: { change: 25, difference: 20, toReturn: -20, direction: 'Increase' },
    },
    {
      title: 'Cut in half',
      inputs: { before: 200, after: 100 },
      outputs: { change: -50, toReturn: 100, ratio: 0.5 },
    },
    { title: 'From a negative start', inputs: { before: -10, after: -5 }, outputs: { change: 50 } },
    {
      title: 'Down to zero',
      inputs: { before: 40, after: 0 },
      outputs: { change: -100, toReturn: null },
    },
  ],
  refusals: [{ inputs: { before: 0, after: 5 }, message: 'undefined' }],
});
