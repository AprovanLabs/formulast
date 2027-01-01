import { defineFormula, f } from 'formulast';
import { extra, money, pct } from '../_shared/money';

const PERIODS: Record<string, number> = {
  annually: 1,
  semiannually: 2,
  quarterly: 4,
  monthly: 12,
  biweekly: 26,
  weekly: 52,
  daily: 365,
};
const OPTIONS = {
  annually: 'Annually',
  semiannually: 'Twice a year',
  quarterly: 'Quarterly',
  monthly: 'Monthly',
  biweekly: 'Every two weeks',
  weekly: 'Weekly',
  daily: 'Daily (365)',
  continuous: 'Continuously',
};

const toEffective = (n: number, k: string) =>
  k === 'continuous' ? Math.expm1(n) : Math.expm1(PERIODS[k] * Math.log1p(n / PERIODS[k]));
const toNominal = (e: number, k: string) =>
  k === 'continuous' ? Math.log1p(e) : PERIODS[k] * Math.expm1(Math.log1p(e) / PERIODS[k]);

export default defineFormula({
  title: 'Effective interest rate',
  summary:
    'Converts between a nominal interest rate and the effective annual rate after compounding.',
  about:
    'A nominal rate, often quoted as an APR, ignores compounding within the year. The effective annual rate, called APY on deposits, includes it, so it lets you compare offers that compound on different schedules. This conversion covers compounding only. A lender’s disclosed APR can also fold in fees, which this does not separate out.',
  tags: [
    'effective interest rate',
    'apr to apy',
    'apy',
    'apr',
    'ear',
    'nominal rate',
    'compounding',
    'aer',
    'effective rate for this apr',
  ],
  equation:
    'effective = (1 + nominal ÷ m)^m − 1\nnominal = m × ((1 + effective)^(1/m) − 1)\ncontinuous: effective = e^nominal − 1',
  sources: [
    {
      title: '12 CFR Part 1030, Appendix A: Annual Percentage Yield Calculation',
      url: 'https://www.ecfr.gov/current/title-12/chapter-X/part-1030/appendix-Appendix%20A%20to%20Part%201030',
    },
  ],
  inputs: {
    given: f.choice({
      label: 'This rate is',
      default: 'nominal',
      options: { nominal: 'Nominal (APR)', effective: 'Effective (APY)' },
    }),
    rate: f.percent({
      label: 'Nominal rate (APR)',
      min: 0,
      max: 500,
      step: 0.25,
      follows: { given: { effective: { label: 'Effective rate (APY)' } } },
    }),
    compounding: f.choice({ label: 'Compounding', default: 'monthly', options: OPTIONS }),
    balance: extra('Balance', { help: 'Optional. Shows one year of interest.', max: 1e10 }),
  },
  outputs: {
    effective: pct('Effective annual rate (APY)', 3),
    nominal: pct('Nominal annual rate (APR)', 3),
    periodic: f.optional(pct('Rate per compounding period', 4)),
    gap: pct('Added by compounding', 3),
    interest: money('Interest in one year'),
    table: f.table({
      label: 'Across compounding schedules',
      columns: {
        schedule: f.text({ label: 'Compounding' }),
        apr: pct('Nominal', 3),
        apy: pct('Effective', 3),
      },
    }),
  },
  headline: { given: { effective: 'nominal' } },
  compute: ({ rate, given, compounding, balance }) => {
    const x = rate / 100;
    const pair = (k: string) =>
      given === 'nominal' ? [x, toEffective(x, k)] : [toNominal(x, k), x];
    const [n, e] = pair(compounding);
    return {
      effective: e * 100,
      nominal: n * 100,
      periodic: compounding === 'continuous' ? null : (n / PERIODS[compounding]) * 100,
      gap: (e - n) * 100,
      interest: balance * e,
      table: Object.entries(OPTIONS).map(([k, schedule]) => {
        const [a, b] = pair(k);
        return { schedule, apr: a * 100, apy: b * 100 };
      }),
    };
  },
  examples: [
    {
      title: '6% compounded monthly',
      inputs: { rate: 6, balance: 1000 },
      outputs: { effective: 6.1678, periodic: 0.5, interest: 61.6778 },
      tolerance: 0.001,
    },
    {
      title: 'Published example: 5.25% quarterly',
      inputs: { rate: 5.25, compounding: 'quarterly' },
      outputs: { effective: 5.35427 },
      tolerance: 0.00001,
    },
    {
      title: 'Published example: APY back to APR',
      inputs: { rate: 5.3543, given: 'effective', compounding: 'quarterly' },
      outputs: { nominal: 5.250032 },
      tolerance: 0.000001,
    },
    {
      title: 'Continuous compounding',
      inputs: { rate: 10, compounding: 'continuous' },
      outputs: { effective: 10.5171, periodic: null },
      tolerance: 0.001,
    },
  ],
});
