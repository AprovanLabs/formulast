import { defineFormula, f } from 'formulast';
import { amount, clean, dollars, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Roth vs traditional account',
  summary:
    'Compares the after-tax value of paying tax on retirement savings now or when you withdraw it.',
  about:
    'A traditional IRA or 401(k) takes pre-tax money and taxes withdrawals. A Roth takes money already taxed and lets qualified withdrawals out tax-free. For a fair comparison both accounts start from the same pre-tax income: the traditional account receives all of it and the Roth receives what is left after today’s tax. The Roth wins when your tax rate in retirement is higher than it is now, and the two tie when the rates are equal. Contributions go in at the start of each year and the whole balance is taxed at one flat rate. The comparison ignores contribution limits, which let a Roth shelter more after-tax money, and any effect on deductions or benefits.',
  tags: [
    'roth ira',
    'traditional ira',
    'roth 401k',
    'ira',
    'pre-tax',
    'after-tax',
    'retirement',
    'roth or traditional',
    'should i choose roth',
  ],
  equation:
    'traditional = C × (1 + g) × ((1 + g)^n − 1) ÷ g × (1 − tax later)\nRoth = C × (1 − tax now) × (1 + g) × ((1 + g)^n − 1) ÷ g\nbreak-even: tax later = tax now',
  sources: [
    {
      title: 'IRS, Roth comparison chart',
      url: 'https://www.irs.gov/retirement-plans/roth-comparison-chart',
    },
    {
      title: 'IRS Publication 590-A, Contributions to Individual Retirement Arrangements',
      url: 'https://www.irs.gov/publications/p590a',
    },
  ],
  caution:
    'An estimate for planning, not tax or investment advice. Eligibility and deduction rules depend on your income.',
  inputs: {
    contribution: amount('Pre-tax income saved each year', {
      max: 1e8,
      help: 'The amount before tax. The Roth receives this less today’s tax.',
    }),
    years: f.integer({ label: 'Years until withdrawal', unit: 'years', min: 1, max: 70 }),
    growth: rate('Annual return', { min: -10, max: 20, default: 7 }),
    taxNow: rate('Tax rate now', {
      max: 90,
      step: 1,
      help: 'Your marginal rate, federal and state.',
    }),
    taxLater: rate('Tax rate in retirement', { max: 90, step: 1 }),
  },
  outputs: {
    verdict: f.text({ label: 'Better choice' }),
    difference: money('Difference after tax'),
    roth: money('Roth value'),
    traditional: money('Traditional value after tax'),
    breakEven: pct('Break-even tax rate in retirement'),
    rothDeposit: money('Roth deposit each year'),
    pretax: money('Traditional value before tax'),
    taxPaidLater: money('Tax on traditional withdrawals'),
    path: f.table({
      label: 'After-tax value by year',
      columns: {
        year: f.integer({ label: 'Years' }),
        rothValue: money('Roth'),
        traditionalValue: money('Traditional'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'year',
    y: ['rothValue', 'traditionalValue'],
    title: 'Value after tax',
  },
  compute: ({ contribution, years, growth, taxNow, taxLater }) => {
    const keepNow = 1 - taxNow / 100;
    const keepLater = 1 - taxLater / 100;
    let pretax = 0;
    const path = [];
    for (let year = 1; year <= years; year++) {
      pretax = (pretax + contribution) * (1 + growth / 100);
      path.push({ year, rothValue: pretax * keepNow, traditionalValue: pretax * keepLater });
    }
    const roth = pretax * keepNow;
    const traditional = pretax * keepLater;
    const gap = clean(roth - traditional, pretax);
    const difference = Math.abs(gap);
    return {
      verdict:
        difference < 0.005
          ? 'Both come out the same'
          : gap > 0
            ? `Roth, by ${dollars(difference)}`
            : `Traditional, by ${dollars(difference)}`,
      difference: difference < 0.005 ? 0 : difference,
      roth,
      traditional,
      breakEven: taxNow,
      rothDeposit: contribution * keepNow,
      pretax,
      taxPaidLater: pretax - traditional,
      path,
    };
  },
  examples: [
    {
      title: 'Lower tax rate in retirement',
      inputs: { contribution: 10000, years: 25, growth: 7, taxNow: 24, taxLater: 18 },
      outputs: {
        roth: 514341.17,
        traditional: 554947.06,
        pretax: 676764.7,
        difference: 40605.88,
        breakEven: 24,
        rothDeposit: 7600,
      },
      tolerance: 0.01,
    },
    {
      title: 'Same tax rate now and later',
      inputs: { contribution: 5000, years: 10, growth: 6, taxNow: 22, taxLater: 22 },
      outputs: { verdict: 'Both come out the same', roth: 54489.41, traditional: 54489.41 },
      tolerance: 0.01,
    },
    {
      title: 'One year, higher tax later',
      inputs: { contribution: 1000, years: 1, growth: 10, taxNow: 12, taxLater: 22 },
      outputs: {
        roth: 968,
        traditional: 858,
        difference: 110,
        path: [{ year: 1, rothValue: 968, traditionalValue: 858 }],
      },
    },
  ],
});
