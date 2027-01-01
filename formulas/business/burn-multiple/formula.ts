import { defineFormula, f } from 'formulast';
import { money, signed, times } from '../_shared/fields';

export default defineFormula({
  title: 'Burn multiple',
  summary:
    'Shows how many dollars a startup burns for each new dollar of annual recurring revenue.',
  about:
    'The burn multiple measures capital efficiency by dividing net cash burned in a period by the net new annual recurring revenue added in the same period. Lower is better. The bands come from David Sacks, who proposed the metric for venture-backed software companies. Very early companies often score poorly because revenue is still small. When ARR is flat or shrinking the multiple is undefined.',
  tags: [
    'burn multiple',
    'capital efficiency',
    'burn rate',
    'arr',
    'saas',
    'startup',
    'efficiency score',
    'runway',
    'am i burning too much cash',
  ],
  equation: 'burn multiple = net burn ÷ net new ARR\nefficiency score = net new ARR ÷ net burn',
  sources: [
    {
      title: 'David Sacks, “The Burn Multiple” (2020)',
      url: 'https://sacks.substack.com/p/the-burn-multiple-51a7e43cb200',
    },
  ],
  inputs: {
    burn: signed('Net burn in the period', 'Cash out minus cash in. Negative if cash grew.'),
    arrStart: f.money({ label: 'ARR at start of period', min: 0, max: 1e13 }),
    arrEnd: f.money({ label: 'ARR at end of period', min: 0, max: 1e13 }),
  },
  outputs: {
    multiple: f.optional(times('Burn multiple')),
    rating: f.text({ label: 'Rating' }),
    newArr: money('Net new ARR'),
    efficiency: f.optional(times('Efficiency score')),
  },
  compute: ({ burn, arrStart, arrEnd }) => {
    const newArr = arrEnd - arrStart;
    const efficiency = burn > 0 ? newArr / burn : null;
    if (burn <= 0) return { multiple: null, rating: 'Not burning cash', newArr, efficiency };
    if (newArr <= 0)
      return { multiple: null, rating: 'Burning cash without adding ARR', newArr, efficiency };
    const m = burn / newArr;
    const rating =
      m < 1 ? 'Amazing' : m < 1.5 ? 'Great' : m < 2 ? 'Good' : m < 3 ? 'Suspect' : 'Bad';
    return { multiple: m, rating, newArr, efficiency };
  },
  examples: [
    {
      title: 'Efficient growth',
      inputs: { burn: 2400000, arrStart: 3000000, arrEnd: 5000000 },
      outputs: { multiple: 1.2, rating: 'Great', newArr: 2000000, efficiency: 0.8333333333 },
    },
    {
      title: 'Sacks’s expensive example',
      inputs: { burn: 5000000, arrStart: 1000000, arrEnd: 2000000 },
      outputs: { multiple: 5, rating: 'Bad' },
    },
    {
      title: 'Shrinking ARR',
      inputs: { burn: 500000, arrStart: 2000000, arrEnd: 1800000 },
      outputs: { multiple: null, efficiency: -0.4 },
    },
  ],
});
