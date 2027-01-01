import { defineFormula, f } from 'formulast';
import { ACTUARIAL, need, num, pct, RATEMAKING } from '../_shared/fields';
import { zOf } from '../_shared/normal';

export default defineFormula({
  title: 'Credibility weighting',
  summary:
    'Blends a group’s own claims experience with a manual or benchmark rate according to its credibility.',
  about:
    'Small groups have noisy claims records, so actuaries give their experience partial weight. Classical credibility reaches full weight at a set number of claims and follows the square root rule below it. The usual standard of 1,082 claims keeps a Poisson claim count within 5% of its mean 90% of the time; variation in claim size raises it. Bühlmann credibility uses Z = n ÷ (n + k), where k is the expected process variance divided by the variance of hypothetical means. The two estimates can be in any unit, as long as they match.',
  tags: [
    'credibility',
    'buhlmann credibility',
    'limited fluctuation',
    'classical credibility',
    'square root rule',
    'how much weight to give claims',
    '1082 claims',
    'experience rating',
    'credibility factor z',
  ],
  equation:
    'estimate = Z × observed + (1 − Z) × complement\nclassical Z = min(1, √(n ÷ n_full))\nn_full = (z ÷ k)² × (1 + CV²)\nBühlmann Z = n ÷ (n + K), K = EPV ÷ VHM',
  sources: [
    RATEMAKING,
    {
      title:
        'Mahler and Dean, Credibility, chapter 8 of Foundations of Casualty Actuarial Science (2001)',
    },
  ],
  caution: ACTUARIAL,
  inputs: {
    observed: f.number({
      label: 'Observed experience',
      help: 'Pure premium, loss ratio, or relativity from the group’s own data.',
      min: -1e12,
      max: 1e12,
    }),
    complement: f.number({
      label: 'Complement',
      help: 'Manual rate, prior estimate, or benchmark in the same unit.',
      min: -1e12,
      max: 1e12,
    }),
    method: f.choice({
      label: 'Method',
      default: 'classical',
      options: {
        classical: 'Classical, given standard',
        derived: 'Classical, derive the standard',
        buhlmann: 'Bühlmann',
      },
    }),
    n: f.number({
      label: 'Number of claims',
      min: 0,
      max: 1e10,
      follows: { method: { buhlmann: { label: 'Number of observations (n)' } } },
    }),
    standard: f.number({
      label: 'Claims for full credibility',
      min: 1,
      max: 1e10,
      default: 1082,
      when: { method: 'classical' },
    }),
    confidence: f.percent({
      label: 'Probability (p)',
      min: 50,
      max: 99.99,
      default: 90,
      when: { method: 'derived' },
    }),
    within: f.percent({
      label: 'Tolerance (k)',
      min: 0.1,
      max: 50,
      default: 5,
      when: { method: 'derived' },
    }),
    cv: f.number({
      label: 'Severity coefficient of variation',
      help: 'Standard deviation of claim size divided by its mean. Zero for claim counts.',
      min: 0,
      max: 20,
      default: 0,
      when: { method: 'derived' },
    }),
    k: f.optional(
      f.number({
        label: 'Bühlmann K',
        help: 'Expected process variance ÷ variance of hypothetical means.',
        min: 1e-6,
        max: 1e10,
        when: { method: 'buhlmann' },
      }),
    ),
  },
  outputs: {
    estimate: num('Credibility-weighted estimate'),
    z: pct('Credibility (Z)', 2),
    full: f.optional(num('Claims for full credibility', 0)),
    shift: num('Shift from the complement'),
  },
  compute: (i) => {
    let full: number | null = null;
    let z: number;
    if (i.method === 'buhlmann') z = i.n / (i.n + need(i.k, 'k', 'Bühlmann K'));
    else {
      full =
        i.method === 'classical'
          ? i.standard
          : (zOf(0.5 + i.confidence / 200) / (i.within / 100)) ** 2 * (1 + i.cv ** 2);
      z = Math.min(1, Math.sqrt(i.n / full));
    }
    const estimate = z * i.observed + (1 - z) * i.complement;
    return { estimate, z: z * 100, full, shift: estimate - i.complement };
  },
  examples: [
    {
      title: 'Partial credibility on 400 claims',
      inputs: { observed: 450, complement: 400, n: 400 },
      outputs: { z: 60.8018, estimate: 430.4009 },
      tolerance: 0.001,
    },
    {
      title: 'Bühlmann textbook case',
      inputs: { observed: 200, complement: 225, method: 'buhlmann', n: 21, k: 4 },
      outputs: { z: 84, estimate: 204, full: null },
    },
    {
      title: 'Deriving the 1,082 standard',
      inputs: { observed: 200, complement: 300, method: 'derived', n: 100 },
      outputs: { full: 1082.22, z: 30.398, estimate: 269.602 },
      tolerance: 0.01,
    },
    {
      title: 'Stricter standard with varying severity',
      inputs: {
        observed: 80,
        complement: 70,
        method: 'derived',
        n: 2000,
        confidence: 95,
        within: 5,
        cv: 1,
      },
      outputs: { full: 3073.17, z: 80.672, estimate: 78.0672 },
      tolerance: 0.01,
    },
    {
      title: 'Fully credible',
      inputs: { observed: 500, complement: 400, n: 5000 },
      outputs: { z: 100, estimate: 500 },
    },
  ],
  refusals: [
    { inputs: { observed: 200, complement: 100, n: 5, method: 'buhlmann' }, message: 'Bühlmann K' },
  ],
});
