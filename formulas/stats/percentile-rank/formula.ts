import { check, defineFormula, f } from 'formulast';
import { out, sample, value } from '../_shared/common';
import { depend, maybe, nist, scipy } from '../_shared/inference';

type Method = 'linear' | 'exclusive' | 'nearest' | 'averaged';

/** Value at fraction p of sorted data. */
function at(s: number[], p: number, method: Method): number {
  const n = s.length;
  if (method === 'nearest') return s[Math.min(n, Math.max(1, Math.ceil(n * p - 1e-9))) - 1];
  if (method === 'averaged') {
    const h = n * p;
    const j = Math.floor(h + 1e-9);
    if (j < 1) return s[0];
    if (j >= n) return s[n - 1];
    return h - j > 1e-9 ? s[j] : (s[j - 1] + s[j]) / 2;
  }
  const h = method === 'linear' ? (n - 1) * p : (n + 1) * p - 1;
  if (h <= 0) return s[0];
  if (h >= n - 1) return s[n - 1];
  const i = Math.floor(h);
  return s[i] + (s[i + 1] - s[i]) * (h - i);
}

export default defineFormula({
  title: 'Percentile and rank',
  summary: 'Finds the value at any percentile of a data set, or the percentile rank of one value.',
  about:
    'A percentile is the value below which a given share of the data falls. Methods differ in how they fill gaps between observations: the inclusive method matches the default in spreadsheets, R, and NumPy, the exclusive method matches PERCENTILE.EXC (held at the minimum or maximum beyond its range), nearest rank always returns an observed value, and the averaged inverse CDF matches SAS’s default. Percentile rank places one value within the data. By default it counts half of any ties, the usual textbook definition; other conventions count only lower values or all values at or below it.',
  tags: [
    'percentile',
    'percentile rank',
    'quantile',
    'p90',
    'p99',
    'quartile',
    'rank',
    'what percentile am i in',
  ],
  equation:
    'inclusive: position = 1 + (n − 1)p\nexclusive: position = (n + 1)p\nnearest rank: position = ⌈np⌉\npercentile rank = 100 × (below + ½ ties) ÷ n',
  sources: [
    nist('7.2.6.2 Percentiles', 'prc/section2/prc262'),
    {
      title:
        'R. J. Hyndman and Y. Fan, Sample quantiles in statistical packages, The American Statistician 50 (1996)',
      url: 'https://doi.org/10.1080/00031305.1996.10473566',
    },
    scipy('percentileofscore'),
  ],
  inputs: {
    values: sample('Data'),
    find: f.choice({
      label: 'Find',
      default: 'value',
      options: { value: 'Value at a percentile', rank: 'Rank of a value' },
    }),
    percentile: f.percent({
      label: 'Percentile',
      min: 0,
      max: 100,
      default: 90,
      when: { find: 'value' },
    }),
    score: f.optional(depend(value('Value to rank'), { when: { find: 'rank' } })),
    method: f.choice({
      label: 'Percentile method',
      default: 'linear',
      advanced: true,
      options: {
        linear: 'Inclusive (spreadsheet default)',
        exclusive: 'Exclusive',
        nearest: 'Nearest rank',
        averaged: 'Inverse empirical CDF, averaged',
      },
    }),
    ties: f.choice({
      label: 'Rank convention',
      default: 'mean',
      advanced: true,
      when: { find: 'rank' },
      options: {
        mean: 'Below plus half of ties',
        strict: 'Strictly below',
        weak: 'At or below',
      },
    }),
  },
  outputs: {
    result: maybe('Value at the percentile'),
    rank: f.optional(f.percent({ label: 'Percentile rank' })),
    below: f.optional(f.integer({ label: 'Values below' })),
    equal: f.optional(f.integer({ label: 'Values equal' })),
    above: f.optional(f.integer({ label: 'Values above' })),
    position: maybe('Rank from the lowest', 'Ties share their average rank.'),
    count: f.integer({ label: 'Count' }),
    table: f.table({
      label: 'Common percentiles',
      columns: { percentile: f.percent({ label: 'Percentile' }), value: out('Value') },
    }),
  },
  headline: { find: { rank: 'rank' } },
  compute: ({ values, find, percentile, score, method, ties }) => {
    const s = values.sort((a, b) => a - b);
    const n = s.length;
    const table = [5, 10, 25, 50, 75, 90, 95, 99].map((q) => ({
      percentile: q,
      value: at(s, q / 100, method),
    }));
    if (find === 'value')
      return {
        result: at(s, percentile / 100, method),
        rank: null,
        below: null,
        equal: null,
        above: null,
        position: null,
        count: n,
        table,
      };
    check(score !== null, 'Enter the value to rank.', 'score');
    let below = 0;
    let equal = 0;
    for (const v of s) {
      if (v < score) below++;
      else if (v === score) equal++;
    }
    const w = ties === 'mean' ? 0.5 : ties === 'strict' ? 0 : 1;
    return {
      result: null,
      rank: (100 * (below + w * equal)) / n,
      below,
      equal,
      above: n - below - equal,
      position: equal ? below + (equal + 1) / 2 : null,
      count: n,
      table,
    };
  },
  examples: [
    {
      title: '90th percentile of response times',
      inputs: { values: [120, 135, 150, 160, 180, 200, 210, 250, 300, 420, 610, 145] },
      outputs: { result: 408, count: 12 },
    },
    {
      title: 'Exclusive method',
      inputs: { values: [15, 20, 35, 40, 50], percentile: 40, method: 'exclusive' },
      outputs: { result: 26 },
    },
    {
      title: 'Nearest rank',
      inputs: { values: [15, 20, 35, 40, 50], percentile: 30, method: 'nearest' },
      outputs: { result: 20 },
    },
    {
      title: 'Averaged inverse CDF',
      inputs: { values: [15, 20, 35, 40, 50, 60], percentile: 50, method: 'averaged' },
      outputs: { result: 37.5 },
    },
    {
      title: 'Rank of a test score',
      inputs: { values: [55, 62, 70, 70, 74, 81, 85, 88, 90, 97], find: 'rank', score: 70 },
      outputs: { rank: 30, below: 2, equal: 2, position: 3.5 },
    },
    {
      title: 'Share at or below',
      inputs: {
        values: [55, 62, 70, 70, 74, 81, 85, 88, 90, 97],
        find: 'rank',
        score: 70,
        ties: 'weak',
      },
      outputs: { rank: 40 },
    },
  ],
  refusals: [{ inputs: { values: [1, 2], find: 'rank' }, message: 'value to rank' }],
});
