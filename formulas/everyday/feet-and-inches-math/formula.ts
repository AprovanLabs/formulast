import { defineFormula, f } from 'formulast';
import { evaluate, show } from './parse';

export default defineFormula({
  title: 'Feet and inches arithmetic',
  summary:
    'Adds, subtracts, multiplies, and divides lengths in feet and inches, rounded to a fraction.',
  about:
    'Type a calculation the way you would say it at the workbench: 5\' 7 3/8" + 2\' 10 1/2", or 8ft 4in / 3. Use + - * / and parentheses. Write a mixed number as 6 1/2 or 6-1/2; a hyphen with spaces around it subtracts. Dividing one length by another gives a count, such as how many pieces fit in a board. Numbers without a unit count as inches, except as a multiplier or divisor. Metric lengths such as 600 mm and 1.2 m are converted. The result is rounded to the nearest fraction you choose, and the rounding error shows how far that moved it.',
  tags: [
    'feet and inches',
    'construction math',
    'fraction of an inch',
    'tape measure',
    'add inches',
    'woodworking',
    'carpentry',
    'fractional inches',
    'how to add feet and inches',
    'inches to feet',
  ],
  inputs: {
    expression: f.text({
      label: 'Calculation',
      maxLength: 300,
      help: 'For example 12\' 6" - 3 1/2" or (8\' 2" + 4\' 9") * 2. Use / or ÷ to divide.',
    }),
    precision: f.choice({
      label: 'Round to the nearest',
      default: 'sixteenth',
      options: {
        half: '1/2 inch',
        quarter: '1/4 inch',
        eighth: '1/8 inch',
        sixteenth: '1/16 inch',
        thirtySecond: '1/32 inch',
        sixtyFourth: '1/64 inch',
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    inchesText: f.optional(f.text({ label: 'In inches' })),
    inches: f.optional(f.number({ label: 'Decimal inches', unit: 'in', decimals: 4 })),
    feet: f.optional(f.number({ label: 'Decimal feet', unit: 'ft', decimals: 4 })),
    millimeters: f.optional(f.number({ label: 'Millimeters', unit: 'mm', decimals: 1 })),
    rounding: f.optional(
      f.number({ label: 'Rounded result minus exact', unit: 'in', decimals: 4 }),
    ),
    count: f.optional(f.number({ label: 'Exact value', decimals: 4 })),
  },
  compute: ({ expression, precision }) => {
    const den = {
      half: 2,
      quarter: 4,
      eighth: 8,
      sixteenth: 16,
      thirtySecond: 32,
      sixtyFourth: 64,
    }[precision];
    const q = evaluate(expression);
    if (!q.length)
      return {
        result: String(Number(q.v.toFixed(4))),
        inchesText: null,
        inches: null,
        feet: null,
        millimeters: null,
        rounding: null,
        count: q.v,
      };
    const snapped = (Math.sign(q.v) * Math.round(Math.abs(q.v) * den)) / den;
    return {
      result: show(q.v, den),
      inchesText: show(q.v, den, false),
      inches: q.v,
      feet: q.v / 12,
      millimeters: q.v * 25.4,
      rounding: snapped - q.v,
      count: null,
    };
  },
  examples: [
    {
      title: 'Adding two measurements',
      inputs: { expression: '5\' 7 3/8" + 2\' 10 3/4"' },
      outputs: { result: '8\' 6 1/8"', inches: 102.125, millimeters: 2593.975 },
    },
    {
      title: 'Dividing a span into three',
      inputs: { expression: '8ft 4in / 3' },
      outputs: { result: '2\' 9 5/16"', inches: 33.333333, rounding: -0.020833 },
      tolerance: 0.00001,
    },
    {
      title: 'Subtracting trim from an opening',
      inputs: { expression: '6\' - 2 * 3 1/2"' },
      outputs: { result: '5\' 5"', inches: 65 },
    },
    {
      title: 'Subtracting a fraction',
      inputs: { expression: '8\' 6 - 1/2"' },
      outputs: { result: '8\' 5 1/2"', inches: 101.5 },
    },
    {
      title: 'How many pieces fit in a board',
      inputs: { expression: '8\' / 14 1/2"' },
      outputs: { result: '6.6207', count: 6.62069 },
      tolerance: 0.00001,
    },
    {
      title: 'Mixing metric and imperial',
      inputs: { expression: '(1 m + 10 1/2") * 2', precision: 'eighth' },
      outputs: { result: '8\' 3 3/4"', millimeters: 2533.4 },
    },
    {
      title: 'A negative difference',
      inputs: { expression: '11-1/2" - 1\' 2"' },
      outputs: { result: '-2 1/2"', inches: -2.5 },
    },
  ],
  refusals: [
    { inputs: { expression: "3' * 4'" }, message: 'area' },
    { inputs: { expression: '5/0"' }, message: 'zero' },
  ],
});
