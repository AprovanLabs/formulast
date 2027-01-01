import { defineFormula, f } from 'formulast';
import { confidenceField, fit, out, pairs, value } from '../_shared/common';
import { tIsf, tSf } from '../_shared/dist';

export default defineFormula({
  title: 'Linear regression',
  summary: 'Fits a straight line through paired data and predicts y for a new x.',
  about:
    'Ordinary least squares finds the line that minimizes squared vertical errors. R² is the share of variation in y the line accounts for. The p-value and intervals assume independent errors with constant spread and a roughly normal shape, and a relationship that really is linear. The prediction interval covers a single new observation. Predictions outside the range of your x values are guesses, and a good fit alone doesn’t show that x causes y.',
  tags: [
    'least squares',
    'line of best fit',
    'trend line',
    'slope',
    'intercept',
    'r squared',
    'ols',
    'prediction',
    'how to fit a line to data',
  ],
  equation:
    'ŷ = a + bx\nb = Σ(x − x̄)(y − ȳ) ÷ Σ(x − x̄)²\na = ȳ − b x̄\ns = √(Σ(y − ŷ)² ÷ (n − 2))\nprediction interval = ŷ ± t* s √(1 + 1/n + (x₀ − x̄)² ÷ Sxx)',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 4.4.3.1 Least Squares',
      url: 'https://www.itl.nist.gov/div898/handbook/pmd/section4/pmd431.htm',
    },
  ],
  inputs: {
    points: pairs(),
    predictAt: f.optional(value('Predict y at x')),
    level: confidenceField(true),
  },
  outputs: {
    slope: out('Slope (b)'),
    intercept: out('Intercept (a)'),
    rSquared: out('R²'),
    pValue: out('p-value for the slope'),
    slopeError: out('Standard error of slope'),
    slopeLow: out('Slope interval, lower'),
    slopeHigh: out('Slope interval, upper'),
    residualError: out('Residual standard error'),
    predicted: f.optional(out('Predicted y')),
    predictedLow: f.optional(out('Prediction interval, lower')),
    predictedHigh: f.optional(out('Prediction interval, upper')),
    fitted: f.table({
      label: 'Fitted values',
      max: 500,
      columns: {
        x: out('x'),
        y: out('Observed y'),
        fit: out('Fitted y'),
        residual: out('Residual'),
      },
    }),
  },
  compute: ({ points, predictAt, level }) => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const { n, mx, sxx, syy, slope, intercept } = fit(xs, ys, 'points');
    let sse = 0;
    const fitted = points
      .map(({ x, y }) => {
        const yhat = intercept + slope * x;
        sse += (y - yhat) ** 2;
        return { x, y, fit: yhat, residual: y - yhat };
      })
      .sort((a, b) => a.x - b.x);
    if (sse <= syy * 1e-24) sse = 0;
    const df = n - 2;
    const s = Math.sqrt(sse / df);
    const se = s / Math.sqrt(sxx);
    const crit = tIsf((1 - level / 100) / 2, df);
    const pValue = se === 0 ? 0 : Math.min(1, 2 * tSf(Math.abs(slope / se), df));
    let predicted: number | null = null;
    let half = 0;
    if (predictAt !== null) {
      predicted = intercept + slope * predictAt;
      half = crit * s * Math.sqrt(1 + 1 / n + (predictAt - mx) ** 2 / sxx);
    }
    return {
      slope,
      intercept,
      rSquared: Math.max(0, 1 - sse / syy),
      pValue,
      slopeError: se,
      slopeLow: slope - crit * se,
      slopeHigh: slope + crit * se,
      residualError: s,
      predicted,
      predictedLow: predicted === null ? null : predicted - half,
      predictedHigh: predicted === null ? null : predicted + half,
      fitted,
    };
  },
  examples: [
    {
      title: 'Hours studied and points gained',
      inputs: {
        points: [
          { x: 1, y: 2.1 },
          { x: 2, y: 3.9 },
          { x: 3, y: 6.2 },
          { x: 4, y: 7.8 },
          { x: 5, y: 10.5 },
          { x: 6, y: 11.7 },
          { x: 7, y: 14.2 },
          { x: 8, y: 16.4 },
        ],
        predictAt: 10,
      },
      outputs: {
        slope: 2.033333333,
        intercept: -0.05,
        rSquared: 0.9970525188,
        slopeError: 0.04513354669,
        slopeLow: 1.922895523,
        slopeHigh: 2.143771144,
        residualError: 0.2924988129,
        predicted: 20.28333333,
        predictedLow: 19.31110418,
        predictedHigh: 21.25556248,
      },
    },
    {
      title: 'Anscombe’s first data set',
      inputs: {
        points: [
          { x: 10, y: 8.04 },
          { x: 8, y: 6.95 },
          { x: 13, y: 7.58 },
          { x: 9, y: 8.81 },
          { x: 11, y: 8.33 },
          { x: 14, y: 9.96 },
          { x: 6, y: 7.24 },
          { x: 4, y: 4.26 },
          { x: 12, y: 10.84 },
          { x: 7, y: 4.82 },
          { x: 5, y: 5.68 },
        ],
        predictAt: null,
      },
      outputs: {
        slope: 0.5000909091,
        intercept: 3.000090909,
        pValue: 0.002169628873,
        predicted: null,
      },
    },
    {
      title: 'Perfect line',
      inputs: {
        points: [
          { x: 0, y: 1 },
          { x: 1, y: 3 },
          { x: 2, y: 5 },
        ],
        predictAt: null,
      },
      outputs: { slope: 2, intercept: 1, rSquared: 1, pValue: 0 },
    },
  ],
  refusals: [
    {
      inputs: {
        points: [
          { x: 1, y: 1 },
          { x: 1, y: 2 },
          { x: 1, y: 3 },
        ],
      },
      message: 'all the same',
    },
  ],
});
