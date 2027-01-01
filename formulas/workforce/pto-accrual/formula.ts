import { check, defineFormula, f } from 'formulast';
import { EMPLOYMENT, num, pct } from '../_shared/common';

const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
const h = (label: string, d = 2) => num(label, d, 'h');

export default defineFormula({
  title: 'PTO accrual',
  summary:
    'Works out paid time off earned per pay period or per hour worked and projects the balance ahead.',
  about:
    'Salaried plans usually grant a yearly allowance spread evenly over pay periods. Hourly plans grant time for each hour worked, such as one hour per 30. The projection adds each period’s accrual and then takes planned time off in the period you name. With a balance cap, accrual stops at the cap and resumes once time is used. The balance never goes below zero; any shortfall is reported. Semimonthly and monthly periods are treated as equal shares of a year.',
  tags: [
    'pto',
    'paid time off',
    'vacation accrual',
    'sick leave accrual',
    'leave balance',
    'accrual rate',
    'how much pto will i have',
  ],
  equation:
    'per period = yearly allowance ÷ periods per year\nor per period = hours worked per period × hours earned ÷ hours per award\nbalance = min(cap, balance + accrual) − time taken',
  caution: EMPLOYMENT,
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'period',
    y: ['balance'],
    title: 'Projected balance',
  },
  inputs: {
    method: f.choice({
      label: 'Accrual basis',
      options: { annual: 'Yearly allowance', hourly: 'Per hours worked' },
      default: 'annual',
    }),
    allowance: f.number({
      label: 'Yearly allowance',
      unit: 'h',
      help: '15 eight-hour days is 120 hours.',
      min: 0,
      max: 2000,
      default: 120,
      when: { method: 'annual' },
    }),
    earned: f.number({
      label: 'Hours earned',
      unit: 'h',
      min: 0.01,
      max: 100,
      default: 1,
      when: { method: 'hourly' },
    }),
    per: f.number({
      label: 'For every',
      unit: 'h worked',
      min: 1,
      max: 2000,
      default: 30,
      when: { method: 'hourly' },
    }),
    weekly: f.number({ label: 'Hours worked per week', unit: 'h', min: 1, max: 100, default: 40 }),
    frequency: f.choice({
      label: 'Pay frequency',
      options: {
        weekly: 'Weekly',
        biweekly: 'Every two weeks',
        semimonthly: 'Twice a month',
        monthly: 'Monthly',
      },
      default: 'biweekly',
    }),
    balance: f.number({ label: 'Current balance', unit: 'h', min: 0, max: 5000, default: 0 }),
    ahead: f.integer({ label: 'Pay periods to project', min: 1, max: 104, default: 26 }),
    planned: f.number({ label: 'Planned time off', unit: 'h', min: 0, max: 5000, default: 0 }),
    plannedAt: f.integer({
      label: 'Taken in period',
      help: 'Counted from the next pay period, which is 1.',
      min: 1,
      max: 104,
      default: 1,
    }),
    cap: f.optional(f.number({ label: 'Balance cap', unit: 'h', min: 1, max: 5000 })),
    dayLength: f.number({
      label: 'Hours in a workday',
      unit: 'h',
      min: 1,
      max: 24,
      default: 8,
      advanced: true,
    }),
  },
  outputs: {
    projected: h('Projected balance'),
    days: num('Projected balance in days', 1, 'days'),
    rate: h('Earned per pay period'),
    perHour: h('Earned per hour worked', 4),
    share: pct('Share of time worked', 2),
    yearly: h('Earned per year', 1),
    accrued: h('Earned over the projection'),
    lost: f.optional(h('Lost to the cap')),
    short: f.optional(h('Shortfall for planned time off')),
    schedule: f.table({
      label: 'Projection',
      columns: {
        period: f.integer({ label: 'Period' }),
        earned: h('Earned'),
        taken: h('Taken'),
        balance: h('Balance'),
      },
    }),
  },
  compute: (i) => {
    check(
      i.planned === 0 || i.plannedAt <= i.ahead,
      'Planned time off falls after the last projected period.',
      'plannedAt',
    );
    const n = PER_YEAR[i.frequency];
    const worked = i.weekly * 52;
    const yearly = i.method === 'annual' ? i.allowance : (worked * i.earned) / i.per;
    const rate = yearly / n;
    let bal = i.balance;
    let accrued = 0;
    let lost = 0;
    let short = 0;
    const schedule = [];
    for (let p = 1; p <= i.ahead; p++) {
      const earned = i.cap === null ? rate : Math.min(rate, Math.max(0, i.cap - bal));
      bal += earned;
      accrued += earned;
      lost += rate - earned;
      let taken = 0;
      if (p === i.plannedAt) {
        taken = Math.min(bal, i.planned);
        short = i.planned - taken;
        bal -= taken;
      }
      schedule.push({ period: p, earned, taken, balance: bal });
    }
    return {
      projected: bal,
      days: bal / i.dayLength,
      rate,
      perHour: yearly / worked,
      share: (yearly / worked) * 100,
      yearly,
      accrued,
      lost: lost > 1e-9 ? lost : null,
      short: short > 1e-9 ? short : null,
      schedule,
    };
  },
  examples: [
    {
      title: 'Three weeks a year, paid biweekly',
      inputs: { allowance: 120, balance: 32, ahead: 13, planned: 40, plannedAt: 10 },
      outputs: { projected: 52, days: 6.5, rate: 4.615385, perHour: 0.057692, accrued: 60 },
      tolerance: 1e-5,
    },
    {
      title: 'One hour per 30 worked',
      inputs: { method: 'hourly', weekly: 30, frequency: 'weekly', ahead: 10 },
      outputs: { projected: 10, rate: 1, yearly: 52 },
    },
    {
      title: 'Hitting a cap',
      inputs: {
        allowance: 120,
        frequency: 'monthly',
        balance: 100,
        cap: 120,
        ahead: 6,
        planned: 15,
        plannedAt: 4,
      },
      // 110, 120, 120, 105, 115, 120
      outputs: { projected: 120, accrued: 35, lost: 25 },
    },
    {
      title: 'Not enough saved up',
      inputs: { allowance: 96, frequency: 'semimonthly', ahead: 3, planned: 10, plannedAt: 2 },
      outputs: { projected: 4, short: 2 },
    },
  ],
  refusals: [{ inputs: { ahead: 5, planned: 8, plannedAt: 9 }, message: 'after the last' }],
});
