import { check, defineFormula, f, formatNumber } from 'formulast';
import { nonzero, quantity } from '../_shared/common';

const pct = (x: number) => `${formatNumber(x, { format: 'percent' })}%`;

export default defineFormula({
  title: 'What is a percentage of a number?',
  summary:
    'Finds a percentage of a number, what percent one number is of another, or the original whole.',
  about:
    'Fill in any two of the percentage, the part, and the whole, and leave the one you want blank. This covers “what is 15% of 80”, “12 is what percent of 80”, and “12 is 15% of what”. The last form helps when working backward, such as finding a full price from the deposit.',
  tags: [
    'percentage',
    'percent',
    'what percent',
    'percent of total',
    'reverse percentage',
    'portion',
    'share',
  ],
  equation:
    'part = percentage ÷ 100 × whole\npercentage = part ÷ whole × 100\nwhole = part ÷ (percentage ÷ 100)',
  inputs: {
    percent: f.optional(
      f.percent({
        label: 'Percentage',
        min: -1e9,
        max: 1e9,
        help: 'Fill in two of these three and leave the unknown one blank.',
      }),
    ),
    whole: f.optional(quantity('Whole', 'The total or base amount.')),
    part: f.optional(quantity('Part', 'The portion of the whole.')),
  },
  outputs: {
    answer: f.text({ label: 'Answer' }),
    solvedPart: f.number({ label: 'Part' }),
    solvedPercent: f.percent({ label: 'Percentage' }),
    solvedWhole: f.number({ label: 'Whole' }),
    remainder: f.number({ label: 'Rest of the whole' }),
  },
  compute: ({ percent, whole, part }) => {
    const blanks = [percent, whole, part].filter((x) => x === null).length;
    check(blanks < 2, 'Fill in two of the three numbers.');
    check(blanks === 1, 'Clear the number you want to find, leaving two filled in.');
    let p = percent ?? 0;
    let w = whole ?? 0;
    let x = part ?? 0;
    let answer: string;
    if (part === null) {
      x = (p / 100) * w;
      answer = `${pct(p)} of ${formatNumber(w)} is ${formatNumber(x)}`;
    } else if (percent === null) {
      p = (x / nonzero(w, 'The whole cannot be zero.', 'whole')) * 100;
      answer = `${formatNumber(x)} is ${pct(p)} of ${formatNumber(w)}`;
    } else {
      w = x / (nonzero(p, 'The percentage cannot be zero.', 'percent') / 100);
      answer = `${formatNumber(x)} is ${pct(p)} of ${formatNumber(w)}`;
    }
    return { answer, solvedPart: x, solvedPercent: p, solvedWhole: w, remainder: w - x };
  },
  examples: [
    {
      title: '15% of 240',
      inputs: { percent: 15, whole: 240 },
      outputs: { solvedPart: 36, remainder: 204, answer: '15% of 240 is 36' },
    },
    {
      title: 'What percent is 42 of 120?',
      inputs: { part: 42, whole: 120 },
      outputs: { solvedPercent: 35 },
    },
    {
      title: 'Full price from a deposit',
      inputs: { part: 450, percent: 15 },
      outputs: { solvedWhole: 3000 },
    },
    {
      title: 'More than the whole',
      inputs: { part: 75, whole: 60 },
      outputs: { solvedPercent: 125, remainder: -15 },
    },
  ],
  refusals: [
    { inputs: { part: 5, whole: 0 }, message: 'cannot be zero' },
    { inputs: { part: 5, whole: 10, percent: 50 }, message: 'Clear the number' },
  ],
});
