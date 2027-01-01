import { check, defineFormula, f } from 'formulast';
import { out, sampleIndices } from '../_shared/num';

export default defineFormula({
  title: 'Arithmetic sequence',
  summary: 'Finds the nth term and the sum of a sequence that grows by a fixed step.',
  about:
    'In an arithmetic sequence each term differs from the one before by the same amount, like seats added per row or savings that rise by a fixed sum. Give the first term and the common difference. If you know the last term instead, enter it and leave the difference blank. Long sequences are sampled in the table.',
  tags: [
    'arithmetic progression',
    'arithmetic series',
    'common difference',
    'nth term',
    'sum of sequence',
    'sequence',
    'what is the nth term',
  ],
  equation: 'aₙ = a₁ + (n − 1)d\nSₙ = n(a₁ + aₙ) ÷ 2',
  inputs: {
    first: f.number({ label: 'First term (a₁)', min: -1e12, max: 1e12 }),
    difference: f.optional(f.number({ label: 'Common difference (d)', min: -1e12, max: 1e12 })),
    n: f.integer({ label: 'Number of terms (n)', min: 1, max: 1e9 }),
    last: f.optional(
      f.number({
        label: 'Last term (aₙ)',
        help: 'Use instead of the common difference.',
        min: -1e12,
        max: 1e12,
      }),
    ),
  },
  outputs: {
    total: out('Sum of terms'),
    nth: out('nth term'),
    step: out('Common difference'),
    average: out('Mean of terms'),
    terms: f.table({
      label: 'Terms',
      columns: { index: f.integer({ label: 'n' }), term: out('Term'), running: out('Sum so far') },
    }),
  },
  chart: { type: 'line', table: 'terms', x: 'index', y: ['term'], title: 'Terms of the sequence' },
  compute: ({ first, difference, n, last }) => {
    check(
      (difference === null) !== (last === null),
      'Enter either the common difference or the last term, not both.',
      difference === null ? 'difference' : 'last',
    );
    let d = difference ?? 0;
    if (last !== null) {
      check(n > 1, 'Finding the difference needs at least two terms.', 'n');
      d = (last - first) / (n - 1);
    }
    const term = (i: number) => first + (i - 1) * d;
    const upTo = (i: number) => (i * (first + term(i))) / 2;
    return {
      total: upTo(n),
      nth: term(n),
      step: d,
      average: (first + term(n)) / 2,
      terms: sampleIndices(n).map((i) => ({ index: i, term: term(i), running: upTo(i) })),
    };
  },
  examples: [
    {
      title: 'Seats in an auditorium',
      inputs: { first: 18, difference: 2, n: 25 },
      outputs: { nth: 66, total: 1050, average: 42 },
    },
    {
      title: 'Sum from 1 to 100',
      inputs: { first: 1, last: 100, n: 100, difference: null },
      outputs: { total: 5050, step: 1 },
    },
    {
      title: 'Counting down',
      inputs: { first: 10, difference: -4, n: 4 },
      outputs: {
        nth: -2,
        total: 16,
        terms: [{ running: 10 }, { running: 16 }, { running: 18 }, { term: -2, running: 16 }],
      },
    },
  ],
  refusals: [{ inputs: { first: 1, n: 5 }, message: 'either' }],
});
