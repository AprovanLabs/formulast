import { check, defineFormula, f } from 'formulast';
import { MAX, money, PERIOD_NAMES, PERIODS } from '../_shared/money';

const NAMES = { hourly: 'Hourly', daily: 'Daily', ...PERIOD_NAMES };

export default defineFormula({
  title: 'Hourly to salary conversion',
  summary: 'Converts pay between hourly, daily, weekly, monthly, and yearly amounts.',
  about:
    'Enter pay in whichever period you know and see it in all the others. A full-time year is commonly 2,080 hours: 40 a week for 52 weeks. Hourly, daily, weekly, and two-week figures describe time actually worked, so unpaid weeks off reduce the yearly total. Twice-a-month and monthly figures spread that yearly total evenly across the calendar year. All amounts are before tax.',
  tags: [
    'hourly to salary',
    'salary to hourly',
    'wage',
    'annual salary',
    'pay converter',
    'hourly rate',
    '2080 hours',
    'income',
    'what salary equals this wage',
  ],
  equation:
    'yearly = hourly × hours per week × (52 − unpaid weeks)\nmonthly = yearly ÷ 12\nevery two weeks = weekly × 2',
  inputs: {
    period: f.choice({ label: 'Per', default: 'hourly', options: NAMES }),
    pay: f.money({
      label: 'Pay',
      min: 1,
      max: MAX,
      follows: {
        period: {
          hourly: { label: 'Pay per hour' },
          daily: { label: 'Pay per day' },
          weekly: { label: 'Pay per week' },
          biweekly: { label: 'Pay every two weeks' },
          semimonthly: { label: 'Pay twice a month' },
          monthly: { label: 'Pay per month' },
          annually: { label: 'Pay per year' },
        },
      },
    }),
    hours: f.number({ label: 'Hours per week', unit: 'hours', min: 1, max: 168, default: 40 }),
    days: f.number({
      label: 'Days worked per week',
      unit: 'days',
      min: 1,
      max: 7,
      default: 5,
      step: 0.5,
    }),
    unpaid: f.number({
      label: 'Unpaid weeks off per year',
      unit: 'weeks',
      min: 0,
      max: 51,
      default: 0,
      help: 'Weekly and two-week pay count only working weeks. Twice-a-month and monthly pay are averages over the whole year.',
    }),
  },
  outputs: {
    yearly: money('Yearly'),
    hourly: money('Hourly'),
    daily: money('Daily'),
    weekly: money('Weekly'),
    biweekly: money('Every two weeks', 'Pay for two working weeks.'),
    semimonthly: money('Twice a month (average)', 'Yearly pay spread over 24 periods.'),
    monthly: money('Monthly (average)', 'Yearly pay spread over 12 months.'),
    paidHours: f.number({ label: 'Paid hours per year', unit: 'hours' }),
  },
  headline: { period: { annually: 'hourly' } },
  compute: ({ pay, period, hours, days, unpaid }) => {
    check(
      hours / days <= 24,
      'That is more than 24 hours a day. Check the hours and days.',
      'hours',
    );
    const weeks = 52 - unpaid;
    const yearly =
      period === 'hourly'
        ? pay * hours * weeks
        : period === 'daily'
          ? pay * days * weeks
          : period === 'weekly'
            ? pay * weeks
            : period === 'biweekly'
              ? (pay / 2) * weeks
              : pay * PERIODS[period];
    const weekly = yearly / weeks;
    return {
      yearly,
      hourly: weekly / hours,
      daily: weekly / days,
      weekly,
      biweekly: weekly * 2,
      semimonthly: yearly / 24,
      monthly: yearly / 12,
      paidHours: hours * weeks,
    };
  },
  examples: [
    {
      title: '$25 an hour, full time',
      inputs: { pay: 25 },
      outputs: {
        yearly: 52000,
        weekly: 1000,
        daily: 200,
        biweekly: 2000,
        monthly: 4333.3333,
        paidHours: 2080,
      },
      tolerance: 0.001,
    },
    {
      title: 'Salary back to hourly',
      inputs: { pay: 78000, period: 'annually', hours: 37.5 },
      outputs: { hourly: 40, monthly: 6500, semimonthly: 3250 },
    },
    {
      title: 'Day rate with unpaid weeks',
      inputs: { pay: 400, period: 'daily', hours: 32, days: 4, unpaid: 4 },
      outputs: { yearly: 76800, hourly: 50, weekly: 1600 },
    },
    {
      title: 'Two-week pay with unpaid weeks',
      inputs: { pay: 2000, period: 'biweekly', unpaid: 12 },
      outputs: { yearly: 40000, weekly: 1000, hourly: 25, biweekly: 2000, monthly: 3333.3333 },
      tolerance: 0.001,
    },
    {
      title: 'Same pay entered weekly',
      inputs: { pay: 1000, period: 'weekly', unpaid: 12 },
      outputs: { yearly: 40000, hourly: 25, biweekly: 2000 },
    },
    {
      title: 'Monthly pay',
      inputs: { pay: 5200, period: 'monthly' },
      outputs: { yearly: 62400, hourly: 30, semimonthly: 2600 },
    },
    {
      title: 'Paid twice a month',
      inputs: { pay: 2600, period: 'semimonthly' },
      outputs: { yearly: 62400, weekly: 1200 },
    },
  ],
  refusals: [{ inputs: { pay: 20, hours: 60, days: 2 }, message: '24 hours' }],
});
