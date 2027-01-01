import { check, defineFormula, f } from 'formulast';
import {
  amount,
  duration,
  LENDER,
  loanRate,
  money,
  payment,
  remaining,
  term,
} from '../_shared/money';

export default defineFormula({
  title: 'Mortgage points',
  summary: 'Weighs the upfront cost of discount points against the lower payments they buy.',
  about:
    'One discount point costs 1% of the loan and lowers the interest rate by an amount the lender sets, often around a quarter of a percentage point. Points pay off only if you keep the loan past the break-even month. The simple break-even counts payment savings alone. The net benefit also credits the slightly smaller balance left on the lower-rate loan. How much each point lowers the rate varies by lender and by day.',
  tags: [
    'mortgage points',
    'discount points',
    'buydown',
    'rate buydown',
    'mortgage',
    'break even',
    'closing costs',
    'are mortgage points worth buying',
  ],
  equation:
    'cost = loan × points ÷ 100\nbreak-even months = cost ÷ monthly saving\nnet benefit = saving × months + (balance without − balance with) − cost',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, How should I use lender credits and points?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/how-should-i-use-lender-credits-and-points-also-called-discount-points-en-136/',
    },
  ],
  caution: LENDER,
  inputs: {
    loan: amount('Loan amount'),
    baseRate: loanRate('Rate without points'),
    points: f.number({
      label: 'Points bought',
      unit: 'points',
      min: 0.125,
      max: 10,
      step: 0.125,
      default: 1,
    }),
    lowerRate: loanRate('Rate with points'),
    years: term(),
    stay: f.integer({
      label: 'Years you expect to keep the loan',
      unit: 'years',
      min: 1,
      max: 40,
      default: 7,
    }),
  },
  outputs: {
    breakEven: f.text({ label: 'Break-even' }),
    months: f.number({ label: 'Months to break even', unit: 'months', decimals: 1 }),
    cost: money('Cost of points'),
    saving: money('Monthly saving'),
    basePayment: money('Payment without points'),
    lowerPayment: money('Payment with points'),
    benefit: money('Net benefit over your stay'),
    lifetime: money('Net benefit over the full term'),
    path: f.table({
      label: 'Net benefit by year',
      columns: { year: f.integer({ label: 'Year' }), net: money('Net benefit') },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['net'],
    title: 'Net benefit of buying points',
  },
  compute: ({ loan, baseRate, points, lowerRate, years, stay }) => {
    check(
      lowerRate < baseRate,
      'The rate with points must be lower than the rate without them.',
      'lowerRate',
    );
    const n = years * 12;
    const r0 = baseRate / 1200;
    const r1 = lowerRate / 1200;
    const p0 = payment(loan, r0, n);
    const p1 = payment(loan, r1, n);
    const cost = (loan * points) / 100;
    const saving = p0 - p1;
    check(saving > loan * 1e-12, 'These rates are too close together to compare.', 'lowerRate');
    const months = cost / saving;
    const net = (k: number) => {
      const m = Math.min(k, n);
      return saving * m + remaining(loan, r0, n, m) - remaining(loan, r1, n, m) - cost;
    };
    const path = [];
    for (let year = 0; year <= years; year++) path.push({ year, net: net(year * 12) });
    return {
      breakEven: months > n ? 'Not within the loan term' : duration(Math.ceil(months - 1e-9)),
      months,
      cost,
      saving,
      basePayment: p0,
      lowerPayment: p1,
      benefit: net(stay * 12),
      lifetime: net(n),
      path,
    };
  },
  examples: [
    {
      title: 'One point for a quarter percent',
      inputs: { loan: 400000, baseRate: 6.75, lowerRate: 6.5 },
      outputs: {
        cost: 4000,
        saving: 66.1203,
        months: 60.4958,
        benefit: 3039.0187,
        lifetime: 19803.3052,
      },
      tolerance: 0.01,
    },
    {
      title: 'CFPB example: 0.375 points',
      inputs: { loan: 180000, baseRate: 5, points: 0.375, lowerRate: 4.875 },
      outputs: { cost: 675, saving: 14 },
      tolerance: 0.5,
    },
    {
      title: 'Too costly to recover',
      inputs: { loan: 200000, baseRate: 6, points: 5, lowerRate: 5.95, years: 15 },
      outputs: { breakEven: 'Not within the loan term' },
    },
  ],
  refusals: [{ inputs: { loan: 100000, baseRate: 6, lowerRate: 6.5 }, message: 'must be lower' }],
});
