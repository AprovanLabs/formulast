import { check, defineFormula, f } from 'formulast';
import { ADVICE, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Maximum drawdown',
  summary: 'Finds the largest fall from a peak to a later low in a series of prices or returns.',
  about:
    'Maximum drawdown is the worst peak-to-trough decline an investor would have sat through. Enter portfolio values or prices in order, or switch to percentage returns per period, which start from a value of 100 at point 0. Drawdowns are shown as negative percentages. The longest stretch underwater counts the periods spent below a previous peak. Results depend on how often values were sampled; monthly data hides deeper falls within a month.',
  tags: [
    'drawdown',
    'max drawdown',
    'mdd',
    'peak to trough',
    'underwater',
    'risk',
    'portfolio',
    'how far did it fall',
  ],
  equation:
    'drawdownₜ = valueₜ ÷ max(value₁ … valueₜ) − 1\nmaximum drawdown = min(drawdownₜ)\ngain needed to recover = 1 ÷ (1 + drawdown) − 1',
  caution: ADVICE,
  inputs: {
    kind: f.choice({
      label: 'The series holds',
      default: 'values',
      options: { values: 'Prices or values', returns: 'Returns per period (%)' },
    }),
    series: f.list({
      label: 'Prices or values, oldest first',
      help: 'Separate with commas or spaces.',
      follows: {
        kind: {
          returns: {
            label: 'Returns per period (%), oldest first',
            help: 'Percent per period, such as 2.5, -1.2, 0.8.',
          },
        },
      },
      of: f.number({ label: 'Value', min: -99.99, max: 1e13 }),
      min: 2,
      max: 999,
    }),
  },
  outputs: {
    maxDrawdown: pct('Maximum drawdown'),
    current: pct('Current drawdown'),
    recoveryGain: pct('Gain needed to recover from the low'),
    peak: f.integer({ label: 'Peak at point' }),
    trough: f.integer({ label: 'Low at point' }),
    recovered: f.text({ label: 'Recovered' }),
    longest: f.integer({ label: 'Longest time below a peak', unit: 'periods' }),
    total: pct('Total return'),
    curve: f.table({
      label: 'Drawdown history',
      max: 1000,
      columns: {
        point: f.integer({ label: 'Point' }),
        value: f.number({
          label: 'Value',
          decimals: 2,
          follows: { kind: { returns: { label: 'Value (start = 100)' } } },
        }),
        drawdown: pct('Drawdown'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'point',
    y: ['drawdown'],
    title: 'Decline from the previous peak',
  },
  compute: ({ kind, series }) => {
    let values = series;
    let base = 1;
    if (kind === 'returns') {
      check(
        series.every((r) => r <= 1000),
        'Enter returns as percentages between −99.99 and 1000.',
        'series',
      );
      values = [100];
      for (const r of series) {
        const v = values[values.length - 1] * (1 + r / 100);
        check(v > 1e-100 && v < 1e100, 'These returns compound beyond a usable range.', 'series');
        values.push(v);
      }
      base = 0;
    } else
      check(
        series.every((v) => v >= 0.0001),
        'Prices and values must be at least 0.0001.',
        'series',
      );
    let hi = 0;
    let worst = 0;
    let peak = 0;
    let trough = 0;
    let run = 0;
    let longest = 0;
    const curve = values.map((value, i) => {
      if (value >= values[hi]) {
        hi = i;
        run = 0;
      } else longest = Math.max(longest, ++run);
      const d = value / values[hi] - 1;
      if (d < worst) {
        worst = d;
        peak = hi;
        trough = i;
      }
      return { point: i + base, value, drawdown: d * 100 };
    });
    let back = -1;
    for (let i = trough + 1; i < values.length && worst < 0; i++)
      if (values[i] >= values[peak]) {
        back = i;
        break;
      }
    return {
      maxDrawdown: worst * 100,
      current: curve[curve.length - 1].drawdown,
      recoveryGain: (values[peak] / values[trough] - 1) * 100,
      peak: peak + base,
      trough: trough + base,
      recovered:
        worst === 0
          ? 'No decline'
          : back < 0
            ? 'Not yet'
            : `At point ${back + base}, ${back - trough} after the low`,
      longest,
      total: (values[values.length - 1] / values[0] - 1) * 100,
      curve,
    };
  },
  examples: [
    {
      title: 'Portfolio through a correction',
      inputs: { series: [100, 108, 115, 110, 98, 92, 97, 105, 112, 118, 121, 114, 109, 116] },
      outputs: {
        maxDrawdown: -20,
        current: -4.132231405,
        recoveryGain: 25,
        peak: 3,
        trough: 6,
        longest: 6,
        total: 16,
        recovered: 'At point 10, 4 after the low',
      },
    },
    {
      title: 'From monthly returns',
      inputs: { kind: 'returns', series: [10, -20, -10, 5] },
      outputs: {
        maxDrawdown: -28,
        current: -24.4,
        recoveryGain: 38.88888889,
        peak: 1,
        trough: 3,
        longest: 3,
        total: -16.84,
        recovered: 'Not yet',
      },
    },
    {
      title: 'Only rising',
      inputs: { series: [1, 2, 3] },
      outputs: { maxDrawdown: 0, recovered: 'No decline', longest: 0 },
    },
  ],
  refusals: [{ inputs: { series: [100, -5] }, message: 'at least' }],
});
