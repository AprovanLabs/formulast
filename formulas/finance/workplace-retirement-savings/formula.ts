import { check, defineFormula, f } from 'formulast';
import { amount, clean, extra, money, rate } from '../_shared/money';
import { maybe } from '../_shared/payoff';

const share = (label: string, def: number, help?: string, advanced?: boolean) =>
  rate(label, { default: def, step: 0.5, help, advanced });

export default defineFormula({
  title: 'Retirement savings with employer match',
  summary:
    'Projects a 401(k) or similar workplace account from your contributions, employer match, and raises.',
  about:
    'Use this for a 401(k), 403(b), 457(b), or any plan where an employer matches part of what you save. Enter the match as one or two tiers. A common design matches 100% of the first 3% of pay and 50% of the next 2%, so enter 3% at 100% and then 5% at 50%. Your own contributions stop at the yearly limit, and the match applies only to what you actually put in. Contributions arrive monthly and grow at a steady return. The limit and salary change once a year. Vesting schedules, catch-up contributions, and taxes are left out.',
  tags: [
    '401k',
    '401(k)',
    'employer match',
    'retirement savings',
    '403b',
    'tsp',
    '457b',
    'retirement',
    'how much will my 401k be worth',
  ],
  equation:
    'you = min(salary × contribution rate, yearly limit)\nmatch = salary × [match₁ × min(c, tier₁) + match₂ × max(0, min(c, tier₂) − tier₁)]\nc = your contribution ÷ salary\neach month: balance = balance × (1 + return)^(1/12) + (you + employer) ÷ 12',
  sources: [
    {
      title: 'IRS, 401(k) plan overview',
      url: 'https://www.irs.gov/retirement-plans/plan-sponsor/401k-plan-overview',
    },
    {
      title: 'IRS, COLA increases for dollar limitations on benefits and contributions',
      url: 'https://www.irs.gov/retirement-plans/cola-increases-for-dollar-limitations-on-benefits-and-contributions',
    },
  ],
  caution:
    'A projection at a steady return, not investment advice. Real returns vary, and your plan’s rules decide the match.',
  inputs: {
    age: f.integer({ label: 'Current age', min: 16, max: 90 }),
    retireAge: f.integer({ label: 'Retirement age', min: 17, max: 100, default: 65 }),
    salary: amount('Annual salary', { max: 1e8 }),
    balance: extra('Current balance', { max: 1e9 }),
    contribution: share('Your contribution, share of pay', 6),
    matchRate: rate('Employer match', {
      max: 500,
      step: 5,
      default: 50,
      help: 'What the employer adds per dollar you contribute. 50% means 50 cents per dollar.',
    }),
    matchUpTo: share('Matched up to, share of pay', 6),
    secondRate: rate('Second tier match', {
      max: 500,
      step: 5,
      default: 0,
      advanced: true,
      help: 'For plans that match at a lower rate above the first tier.',
    }),
    secondUpTo: share(
      'Second tier up to, share of pay',
      0,
      'Where the second tier ends, counted from the first dollar of pay.',
      true,
    ),
    other: share(
      'Other employer contribution',
      0,
      'Share of pay the employer adds whether or not you contribute.',
      true,
    ),
    growth: rate('Annual return', { min: -10, max: 20, default: 7 }),
    raise: rate('Annual raise', { max: 20, default: 3 }),
    stepUp: rate('Yearly increase in your rate', {
      max: 10,
      step: 0.5,
      default: 0,
      advanced: true,
      help: 'Percentage points added to your contribution rate each year.',
    }),
    limit: f.money({
      label: 'Yearly limit on your contributions',
      min: 0,
      max: 1e8,
      default: 24500,
      advanced: true,
      help: 'The US 401(k) limit was $24,500 in 2026. Add any catch-up amount you qualify for.',
    }),
    limitGrowth: rate('Yearly growth of the limit', { max: 10, default: 2.5, advanced: true }),
    inflation: rate('Inflation', { max: 20, default: 2.5, advanced: true }),
  },
  outputs: {
    final: money('Balance at retirement'),
    today: money('In today’s dollars'),
    yours: money('Your contributions'),
    employer: money('Employer contributions'),
    earnings: money('Investment growth'),
    firstYear: money('Employer adds in the first year'),
    missed: maybe(
      'Match missed in the first year',
      'What raising your contribution to the end of the match would add.',
    ),
    path: f.table({
      label: 'Year by year',
      columns: {
        atAge: f.integer({ label: 'Age' }),
        value: money('Balance'),
        paidIn: money('Total put in'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'atAge',
    y: ['value', 'paidIn'],
    title: 'Balance by age',
  },
  compute: (i) => {
    check(i.retireAge > i.age, 'Retirement age must be above your current age.', 'retireAge');
    check(
      i.secondRate === 0 || i.secondUpTo > i.matchUpTo,
      'The second tier must end above the first tier.',
      'secondUpTo',
    );
    const t1 = i.matchUpTo / 100;
    const t2 = i.secondRate > 0 ? i.secondUpTo / 100 : t1;
    const match = (c: number) =>
      (i.matchRate / 100) * Math.min(c, t1) +
      (i.secondRate / 100) * Math.max(0, Math.min(c, t2) - t1);
    const full = i.matchRate > 0 || i.secondRate > 0 ? t2 : 0;
    const monthly = (1 + i.growth / 100) ** (1 / 12);

    let value = i.balance;
    let yours = 0;
    let employer = 0;
    let firstYear = 0;
    let missed = 0;
    const path = [{ atAge: i.age, value, paidIn: value }];
    const years = i.retireAge - i.age;
    for (let y = 0; y < years; y++) {
      const salary = i.salary * (1 + i.raise / 100) ** y;
      const cap = i.limit * (1 + i.limitGrowth / 100) ** y;
      const want = Math.min(1, (i.contribution + i.stepUp * y) / 100);
      const mine = Math.min(salary * want, cap);
      const matched = salary * match(mine / salary);
      const theirs = matched + (salary * i.other) / 100;
      if (y === 0) {
        firstYear = theirs;
        missed = clean(salary * match(Math.min(full, cap / salary)) - matched, salary);
      }
      for (let m = 0; m < 12; m++) value = value * monthly + (mine + theirs) / 12;
      yours += mine;
      employer += theirs;
      path.push({ atAge: i.age + y + 1, value, paidIn: i.balance + yours + employer });
    }
    return {
      final: value,
      today: value / (1 + i.inflation / 100) ** years,
      yours,
      employer,
      earnings: clean(value - i.balance - yours - employer, value),
      firstYear,
      missed: missed > 0 ? missed : null,
      path,
    };
  },
  examples: [
    {
      title: 'Two-tier safe harbor match',
      inputs: {
        age: 35,
        retireAge: 65,
        salary: 80000,
        balance: 40000,
        contribution: 6,
        matchRate: 100,
        matchUpTo: 3,
        secondRate: 50,
        secondUpTo: 5,
      },
      outputs: { final: 1374352.68, yours: 228362.0, employer: 152241.33, firstYear: 3200 },
      tolerance: 0.01,
    },
    {
      title: 'Capped at the 2026 limit, no growth',
      inputs: {
        age: 50,
        retireAge: 52,
        salary: 300000,
        contribution: 10,
        other: 3,
        growth: 0,
        raise: 0,
        limit: 24500,
        limitGrowth: 0,
        inflation: 0,
      },
      outputs: { final: 85000, today: 85000, yours: 49000, employer: 36000, earnings: 0 },
    },
    {
      title: 'Raising contributions 1 point a year',
      inputs: {
        age: 60,
        retireAge: 63,
        salary: 60000,
        balance: 10000,
        contribution: 4,
        matchRate: 100,
        matchUpTo: 4,
        growth: 5,
        raise: 0,
        stepUp: 1,
      },
      outputs: { final: 28923.538, yours: 9000, employer: 7200, missed: null },
      tolerance: 0.01,
    },
    {
      title: 'Leaving part of the match unused',
      inputs: { age: 30, retireAge: 31, salary: 50000, contribution: 2, growth: 0 },
      outputs: { firstYear: 500, missed: 1000, final: 1500 },
    },
  ],
  refusals: [
    { inputs: { age: 66, salary: 50000 }, message: 'above your current age' },
    {
      inputs: { age: 30, salary: 50000, secondRate: 50, secondUpTo: 4 },
      message: 'second tier',
    },
  ],
});
