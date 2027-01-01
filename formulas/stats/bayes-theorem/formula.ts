import { check, defineFormula, f } from 'formulast';

const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 2 });

export default defineFormula({
  title: 'Bayes’ theorem',
  summary:
    'Updates the chance that something is true after seeing a positive or negative test result.',
  about:
    'Start with how common the condition is (the prior), how often the test catches it (sensitivity), and how often it raises a false alarm. Bayes’ theorem combines them into the chance the condition is present given the result. When a condition is rare, even an accurate test produces many false positives. The counts show the same thing for an imaginary group of 10,000 cases. The answer is only as good as the three rates you supply.',
  tags: [
    'bayesian',
    'posterior probability',
    'false positive',
    'base rate',
    'sensitivity',
    'specificity',
    'conditional probability',
    'positive predictive value',
    'is a positive test right',
  ],
  equation:
    'P(A | +) = P(+ | A) P(A) ÷ P(+)\nP(+) = P(+ | A) P(A) + P(+ | not A) P(not A)\nP(A | −) = P(− | A) P(A) ÷ P(−)',
  inputs: {
    prior: f.percent({
      label: 'Prior probability',
      help: 'How common the condition is before testing.',
      min: 0,
      max: 100,
    }),
    sensitivity: f.percent({
      label: 'True positive rate (sensitivity)',
      help: 'Chance of a positive result when the condition is present.',
      min: 0,
      max: 100,
    }),
    falsePositive: f.percent({
      label: 'False positive rate',
      help: 'Chance of a positive result when it is absent. Equals 100% − specificity.',
      min: 0,
      max: 100,
    }),
  },
  outputs: {
    posterior: pct('Chance true after a positive result'),
    afterNegative: f.optional(pct('Chance true after a negative result')),
    positiveRate: pct('Chance of a positive result'),
    likelihoodRatio: f.optional(f.number({ label: 'Positive likelihood ratio' })),
    truePositives: f.number({ label: 'True positives per 10,000', decimals: 1 }),
    falsePositives: f.number({ label: 'False positives per 10,000', decimals: 1 }),
    falseNegatives: f.number({ label: 'False negatives per 10,000', decimals: 1 }),
    trueNegatives: f.number({ label: 'True negatives per 10,000', decimals: 1 }),
  },
  compute: ({ prior, sensitivity, falsePositive }) => {
    const a = prior / 100;
    const s = sensitivity / 100;
    const fp = falsePositive / 100;
    const tp = a * s;
    const fa = (1 - a) * fp;
    const fn = a * (1 - s);
    const tn = (1 - a) * (1 - fp);
    const pos = tp + fa;
    const neg = fn + tn;
    check(pos > 0, 'These rates never produce a positive result.');
    return {
      posterior: (100 * tp) / pos,
      afterNegative: neg > 0 ? (100 * fn) / neg : null,
      positiveRate: 100 * pos,
      likelihoodRatio: fp > 0 ? s / fp : null,
      truePositives: tp * 1e4,
      falsePositives: fa * 1e4,
      falseNegatives: fn * 1e4,
      trueNegatives: tn * 1e4,
    };
  },
  examples: [
    {
      title: 'Screening for a rare condition',
      inputs: { prior: 1, sensitivity: 90, falsePositive: 9 },
      outputs: {
        posterior: 9.174311927,
        afterNegative: 0.1108770374,
        positiveRate: 9.81,
        likelihoodRatio: 10,
        truePositives: 90,
        falsePositives: 891,
      },
    },
    {
      title: 'Spam filter',
      inputs: { prior: 40, sensitivity: 95, falsePositive: 2 },
      outputs: { posterior: 96.93877551, afterNegative: 3.289473684 },
    },
    {
      title: 'A test with no false alarms',
      inputs: { prior: 5, sensitivity: 80, falsePositive: 0 },
      outputs: { posterior: 100, likelihoodRatio: null },
    },
  ],
  refusals: [{ inputs: { prior: 10, sensitivity: 0, falsePositive: 0 }, message: 'never produce' }],
});
