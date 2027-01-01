import { check, defineFormula, f } from 'formulast';

const count = (label: string, help: string) => f.integer({ label, help, min: 0, max: 1e12 });
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
const share = (label: string, help?: string) => f.optional(f.percent({ label, help, decimals: 2 }));

export default defineFormula({
  title: 'Classification metrics',
  summary: 'Scores a binary classifier from the four counts of its confusion matrix.',
  about:
    'Precision is the share of positive predictions that were right, and recall is the share of actual positives that were found. F1 balances the two; raise beta to favor recall or lower it to favor precision. On imbalanced data, accuracy flatters a model that always predicts the majority, so look at the Matthews correlation coefficient and balanced accuracy as well. A metric whose denominator is zero is left blank.',
  tags: [
    'confusion matrix',
    'f1',
    'precision',
    'recall',
    'sensitivity',
    'specificity',
    'accuracy',
    'mcc',
    'classification',
    'how to calculate f1 score',
  ],
  equation:
    'precision = TP ÷ (TP + FP)\nrecall = TP ÷ (TP + FN)\nFβ = (1 + β²) TP ÷ ((1 + β²) TP + β² FN + FP)\nspecificity = TN ÷ (TN + FP)\nMCC = (TP·TN − FP·FN) ÷ √((TP+FP)(TP+FN)(TN+FP)(TN+FN))',
  sources: [
    {
      title:
        'Chicco and Jurman, The advantages of the Matthews correlation coefficient over F1 score and accuracy (2020)',
      url: 'https://doi.org/10.1186/s12864-019-6413-7',
    },
  ],
  inputs: {
    tp: count('True positives', 'Positives correctly found.'),
    fp: count('False positives', 'Negatives wrongly flagged.'),
    fn: count('False negatives', 'Positives missed.'),
    tn: count('True negatives', 'Negatives correctly cleared.'),
    beta: f.number({
      label: 'Beta for F-beta',
      min: 0.1,
      max: 10,
      step: 0.5,
      default: 2,
      advanced: true,
    }),
  },
  outputs: {
    f1: f.optional(f.number({ label: 'F1 score', decimals: 4 })),
    precision: share('Precision'),
    recall: share('Recall (sensitivity)'),
    specificity: share('Specificity'),
    accuracy: f.percent({ label: 'Accuracy', decimals: 2 }),
    balancedAccuracy: share('Balanced accuracy'),
    mcc: f.optional(f.number({ label: 'Matthews correlation (MCC)', decimals: 4 })),
    fBeta: f.optional(f.number({ label: 'F-beta score', decimals: 4 })),
    npv: share('Negative predictive value'),
    fpr: share('False positive rate'),
    kappa: f.optional(f.number({ label: 'Cohen’s kappa', decimals: 4 })),
    prevalence: f.percent({ label: 'Prevalence', decimals: 2 }),
    total: f.integer({ label: 'Total cases' }),
  },
  compute: ({ tp, fp, fn, tn, beta }) => {
    const n = tp + fp + fn + tn;
    check(n > 0, 'Enter at least one case.');
    const fscore = (b: number) => ratio((1 + b * b) * tp, (1 + b * b) * tp + b * b * fn + fp);
    const recall = pct(tp, tp + fn);
    const specificity = pct(tn, tn + fp);
    const margins = [tp + fp, tp + fn, tn + fp, tn + fn];
    const mcc = margins.every((m) => m > 0)
      ? (tp * tn - fp * fn) / margins.reduce((acc, m) => acc * Math.sqrt(m), 1)
      : null;
    const po = (tp + tn) / n;
    const pe = ((tp + fp) / n) * ((tp + fn) / n) + ((tn + fn) / n) * ((tn + fp) / n);
    return {
      f1: fscore(1),
      precision: pct(tp, tp + fp),
      recall,
      specificity,
      accuracy: po * 100,
      balancedAccuracy: recall === null || specificity === null ? null : (recall + specificity) / 2,
      mcc,
      fBeta: fscore(beta),
      npv: pct(tn, tn + fn),
      fpr: pct(fp, fp + tn),
      kappa:
        margins[0] === n && margins[1] === n
          ? null
          : margins[2] === n && margins[3] === n
            ? null
            : (po - pe) / (1 - pe),
      prevalence: ((tp + fn) / n) * 100,
      total: n,
    };
  },
  examples: [
    {
      title: 'Fraud detector',
      inputs: { tp: 80, fp: 20, fn: 40, tn: 860 },
      outputs: {
        f1: 0.7272727273,
        precision: 80,
        recall: 66.66666667,
        accuracy: 94,
        mcc: 0.6975184489,
        balancedAccuracy: 82.1969697,
        fBeta: 0.6896551724,
        kappa: 0.693877551,
      },
    },
    {
      title: 'Favoring precision',
      inputs: { tp: 30, fp: 10, fn: 5, tn: 55, beta: 0.5 },
      outputs: { fBeta: 0.7692307692, specificity: 84.61538462, npv: 91.66666667 },
    },
    {
      title: 'Never predicts positive',
      inputs: { tp: 0, fp: 0, fn: 10, tn: 990 },
      outputs: { f1: 0, precision: null, recall: 0, accuracy: 99, mcc: null, balancedAccuracy: 50 },
    },
  ],
  refusals: [{ inputs: { tp: 0, fp: 0, fn: 0, tn: 0 }, message: 'at least one case' }],
});
