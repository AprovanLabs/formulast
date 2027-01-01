import { check, defineFormula, f } from 'formulast';
import { ceilSafe } from '../_shared/ml';

export default defineFormula({
  title: 'Train-test split',
  summary:
    'Divides a dataset into training, validation, and test sets and counts the training steps.',
  about:
    'Hold out data to tune a model on the validation set and judge it once on the test set. Test and validation sizes are rounded up to whole samples, as scikit-learn does, and training gets the rest. The margin shows roughly how precisely the test set can measure an accuracy near the value you expect, at 95% confidence. With cross-validation, the validation share is ignored and each fold takes a turn as the validation set.',
  tags: [
    'train test split',
    'validation set',
    'holdout',
    'cross validation',
    'k-fold',
    'dataset',
    'batch size',
    'epochs',
    'machine learning',
    'how to split a dataset',
  ],
  equation:
    'test = ceil(n × test share)\nsteps per epoch = ceil(train ÷ batch size)\nmargin = 1.96 × √(a (1 − a) ÷ test)',
  inputs: {
    samples: f.integer({ label: 'Samples', min: 2, max: 1e12 }),
    test: f.percent({ label: 'Test share', min: 0, max: 90, default: 20 }),
    folds: f.integer({
      label: 'Cross-validation folds',
      min: 0,
      max: 100,
      default: 0,
      help: '0 for a single split.',
    }),
    validation: f.percent({
      label: 'Validation share',
      min: 0,
      max: 90,
      default: 10,
      help: 'Share of the whole dataset.',
      when: { folds: 0 },
    }),
    batch: f.integer({ label: 'Batch size', min: 1, max: 1e9, default: 32 }),
    epochs: f.integer({ label: 'Epochs', min: 1, max: 1e6, default: 10 }),
    accuracy: f.percent({
      label: 'Expected accuracy',
      min: 1,
      max: 99.9,
      default: 90,
      advanced: true,
    }),
  },
  outputs: {
    trainCount: f.integer({ label: 'Training samples' }),
    validationCount: f.integer({ label: 'Validation samples' }),
    testCount: f.integer({ label: 'Test samples' }),
    stepsPerEpoch: f.integer({ label: 'Steps per epoch' }),
    totalSteps: f.integer({ label: 'Total training steps' }),
    lastBatch: f.integer({ label: 'Samples in last batch' }),
    margin: f.optional(f.percent({ label: 'Test accuracy margin (±)', decimals: 2 })),
  },
  compute: ({ samples, test, validation, folds, batch, epochs, accuracy }) => {
    check(folds !== 1, 'Use at least 2 folds, or 0 for a single split.', 'folds');
    const testCount = ceilSafe((samples * test) / 100);
    const rest = samples - testCount;
    let validationCount: number;
    if (folds) {
      check(rest >= folds, 'There are fewer samples than folds.', 'folds');
      validationCount = Math.ceil(rest / folds);
    } else {
      check(
        test + validation < 100,
        'Test and validation shares must leave some data for training.',
        'validation',
      );
      validationCount = ceilSafe((samples * validation) / 100);
    }
    const trainCount = rest - validationCount;
    check(
      trainCount >= 1,
      'No samples are left for training. Lower the held-out shares.',
      'validation',
    );
    const stepsPerEpoch = Math.ceil(trainCount / batch);
    const a = accuracy / 100;
    return {
      trainCount,
      validationCount,
      testCount,
      stepsPerEpoch,
      totalSteps: stepsPerEpoch * epochs * (folds || 1),
      lastBatch: trainCount - (stepsPerEpoch - 1) * batch,
      margin: testCount ? 196 * Math.sqrt((a * (1 - a)) / testCount) : null,
    };
  },
  examples: [
    {
      title: '70/10/20 split',
      inputs: { samples: 50000 },
      outputs: {
        trainCount: 35000,
        validationCount: 5000,
        testCount: 10000,
        stepsPerEpoch: 1094,
        totalSteps: 10940,
        lastBatch: 24,
        margin: 0.588,
      },
    },
    {
      title: 'Iris dataset',
      inputs: { samples: 150, test: 33, validation: 0 },
      outputs: { testCount: 50, trainCount: 100, validationCount: 0 },
    },
    {
      title: 'Five-fold cross-validation',
      inputs: { samples: 1000, test: 10, folds: 5, batch: 100, epochs: 3 },
      outputs: {
        testCount: 100,
        validationCount: 180,
        trainCount: 720,
        stepsPerEpoch: 8,
        totalSteps: 120,
      },
    },
    {
      title: 'No test set',
      inputs: { samples: 100, test: 0 },
      outputs: { margin: null, trainCount: 90 },
    },
  ],
  refusals: [{ inputs: { samples: 100, test: 60, validation: 40 }, message: 'leave some data' }],
});
