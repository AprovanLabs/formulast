import { defineFormula, f, mean, median, sum } from 'formulast';
import { sameLength, vector } from '../_shared/ml';

export default defineFormula({
  title: 'Regression metrics: MAE, RMSE, R²',
  summary:
    'Compares predicted numbers with actual ones using the standard regression error measures.',
  about:
    'Mean absolute error is the typical miss in the units of the data. Root mean squared error punishes large misses more, so a wide gap between the two points to a few bad predictions. R² compares the model with always predicting the mean: 1 is perfect, 0 is no better, and negative is worse. Bias shows whether predictions run high or low on average. Percentage error is left blank when any actual value is zero.',
  tags: [
    'rmse',
    'mae',
    'mse',
    'r squared',
    'r2',
    'mape',
    'regression',
    'evaluation',
    'forecast error',
    'mean squared error',
  ],
  equation:
    'MAE = Σ|ŷ − y| ÷ n\nRMSE = √(Σ(ŷ − y)² ÷ n)\nR² = 1 − Σ(y − ŷ)² ÷ Σ(y − ȳ)²\nMAPE = 100 × Σ|(y − ŷ) ÷ y| ÷ n',
  inputs: {
    actual: vector('Actual values', { min: 2 }),
    predicted: vector('Predicted values', { min: 2 }),
  },
  outputs: {
    rmse: f.number({ label: 'Root mean squared error' }),
    mae: f.number({ label: 'Mean absolute error' }),
    r2: f.optional(
      f.number({ label: 'R²', decimals: 4, help: 'Blank when all actual values are equal.' }),
    ),
    mse: f.number({ label: 'Mean squared error' }),
    medianError: f.number({ label: 'Median absolute error' }),
    maxError: f.number({ label: 'Largest absolute error' }),
    mape: f.optional(f.percent({ label: 'Mean absolute percentage error', decimals: 2 })),
    bias: f.number({ label: 'Mean bias (predicted − actual)' }),
    explained: f.optional(f.number({ label: 'Explained variance', decimals: 4 })),
    count: f.integer({ label: 'Pairs' }),
  },
  compute: ({ actual, predicted }) => {
    sameLength(actual, predicted, 'predicted');
    const n = actual.length;
    const err = actual.map((y, i) => predicted[i] - y);
    const abs = err.map(Math.abs);
    const sse = sum(err.map((e) => e * e));
    const m = mean(actual);
    const sst = sum(actual.map((y) => (y - m) ** 2));
    const bias = mean(err);
    const spread = actual.some((y) => y !== actual[0]);
    return {
      rmse: Math.sqrt(sse / n),
      mae: mean(abs),
      r2: spread ? 1 - sse / sst : null,
      mse: sse / n,
      medianError: median(abs),
      maxError: Math.max(...abs),
      mape: actual.includes(0) ? null : (sum(abs.map((e, i) => e / Math.abs(actual[i]))) / n) * 100,
      bias,
      explained: spread ? 1 - sum(err.map((e) => (e - bias) ** 2)) / sst : null,
      count: n,
    };
  },
  examples: [
    {
      title: 'Demand forecast',
      inputs: { actual: [3.2, 4.5, 5.1, 6.8, 7.4, 8], predicted: [3, 4.9, 5, 6.1, 7.9, 8.6] },
      outputs: {
        rmse: 0.4672615256,
        mae: 0.4166666667,
        r2: 0.9244230769,
        mse: 0.2183333333,
        medianError: 0.45,
        maxError: 0.7,
        mape: 6.941757934,
        explained: 0.9268269231,
      },
    },
    {
      title: 'Textbook case',
      inputs: { actual: [3, -0.5, 2, 7], predicted: [2.5, 0, 2, 8] },
      outputs: { mae: 0.5, mse: 0.375, r2: 0.948608137, maxError: 1 },
    },
    {
      title: 'Constant actuals',
      inputs: { actual: [5, 5, 5], predicted: [4, 5, 7] },
      outputs: { r2: null, bias: 0.3333333333, mse: 1.666666667 },
    },
    {
      title: 'Zero in the actuals',
      inputs: { actual: [0, 2], predicted: [1, 2] },
      outputs: { mape: null, r2: 0.5 },
    },
  ],
  refusals: [{ inputs: { actual: [1, 2, 3], predicted: [1, 2] }, message: 'same length' }],
});
