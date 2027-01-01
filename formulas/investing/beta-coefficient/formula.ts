import { check, defineFormula, f, mean, sum } from 'formulast';
import { ADVICE, byPeriod, frequency, num, PERIODS, pct, returns } from '../_shared/fields';

export default defineFormula({
  title: 'Beta coefficient',
  summary: 'Estimates how strongly an asset moves with the market from paired return histories.',
  about:
    'Beta is the slope of a least-squares line fitted through an asset’s returns against a market index’s returns. A beta of 1.2 means the asset has tended to move 1.2% for each 1% move in the market. Enter both lists in the same order and for the same periods. Adjusted beta pulls the estimate a third of the way toward 1. R² shows how much of the asset’s movement the market explains; when it is low, beta says little. Monthly returns over three to five years are a common choice.',
  tags: [
    'beta',
    'systematic risk',
    'capm',
    'alpha',
    'correlation',
    'r squared',
    'market risk',
    'adjusted beta',
    'how volatile is a stock',
  ],
  equation:
    'β = Cov(asset, market) ÷ Var(market)\nα = mean(asset) − β × mean(market)\nadjusted β = 0.67β + 0.33',
  sources: [{ title: 'Marshall E. Blume, “On the Assessment of Risk”, Journal of Finance (1971)' }],
  caution: ADVICE,
  inputs: {
    asset: returns('Asset returns (%)', 3),
    market: returns('Market returns (%)', 3, 'Same periods and order as the asset returns.'),
    frequency: frequency(),
  },
  outputs: {
    beta: num('Beta'),
    adjusted: num('Adjusted beta'),
    correlation: num('Correlation'),
    rSquared: pct('R² (variance explained)', 1),
    alpha: f.percent({
      label: 'Alpha per period',
      decimals: 3,
      help: 'The intercept of the fitted line, before any risk-free adjustment.',
      follows: byPeriod('Alpha per {per}'),
    }),
    annualAlpha: pct('Annualized alpha'),
    count: f.integer({ label: 'Periods used', follows: byPeriod('{Each} used') }),
  },
  compute: ({ asset, market, frequency: fr }) => {
    check(
      asset.length === market.length,
      `Give the same number of returns in both lists (now ${asset.length} and ${market.length}).`,
      'market',
    );
    const a = mean(asset);
    const m = mean(market);
    const cov = sum(asset.map((x, i) => (x - a) * (market[i] - m)));
    const vm = sum(market.map((x) => (x - m) ** 2));
    const va = sum(asset.map((x) => (x - a) ** 2));
    check(vm > 1e-12, 'The market returns must vary to estimate beta.', 'market');
    check(va > 1e-12, 'The asset returns must vary to estimate beta.', 'asset');
    const beta = cov / vm;
    const alpha = a - beta * m;
    const corr = cov / Math.sqrt(vm * va);
    return {
      beta,
      adjusted: 0.67 * beta + 0.33,
      correlation: corr,
      rSquared: corr * corr * 100,
      alpha,
      annualAlpha: alpha * PERIODS[fr],
      count: asset.length,
    };
  },
  examples: [
    {
      title: 'Stock against an index',
      inputs: {
        asset: [2.1, -1.4, 3.2, 0.8, -2.5, 1.9, 4, -0.6, 1.2, 2.7, -3.1, 1.5],
        market: [1.5, -1, 2.4, 1, -1.8, 1.2, 2.9, -0.2, 0.9, 2, -2.2, 1.1],
      },
      outputs: {
        beta: 1.386450052,
        adjusted: 1.258921535,
        correlation: 0.9960125494,
        rSquared: 99.20409986,
        alpha: -0.08452586704,
        annualAlpha: -1.014310404,
        count: 12,
      },
    },
    {
      title: 'Exactly 1.5 times the market',
      inputs: { asset: [3, -1.5, 6, 0], market: [2, -1, 4, 0] },
      outputs: { beta: 1.5, rSquared: 100, alpha: 0 },
    },
    {
      title: 'Inverse mover, weekly',
      inputs: { asset: [-2, 1, -3, 2.5], market: [2, -1.5, 3, -2], frequency: 'weekly' },
      outputs: {
        beta: -1.013377926,
        adjusted: -0.3489632107,
        correlation: -0.9873059572,
        rSquared: 97.4773053,
        alpha: 0.005016722408,
        annualAlpha: 0.2608695652,
        count: 4,
      },
    },
  ],
  refusals: [{ inputs: { asset: [1, 2, 3], market: [1, 2, 3, 4] }, message: 'same number' }],
});
