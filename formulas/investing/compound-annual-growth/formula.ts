import { defineFormula, f } from 'formulast';
import { ADVICE, money, num, pct, positive, times } from '../_shared/fields';

export default defineFormula({
  title: 'Compound annual growth rate',
  summary: 'Finds the steady yearly growth rate that takes a starting value to an ending value.',
  about:
    'The compound annual growth rate (CAGR) smooths an uneven path into one constant yearly rate. Use it to compare investments, revenue, or any other quantity measured over different lengths of time. It looks only at the two endpoints, so it hides swings along the way and is distorted by deposits or withdrawals in between.',
  tags: [
    'cagr',
    'annualized return',
    'growth rate',
    'annual return',
    'returns',
    'doubling time',
    'how fast did it grow',
  ],
  equation:
    'CAGR = (ending value ÷ starting value)^(1 ÷ years) − 1\ntotal growth = ending value ÷ starting value − 1',
  caution: ADVICE,
  inputs: {
    start: positive('Starting value'),
    end: positive('Ending value'),
    years: f.number({ label: 'Time between them', unit: 'years', min: 0.1, max: 200, step: 0.5 }),
  },
  outputs: {
    cagr: pct('Compound annual growth rate'),
    total: pct('Total growth'),
    gain: money('Change in value'),
    multiple: times('Growth multiple'),
    doubling: f.optional(num('Time to double at this rate', 1, 'years')),
    path: f.table({
      label: 'Smoothed path',
      columns: { year: num('Year', 1), value: money('Value') },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['value'], title: 'Smoothed growth path' },
  compute: ({ start, end, years }) => {
    const g = Math.log(end / start) / years;
    const steps = Math.min(100, Math.ceil(years));
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const year = (years * i) / steps;
      return { year, value: start * Math.exp(g * year) };
    });
    return {
      cagr: Math.expm1(g) * 100,
      total: (end / start - 1) * 100,
      gain: end - start,
      multiple: end / start,
      doubling: g > 0 ? Math.LN2 / g : null,
      path,
    };
  },
  examples: [
    {
      title: 'Fund over eight years',
      inputs: { start: 10000, end: 19500, years: 8 },
      outputs: { cagr: 8.706202972, total: 95, gain: 9500, multiple: 1.95, doubling: 8.303284749 },
    },
    {
      title: 'Doubled in ten years',
      inputs: { start: 1000, end: 2000, years: 10 },
      outputs: { cagr: 7.1773, doubling: 10 },
      tolerance: 0.0001,
    },
    {
      title: 'A decline',
      inputs: { start: 50000, end: 32000, years: 2.5 },
      outputs: { cagr: -16.34883579, total: -36, gain: -18000, multiple: 0.64, doubling: null },
    },
  ],
});
