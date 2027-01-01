import { check, defineFormula, f } from 'formulast';
import { figure } from '../_shared/valuation-risk';

export default defineFormula({
  title: 'Relative strength index',
  summary:
    'Computes Wilder’s relative strength index over a series of closing prices and charts it against 30 and 70.',
  about:
    'The relative strength index (RSI) compares the size of recent gains with recent losses on a scale from 0 to 100. Wilder’s method starts with simple averages over the first stretch of changes and then smooths each new change into them. Readings above 70 are traditionally called overbought and below 30 oversold, though RSI can stay in either zone for a long time in a strong trend. You need one more price than the period length. Early readings depend on where the series starts, so give a long history, ideally 250 prices or more, to match charting platforms. If prices have not moved at all, RSI is shown as 50.',
  tags: [
    'rsi',
    'wilder rsi',
    'overbought',
    'oversold',
    'momentum',
    'technical analysis',
    'oscillator',
    'trading',
    'is this stock overbought',
  ],
  equation:
    'first averages = sum of gains (or losses) over n changes ÷ n\nlater averages = (previous average × (n − 1) + latest) ÷ n\nRS = average gain ÷ average loss\nRSI = 100 − 100 ÷ (1 + RS)',
  sources: [
    { title: 'J. Welles Wilder Jr., New Concepts in Technical Trading Systems (1978)' },
    {
      title: 'StockCharts ChartSchool, Relative Strength Index (RSI)',
      url: 'https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/relative-strength-index-rsi',
    },
  ],
  caution:
    'RSI describes past price moves and does not predict future ones. It is for education only and is not investment advice.',
  inputs: {
    prices: f.list({
      label: 'Closing prices, oldest first',
      help: 'Separate with commas or spaces, without thousands separators.',
      of: f.number({ label: 'Price', min: 0, max: 1e12 }),
      min: 3,
      max: 1000,
    }),
    period: f.integer({ label: 'Period', unit: 'periods', min: 2, max: 200, default: 14 }),
  },
  outputs: {
    rsi: figure('Latest RSI', 2),
    zone: f.text({ label: 'Zone' }),
    gain: figure('Average gain'),
    loss: figure('Average loss'),
    highest: figure('Highest RSI', 2),
    lowest: figure('Lowest RSI', 2),
    above: f.integer({ label: 'Readings above 70' }),
    below: f.integer({ label: 'Readings below 30' }),
    history: f.table({
      label: 'History',
      max: 1000,
      columns: {
        point: f.integer({ label: 'Point' }),
        price: figure('Price'),
        index: figure('RSI', 2),
        upper: f.integer({ label: 'Overbought 70' }),
        lower: f.integer({ label: 'Oversold 30' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'history',
    x: 'point',
    y: ['index', 'upper', 'lower'],
    title: 'RSI over time',
  },
  compute: ({ prices, period: n }) => {
    check(
      prices.length > n,
      `A ${n}-period RSI needs at least ${n + 1} prices. Add more or shorten the period.`,
      'prices',
    );
    let gain = 0;
    let loss = 0;
    for (let k = 1; k <= n; k++) {
      const c = prices[k] - prices[k - 1];
      if (c > 0) gain += c;
      else loss -= c;
    }
    gain /= n;
    loss /= n;
    const history = [];
    let highest = 0;
    let lowest = 100;
    let above = 0;
    let below = 0;
    for (let k = n; k < prices.length; k++) {
      if (k > n) {
        const c = prices[k] - prices[k - 1];
        gain = (gain * (n - 1) + Math.max(c, 0)) / n;
        loss = (loss * (n - 1) + Math.max(-c, 0)) / n;
      }
      const index = gain + loss === 0 ? 50 : (100 * gain) / (gain + loss);
      highest = Math.max(highest, index);
      lowest = Math.min(lowest, index);
      if (index > 70) above++;
      if (index < 30) below++;
      history.push({ point: k + 1, price: prices[k], index, upper: 70, lower: 30 });
    }
    const rsi = history[history.length - 1].index;
    return {
      rsi,
      zone:
        rsi > 70
          ? 'Overbought (above 70)'
          : rsi < 30
            ? 'Oversold (below 30)'
            : 'Neutral (30 to 70)',
      gain,
      loss,
      highest,
      lowest,
      above,
      below,
      history,
    };
  },
  examples: [
    {
      title: 'Rally, sell-off, and recovery',
      inputs: {
        prices: [
          100.0, 100.22, 101.43, 101.69, 101.83, 101.17, 101.44, 103.44, 104.54, 106.44, 107.31,
          108.37, 109.16, 107.54, 109.2, 110.41, 111.61, 107.81, 103.94, 101.18, 98.97, 97.77,
          96.11, 95.19, 92.76, 91.56, 90.47, 88.01, 88.64, 87.76, 87.72, 87.51, 87.15, 87.3, 87.76,
          89.18, 90.1, 90.12, 89.48, 89.4, 91.59, 91.14, 92.06, 93.21, 91.87,
        ],
      },
      outputs: {
        rsi: 47.72204005,
        zone: 'Neutral (30 to 70)',
        gain: 0.4822288131,
        loss: 0.5282661544,
        highest: 86.14385478,
        lowest: 24.62078601,
        above: 3,
        below: 10,
      },
    },
    {
      title: 'Three-period RSI by hand',
      inputs: { prices: [10, 12, 11, 13, 12, 15], period: 3 },
      outputs: {
        rsi: 81.13207547,
        gain: 1.592592593,
        loss: 0.3703703704,
        history: [
          { point: 4, index: 80, upper: 70, lower: 30 },
          { point: 5, index: 61.53846154 },
          { point: 6, index: 81.13207547 },
        ],
      },
    },
    {
      title: 'Steady decline',
      inputs: { prices: [50, 49, 49.5, 47, 46, 46.5, 44, 43], period: 4 },
      outputs: {
        rsi: 9.347181009,
        zone: 'Oversold (below 30)',
        highest: 20.58823529,
        below: 4,
      },
    },
    {
      title: 'Only gains',
      inputs: { prices: [10, 11, 12, 13], period: 3 },
      outputs: { rsi: 100, gain: 1, loss: 0 },
    },
  ],
  refusals: [{ inputs: { prices: [10, 11, 12, 13] }, message: 'at least 15 prices' }],
});
