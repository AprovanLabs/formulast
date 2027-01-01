import { check, defineFormula, f, mean, sum } from 'formulast';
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
  title: 'Sortino ratio',
  summary: 'Measures return above a target for each unit of downside risk, ignoring upside swings.',
  about:
    'The Sortino ratio works like the Sharpe ratio but counts only shortfalls below a minimum acceptable return as risk. Downside deviation is the root mean square of those shortfalls over every period, with periods above target counted as zero. The annual target is converted to a per-period rate and the ratio is annualized by the square root of periods per year. With only a few losing periods the estimate is unreliable.',
  tags: [
    'sortino',
    'downside deviation',
    'downside risk',
    'risk-adjusted return',
    'portfolio',
    'risk',
    'sharpe',
    'how much downside risk',
  ],
  equation:
    'downside deviation = √(Σ min(0, Rᵢ − target)² ÷ n)\nSortino = (mean return − target) ÷ downside deviation\nannualized Sortino = Sortino × √(periods per year)',
  sources: [
    {
      title:
        'Frank A. Sortino and Lee N. Price, “Performance Measurement in a Downside Risk Framework” (1994)',
    },
  ],
  caution: ADVICE,
  inputs: {
    returns: returns('Returns (%)'),
    target: f.percent({
      label: 'Minimum acceptable annual return',
      min: -20,
      max: 50,
      step: 0.25,
      default: 3,
    }),
    frequency: frequency(),
  },
  outputs: {
    sortino: num('Annualized Sortino ratio'),
    periodic: f.number({
      label: 'Sortino ratio per period',
      decimals: 3,
      follows: byPeriod('Sortino ratio per {per}'),
    }),
    downside: pct('Annualized downside deviation'),
    excess: pct('Annualized return above target'),
    below: f.integer({ label: 'Periods below target', follows: byPeriod('{Each} below target') }),
    worst: f.percent({ label: 'Worst period', decimals: 2, follows: byPeriod('Worst {per}') }),
  },
  compute: ({ returns: xs, target, frequency: fr }) => {
    const k = PERIODS[fr];
    const t = perPeriod(target / 100, k) * 100;
    const short = xs.map((x) => Math.min(0, x - t));
    const dd = Math.sqrt(sum(short.map((s) => s * s)) / xs.length);
    check(
      dd > 1e-9,
      'No return falls below the target, so there is no downside risk to measure.',
      'returns',
    );
    const excess = mean(xs) - t;
    const s = excess / dd;
    return {
      sortino: s * Math.sqrt(k),
      periodic: s,
      downside: dd * Math.sqrt(k),
      excess: excess * k,
      below: short.filter((x) => x < 0).length,
      worst: Math.min(...xs),
    };
  },
  examples: [
    {
      title: 'A year of monthly returns',
      inputs: {
        returns: [2.1, -1.4, 3.2, 0.8, -2.5, 1.9, 4, -0.6, 1.2, 2.7, -3.1, 1.5],
        target: 4,
      },
      outputs: {
        sortino: 1.20902161,
        periodic: 0.3490144759,
        downside: 4.856416308,
        excess: 5.871512261,
        below: 4,
        worst: -3.1,
      },
    },
    {
      title: 'Annual returns, zero target',
      inputs: { returns: [10, -6, 12, -8], target: 0, frequency: 'annually' },
      outputs: { sortino: 0.4, downside: 5, below: 2 },
    },
    {
      title: 'Quarterly returns',
      inputs: { returns: [5, -3, 2, 6, -1], target: 6, frequency: 'quarterly' },
      outputs: {
        sortino: 0.291467998,
        periodic: 0.145733999,
        downside: 4.564691636,
        excess: 1.330461533,
        below: 2,
        worst: -3,
      },
    },
  ],
  refusals: [{ inputs: { returns: [2, 3, 4] }, message: 'below the target' }],
});
