import { check, defineFormula, f, sum } from 'formulast';
import { amount, extra, money, num, pct } from '../_shared/common';

const rate = (label: string, d: number, help?: string) =>
  f.percent({ label, help, min: 0, max: 100, default: d });

export default defineFormula({
  title: 'Employer cost',
  summary:
    'Adds payroll taxes, benefits, and overhead to wages to find the fully loaded cost of an employee.',
  about:
    'The labor burden rate is everything paid on top of wages as a share of wages. The default tax rates are the US employer share: 6.2% Social Security up to the 2027 wage base of $192,300, 1.45% Medicare, and 0.6% federal unemployment on the first $7,000. State unemployment rates and wage bases vary widely, so enter your own. Taxes and contributions here apply to gross wages including bonus. Cost per hour worked spreads the total over paid hours less paid leave and holidays, which is the figure to price work from.',
  tags: [
    'fully loaded cost',
    'labor burden',
    'burden rate',
    'cost of an employee',
    'payroll taxes',
    'total compensation',
    'compensation',
    'what does an employee cost',
  ],
  equation:
    'tax = rate × min(wages, wage base)\ntotal = wages + taxes + benefits + overhead\nburden rate = (total − wages) ÷ wages\ncost per hour worked = total ÷ (paid hours − paid leave)',
  sources: [
    {
      title: 'IRS, Publication 15 (Circular E), Employer’s Tax Guide',
      url: 'https://www.irs.gov/publications/p15',
    },
    {
      title: 'Social Security Administration, Contribution and Benefit Base',
      url: 'https://www.ssa.gov/oact/cola/cbb.html',
    },
  ],
  caution:
    'An estimate for budgeting. Actual payroll taxes depend on location, employer history, and pre-tax deductions.',
  chart: {
    type: 'bar',
    table: 'breakdown',
    x: 'item',
    y: ['yearly'],
    title: 'Costs on top of wages',
  },
  inputs: {
    basis: f.choice({
      label: 'Pay basis',
      options: { salary: 'Salary', hourly: 'Hourly' },
      default: 'salary',
    }),
    salary: f.optional(amount('Annual salary', { min: 1, max: 1e8, when: { basis: 'salary' } })),
    hourly: f.optional(amount('Hourly wage', { min: 0.01, max: 1e5, when: { basis: 'hourly' } })),
    bonus: extra('Annual bonus', { max: 1e8 }),
    weekly: f.number({ label: 'Paid hours per week', unit: 'h', min: 1, max: 100, default: 40 }),
    leave: f.optional(
      f.number({
        label: 'Paid leave and holidays per year',
        help: 'Leave blank for four of this employee’s working weeks, which is 160 hours at 40 a week.',
        unit: 'h',
        min: 0,
        max: 5000,
      }),
    ),
    health: extra('Health and other insurance per month', { max: 1e6 }),
    retirement: rate('Retirement contribution', 0),
    comp: rate(
      'Workers’ compensation',
      1,
      'Often quoted per $100 of payroll, which is the same as a percent.',
    ),
    overhead: extra('Other costs per year', {
      max: 1e8,
      help: 'Equipment, software, training, and space.',
    }),
    stateRate: rate('State unemployment rate', 2.7),
    stateBase: amount('State unemployment wage base', { max: 1e8, default: 7000 }),
    ssRate: f.percent({
      label: 'Social Security rate',
      min: 0,
      max: 100,
      default: 6.2,
      advanced: true,
    }),
    ssBase: amount('Social Security wage base', { max: 1e8, default: 192300, advanced: true }),
    medRate: f.percent({ label: 'Medicare rate', min: 0, max: 100, default: 1.45, advanced: true }),
    futaRate: f.percent({
      label: 'Federal unemployment rate',
      min: 0,
      max: 100,
      default: 0.6,
      advanced: true,
    }),
    futaBase: amount('Federal unemployment wage base', { max: 1e8, default: 7000, advanced: true }),
  },
  outputs: {
    total: money('Total annual cost'),
    burden: pct('Labor burden rate'),
    multiplier: f.number({ label: 'Cost multiplier', decimals: 2 }),
    monthly: money('Monthly cost'),
    perHour: money('Cost per hour worked'),
    perPaid: money('Cost per paid hour'),
    leaveHours: num('Paid leave and holidays counted', 0, 'h'),
    wages: money('Gross wages'),
    taxes: money('Payroll taxes'),
    benefits: money('Benefits and insurance'),
    breakdown: f.table({
      label: 'Costs on top of wages',
      columns: {
        item: f.text({ label: 'Item' }),
        yearly: money('Per year'),
        share: pct('Share of wages'),
      },
    }),
  },
  compute: (i) => {
    const paid = i.weekly * 52;
    const leave = i.leave ?? i.weekly * 4;
    check(leave < paid, 'Paid leave must be less than paid hours for the year.', 'leave');
    let base: number;
    if (i.basis === 'salary') {
      check(i.salary !== null, 'Enter the annual salary.', 'salary');
      base = i.salary;
    } else {
      check(i.hourly !== null, 'Enter the hourly wage.', 'hourly');
      base = i.hourly * paid;
    }
    const wages = base + i.bonus;
    const on = (r: number, cap = wages) => (Math.min(wages, cap) * r) / 100;
    const tax: [string, number][] = [
      ['Social Security', on(i.ssRate, i.ssBase)],
      ['Medicare', on(i.medRate)],
      ['Federal unemployment', on(i.futaRate, i.futaBase)],
      ['State unemployment', on(i.stateRate, i.stateBase)],
    ];
    const ben: [string, number][] = [
      ['Insurance', i.health * 12],
      ['Retirement', on(i.retirement)],
      ['Workers’ compensation', on(i.comp)],
    ];
    const taxes = sum(tax.map((t) => t[1]));
    const benefits = sum(ben.map((t) => t[1]));
    const added = taxes + benefits + i.overhead;
    const total = wages + added;
    return {
      total,
      burden: (added / wages) * 100,
      multiplier: total / wages,
      monthly: total / 12,
      perHour: total / (paid - leave),
      leaveHours: leave,
      perPaid: total / paid,
      wages,
      taxes,
      benefits,
      breakdown: [...tax, ...ben, ['Other', i.overhead] as [string, number]]
        .filter((t) => t[1] > 0)
        .map(([item, yearly]) => ({ item, yearly, share: (yearly / wages) * 100 })),
    };
  },
  examples: [
    {
      title: 'Salaried employee at $70,000',
      inputs: { salary: 70000, health: 650, retirement: 4, overhead: 3000 },
      // 4340 + 1015 + 42 + 189 = 5586; 7800 + 2800 + 700 = 11300
      outputs: {
        total: 89886,
        taxes: 5586,
        benefits: 11300,
        burden: 28.408571,
        monthly: 7490.5,
        perHour: 46.815625,
      },
    },
    {
      title: 'Hourly employee',
      inputs: { basis: 'hourly', hourly: 25, leave: 80, comp: 3, stateRate: 3.4, stateBase: 12000 },
      // 3224 + 754 + 42 + 408 = 4428; 1560
      outputs: { wages: 52000, taxes: 4428, total: 57988, perHour: 28.994 },
    },
    {
      title: 'Part-time at 10 hours a week',
      inputs: { basis: 'hourly', hourly: 15, weekly: 10 },
      // 483.6 + 113.1 + 42 + 189 + 78 = 905.7; 8705.7 over 520 − 40 hours.
      outputs: { total: 8705.7, leaveHours: 40, perHour: 18.136875 },
    },
    {
      title: 'Pay above the Social Security cap',
      inputs: { salary: 220000, bonus: 30000, comp: 0 },
      // 11922.6 + 3625 + 42 + 189
      outputs: { wages: 250000, taxes: 15778.6, total: 265778.6 },
    },
  ],
  refusals: [{ inputs: {}, message: 'annual salary' }],
});
