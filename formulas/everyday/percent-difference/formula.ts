import { check, defineFormula, f } from 'formulast';
import { BIG } from '../_shared/common';

export default defineFormula({
  title: 'Percent difference',
  summary: 'Compares two values as a percentage of their average, so the order does not matter.',
  about:
    'Use percentage difference when neither value is the reference, such as two quotes for the same job or two measurements of the same thing. The gap is divided by the average of the two. If one value is the original or the accepted true value, use percentage change. Both values must be zero or more.',
  tags: [
    'percentage difference',
    'relative difference',
    'percentage',
    'compare',
    'percent error',
    'symmetric',
    'how different are two numbers',
  ],
  equation: 'difference % = |a − b| ÷ ((a + b) ÷ 2) × 100',
  inputs: {
    a: f.number({ label: 'First value', min: 0, max: BIG }),
    b: f.number({ label: 'Second value', min: 0, max: BIG }),
  },
  outputs: {
    percentDifference: f.percent({ label: 'Percentage difference', decimals: 2 }),
    difference: f.number({ label: 'Absolute difference' }),
    average: f.number({ label: 'Average of the two' }),
    ofFirst: f.optional(f.percent({ label: 'Change from first to second', decimals: 2 })),
    ofSecond: f.optional(f.percent({ label: 'Change from second to first', decimals: 2 })),
  },
  compute: ({ a, b }) => {
    const average = (a + b) / 2;
    check(average >= 1e-9, 'At least one value must be above zero.', 'a');
    const difference = Math.abs(a - b);
    return {
      percentDifference: (difference / average) * 100,
      difference,
      average,
      ofFirst: a < 1e-9 ? null : ((b - a) / a) * 100,
      ofSecond: b < 1e-9 ? null : ((a - b) / b) * 100,
    };
  },
  examples: [
    {
      title: 'Two quotes',
      inputs: { a: 1200, b: 1500 },
      outputs: {
        percentDifference: 22.222222,
        difference: 300,
        average: 1350,
        ofFirst: 25,
        ofSecond: -20,
      },
    },
    {
      title: 'Same quotes, swapped',
      inputs: { a: 1500, b: 1200 },
      outputs: { percentDifference: 22.222222 },
    },
    {
      title: 'One value is zero',
      inputs: { a: 0, b: 8 },
      outputs: { percentDifference: 200, ofFirst: null },
    },
  ],
  refusals: [{ inputs: { a: 0, b: 0 }, message: 'above zero' }],
});
