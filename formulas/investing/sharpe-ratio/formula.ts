import { check, defineFormula, f, mean, stdev } from 'formulast';
import {
  ADVICE,
  byPeriod,
  frequency,
  num,
  PERIODS,
  pct,
  perPeriod,
  returns,
} from '../_shared/fields';

export default defineFormula({
  title: 'Sharpe ratio',
  summary:
    'Measures how much return an investment earned above the risk-free rate for each unit of volatility.',
  about:
    'The Sharpe ratio divides average excess return by the standard deviation of returns. A higher number means more reward for the ups and downs taken. Enter returns for equal periods. The annual risk-free rate is converted to a per-period rate, and the result is annualized by the square root of the number of periods in a year. A short history gives a noisy estimate, and the ratio penalizes big gains as much as big losses.',
  tags: [
    'sharpe',
    'risk-adjusted return',
    'volatility',
    'portfolio',
    'excess return',
    'risk',
    'performance',
    'is my return worth the risk',
  ],
  equation:
    'Sharpe = (mean return − risk-free rate per period) ÷ sample standard deviation\nannualized Sharpe = Sharpe × √(periods per year)',
  sources: [
    { title: 'William F. Sharpe, “The Sharpe Ratio”, Journal of Portfolio Management (1994)' },
  ],
  caution: ADVICE,
  inputs: {
    returns: returns('Returns (%)'),
    riskFree: f.percent({
      label: 'Annual risk-free rate',
      min: 0,
      max: 50,
      step: 0.25,
      default: 3,
    }),
    frequency: frequency(),
  },
  outputs: {
    sharpe: num('Annualized Sharpe ratio'),
    periodic: f.number({
      label: 'Sharpe ratio per period',
      decimals: 3,
      follows: byPeriod('Sharpe ratio per {per}'),
    }),
    average: pct('Annualized average return', 2, 'Mean return per period times periods per year.'),
    volatility: pct('Annualized volatility'),
    excess: pct('Annualized excess return'),
    count: f.integer({ label: 'Periods used', follows: byPeriod('{Each} used') }),
  },
  compute: ({ returns: xs, riskFree, frequency: fr }) => {
    const k = PERIODS[fr];
    const sd = stdev(xs);
    check(
      sd > 1e-9,
      'The returns are all equal, so there is no volatility to divide by.',
      'returns',
    );
    const m = mean(xs);
    const excess = m - perPeriod(riskFree / 100, k) * 100;
    const s = excess / sd;
    return {
      sharpe: s * Math.sqrt(k),
      periodic: s,
      average: m * k,
      volatility: sd * Math.sqrt(k),
      excess: excess * k,
      count: xs.length,
    };
  },
  examples: [
    {
      title: 'A year of monthly returns',
      inputs: {
        returns: [2.1, -1.4, 3.2, 0.8, -2.5, 1.9, 4, -0.6, 1.2, 2.7, -3.1, 1.5],
        riskFree: 4,
      },
      outputs: {
        sharpe: 0.7508307609,
        periodic: 0.216746171,
        average: 9.8,
        volatility: 7.820020925,
        excess: 5.871512261,
        count: 12,
      },
    },
    {
      title: 'Annual returns',
      inputs: { returns: [10, -5, 20, 15, 0], riskFree: 2, frequency: 'annually' },
      outputs: {
        sharpe: 0.5786913866,
        periodic: 0.5786913866,
        average: 8,
        volatility: 10.36822068,
        excess: 6,
        count: 5,
      },
    },
    {
      title: 'Daily returns',
      inputs: { returns: [0.5, -0.2, 0.1, 0.8, -0.6, 0.3], riskFree: 5, frequency: 'daily' },
      outputs: {
        sharpe: 4.139324174,
        periodic: 0.2607529133,
        average: 37.8,
        volatility: 7.953112598,
        excess: 32.92051124,
        count: 6,
      },
    },
  ],
  refusals: [{ inputs: { returns: [1, 1, 1] }, message: 'all equal' }],
});
