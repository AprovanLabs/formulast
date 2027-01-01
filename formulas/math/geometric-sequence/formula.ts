import { defineFormula, f } from 'formulast';
import { finite, out, sampleIndices } from '../_shared/num';

export default defineFormula({
  title: 'Geometric sequence',
  summary: 'Finds the nth term and the sum of a sequence that grows by a fixed ratio.',
  about:
    'In a geometric sequence each term is the one before multiplied by a constant ratio, as with doubling bacteria or a ball bouncing to a fraction of its last height. A 5% rise per step is a ratio of 1.05. When the ratio lies strictly between −1 and 1 the terms shrink toward zero and even the infinite series has a finite sum. Long sequences are sampled in the table.',
  tags: [
    'geometric progression',
    'geometric series',
    'common ratio',
    'infinite series',
    'nth term',
    'exponential growth',
    'sequence',
    'what is the sum of the series',
  ],
  equation: 'aₙ = a₁ rⁿ⁻¹\nSₙ = a₁ (1 − rⁿ) ÷ (1 − r)\nS∞ = a₁ ÷ (1 − r), for |r| < 1',
  inputs: {
    first: f.number({ label: 'First term (a₁)', min: -1e12, max: 1e12 }),
    ratio: f.number({ label: 'Common ratio (r)', min: -1e6, max: 1e6, step: 0.1 }),
    n: f.integer({ label: 'Number of terms (n)', min: 1, max: 100000 }),
  },
  outputs: {
    total: out('Sum of terms'),
    nth: out('nth term'),
    infinite: f.optional(out('Sum to infinity')),
    behavior: f.text({ label: 'Behavior' }),
    terms: f.table({
      label: 'Terms',
      columns: { index: f.integer({ label: 'n' }), term: out('Term'), running: out('Sum so far') },
    }),
  },
  chart: {
    type: 'line',
    table: 'terms',
    x: 'index',
    y: ['term'],
    title: 'Terms of the sequence',
    scale: 'fit',
  },
  compute: ({ first, ratio: r, n }) => {
    const term = (i: number) => (first === 0 ? 0 : first * r ** (i - 1));
    const upTo = (i: number) => {
      if (first === 0) return 0;
      if (r === 1) return first * i;
      if (r > 0 && Math.abs(r - 1) < 0.5)
        return (first * Math.expm1(i * Math.log1p(r - 1))) / (r - 1);
      return (first * (1 - r ** i)) / (1 - r);
    };
    const total = finite(upTo(n), 'n');
    const nth = finite(term(n), 'n');
    const converges = Math.abs(r) < 1;
    return {
      total,
      nth,
      infinite: converges ? first / (1 - r) : null,
      behavior:
        first === 0 || r === 1
          ? 'Constant'
          : converges
            ? r < 0
              ? 'Alternating and converging'
              : 'Converging'
            : r === -1
              ? 'Alternating without converging'
              : r < 0
                ? 'Alternating and diverging'
                : 'Diverging',
      terms: sampleIndices(n).map((i) => ({ index: i, term: term(i), running: upTo(i) })),
    };
  },
  examples: [
    {
      title: 'Doubling',
      inputs: { first: 3, ratio: 2, n: 10 },
      outputs: { nth: 1536, total: 3069, infinite: null },
    },
    {
      title: 'Halving toward a limit',
      inputs: { first: 8, ratio: 0.5, n: 5 },
      outputs: { nth: 0.5, total: 15.5, infinite: 16 },
    },
    {
      title: 'Five percent growth',
      inputs: { first: 1000, ratio: 1.05, n: 20 },
      outputs: { nth: 2526.950195, total: 33065.9541 },
    },
    {
      title: 'Negative ratio',
      inputs: { first: 1, ratio: -2, n: 4 },
      outputs: { nth: -8, total: -5 },
    },
  ],
  refusals: [{ inputs: { first: 1, ratio: 10, n: 1000 }, message: 'too large' }],
});
