import { check, defineFormula, f } from 'formulast';
import { amount, extra, money, pct, rate } from '../_shared/money';

/** IRS Publication 590-B, Appendix B, Table III (Uniform Lifetime), ages 72 to 120 and over. */
const TABLE = [
  27.4, 26.5, 25.5, 24.6, 23.7, 22.9, 22.0, 21.1, 20.2, 19.4, 18.5, 17.7, 16.8, 16.0, 15.2, 14.4,
  13.7, 12.9, 12.2, 11.5, 10.8, 10.1, 9.5, 8.9, 8.4, 7.8, 7.3, 6.8, 6.4, 6.0, 5.6, 5.2, 4.9, 4.6,
  4.3, 4.1, 3.9, 3.7, 3.5, 3.4, 3.3, 3.1, 3.0, 2.9, 2.8, 2.7, 2.5, 2.3, 2.0,
];

export default defineFormula({
  title: 'Required minimum distribution',
  summary:
    'Calculates this year’s required minimum distribution from an IRA or 401(k) using the IRS Uniform Lifetime table.',
  about:
    'Owners of traditional IRAs and most workplace plans must withdraw a minimum each year once they reach the starting age: 73 now, rising to 75 for people born in 1960 or later. The amount is last December 31’s balance divided by a factor for the age you reach this year. The first one can wait until April 1 of the next year; later ones are due by December 31. This table, in effect since 2022, is for account owners. If your spouse is your sole beneficiary and more than 10 years younger, or you inherited the account, enter the factor from the matching IRS table. Roth IRAs have no lifetime requirement, and some workplace plans let current employees wait.',
  tags: [
    'rmd',
    'required minimum distribution',
    'uniform lifetime table',
    'ira withdrawal',
    '401k withdrawal',
    'retirement',
    'distribution period',
    'irs table iii',
    'how much is my rmd',
  ],
  equation:
    'RMD = balance on December 31 of last year ÷ factor for your age this year\nstill to withdraw = max(0, RMD − withdrawn so far)\nexcise tax = still to withdraw × excise rate',
  sources: [
    {
      title:
        'IRS Publication 590-B, Distributions from Individual Retirement Arrangements (IRAs), Appendix B, Table III',
      url: 'https://www.irs.gov/publications/p590b',
    },
    {
      title: 'IRS, Retirement plan and IRA required minimum distributions FAQs',
      url: 'https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs',
    },
    {
      title: '26 CFR 1.401(a)(9)-9, Life expectancy and Uniform Lifetime tables',
      url: 'https://www.law.cornell.edu/cfr/text/26/1.401(a)(9)-9',
    },
    {
      title: '26 U.S.C. 401(a)(9)(C)(v), Applicable age',
      url: 'https://www.law.cornell.edu/uscode/text/26/401',
    },
  ],
  caution:
    'An estimate, not tax advice. Starting ages, inherited accounts, annuities, and workplace plans have special rules. Confirm the amount with your plan administrator or a tax adviser.',
  inputs: {
    balance: amount('Balance on December 31 of last year', {
      help: 'Add any rollover that was between accounts at year end.',
    }),
    age: f.integer({
      label: 'Age you reach this year',
      unit: 'years',
      min: 0,
      max: 130,
      help: 'Your age on your birthday in the distribution year.',
    }),
    withdrawn: extra('Already withdrawn for this year'),
    table: f.choice({
      label: 'Table',
      default: 'uniform',
      options: { uniform: 'Uniform Lifetime (most owners)', custom: 'My own factor' },
    }),
    startAge: f.choice({
      label: 'Age distributions start',
      default: 'a73',
      options: {
        a73: '73 (born 1951 to 1959)',
        a75: '75 (born 1960 or later)',
        a72: '72 or earlier (born before 1951)',
      },
      when: { table: 'uniform' },
    }),
    customFactor: f.optional(
      f.number({
        label: 'Distribution factor',
        min: 1,
        max: 100,
        step: 0.1,
        when: { table: 'custom' },
        help: 'From the Joint and Last Survivor or Single Life table in Publication 590-B.',
      }),
    ),
    monthsLeft: f.integer({
      label: 'Monthly withdrawals left this year',
      min: 1,
      max: 12,
      default: 12,
      advanced: true,
    }),
    excise: rate('Excise tax on a shortfall', { default: 25, step: 5, advanced: true }),
    reduced: rate('Excise tax if corrected in time', {
      default: 10,
      step: 5,
      advanced: true,
      help: 'In the US, generally within about two years.',
    }),
  },
  outputs: {
    rmd: money('Required minimum distribution'),
    factor: f.optional(f.number({ label: 'Distribution factor', decimals: 1 })),
    share: f.optional(pct('Share of the balance')),
    left: money('Still to withdraw'),
    monthly: money('Per remaining month'),
    penalty: money('Excise tax if the rest is missed'),
    reducedPenalty: money('Excise tax if corrected in time'),
    note: f.text({ label: 'Note' }),
  },
  compute: (i) => {
    let factor: number;
    let note =
      'Take at least this much by December 31. Extra withdrawals don’t carry over to next year.';
    if (i.table === 'custom') {
      check(i.customFactor !== null, 'Enter your distribution factor.', 'customFactor');
      factor = i.customFactor;
    } else {
      const start = { a72: 72, a73: 73, a75: 75 }[i.startAge];
      if (i.age < start) {
        return {
          rmd: 0,
          factor: null,
          share: null,
          left: 0,
          monthly: 0,
          penalty: 0,
          reducedPenalty: 0,
          note: `Nothing is required yet. Distributions start for the year you reach ${start}.`,
        };
      }
      factor = TABLE[Math.min(i.age, 120) - 72];
      if (i.age === start)
        note =
          'This is your first year, so you may wait until April 1 of next year. Next year’s amount is then also due by December 31.';
    }
    const rmd = i.balance / factor;
    const left = Math.max(0, rmd - i.withdrawn);
    if (left === 0)
      note =
        'You have met this year’s requirement. Extra withdrawals don’t carry over to next year.';
    return {
      rmd,
      factor,
      share: 100 / factor,
      left,
      monthly: left / i.monthsLeft,
      penalty: (left * i.excise) / 100,
      reducedPenalty: (left * i.reduced) / 100,
      note,
    };
  },
  examples: [
    {
      title: 'Age 75 with $500,000',
      inputs: { balance: 500000, age: 75 },
      outputs: {
        rmd: 20325.2033,
        factor: 24.6,
        share: 4.065,
        monthly: 1693.7669,
        penalty: 5081.3008,
        reducedPenalty: 2032.5203,
      },
      tolerance: 0.001,
    },
    {
      title: 'IRS Publication 590-B example',
      inputs: { balance: 100000, age: 75 },
      outputs: { rmd: 4065, factor: 24.6 },
      tolerance: 0.5,
    },
    {
      title: 'Partly withdrawn, three months left',
      inputs: { balance: 820000, age: 82, withdrawn: 15000, monthsLeft: 3 },
      outputs: {
        rmd: 44324.3243,
        factor: 18.5,
        left: 29324.3243,
        monthly: 9774.7748,
        penalty: 7331.0811,
      },
      tolerance: 0.001,
    },
    {
      title: 'Born in 1960, not yet 75',
      inputs: { balance: 400000, age: 74, startAge: 'a75' },
      outputs: { rmd: 0, factor: null, left: 0 },
    },
    {
      title: 'Requirement already met',
      inputs: { balance: 300000, age: 90, withdrawn: 30000, startAge: 'a72' },
      outputs: { rmd: 24590.1639, factor: 12.2, left: 0, penalty: 0 },
      tolerance: 0.001,
    },
    {
      title: 'Age 120 or older',
      inputs: { balance: 60000, age: 121 },
      outputs: { rmd: 30000, factor: 2, share: 50 },
    },
    {
      title: 'IRS example with a much younger spouse',
      inputs: { balance: 100000, age: 75, table: 'custom', customFactor: 25.3 },
      outputs: { rmd: 3953, factor: 25.3 },
      tolerance: 0.5,
    },
  ],
  refusals: [
    { inputs: { balance: 100000, age: 75, table: 'custom' }, message: 'distribution factor' },
  ],
});
