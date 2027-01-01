import {
  check,
  dayNumber,
  daysInMonth,
  defineFormula,
  f,
  fromDayNumber,
  parseDate,
  writeDay,
} from 'formulast';
import { amount, money, pct } from '../_shared/money';

const PER_YEAR = { monthly: 12, semimonthly: 24, biweekly: 26, weekly: 52, annually: 1 };
const OFF = { satSun: [5, 6], friSat: [4, 5], sun: [6] };
// 1970-01-01 was a Thursday; 0 is Monday.
const dow = (n: number) => (((n + 3) % 7) + 7) % 7;

const byDates = { entry: 'dates' };
const byCount = { entry: 'count' };

export default defineFormula({
  title: 'Prorated salary',
  summary:
    'Calculates pay for part of a pay period by working days or calendar days when someone starts or leaves mid-period.',
  about:
    'When a salaried employee joins or leaves partway through a pay period, payroll pays a share of the usual amount. Most employers divide the period’s pay by its working days and multiply by the working days employed. Others count every calendar day, or use one fixed daily rate all year, such as salary divided by 260, which can pay a little over the usual amount in a long month. Paid holidays normally count as working days. Both the first and last day are included. Twice-monthly periods split after the 15th. The result is gross pay before tax and deductions.',
  tags: [
    'prorated salary',
    'pro rata salary',
    'partial pay period',
    'salary proration',
    'daily rate',
    'first paycheck',
    'final paycheck',
    'payroll',
    'working days',
    'pay for half a month',
  ],
  equation:
    'full pay = yearly salary ÷ pay periods per year\ndaily rate = full pay ÷ days in the period, or yearly salary ÷ fixed days per year\nprorated pay = daily rate × days paid',
  sources: [
    {
      title: 'University of North Carolina, Partial Period Proration on the Monthly Payroll',
      url: 'https://finance.unc.edu/news/2023/12/11/partial-period-proration-on-the-monthly-payroll/',
    },
    {
      title: 'University of Nevada, Reno, Partial Payments to Classified Employees',
      url: 'https://www.unr.edu/administrative-manual/500-1999-fiscal-and-business-affairs/1315-partial-payments-to-classified-employees',
    },
  ],
  caution:
    'An estimate of gross pay, not legal or tax advice. Employers use different proration methods, so check your contract or ask payroll.',
  inputs: {
    salary: amount('Yearly salary'),
    frequency: f.choice({
      label: 'Pay period',
      default: 'monthly',
      options: {
        monthly: 'Monthly',
        semimonthly: 'Twice a month',
        biweekly: 'Every two weeks',
        weekly: 'Weekly',
        annually: 'Whole year',
      },
    }),
    method: f.choice({
      label: 'Prorate by',
      default: 'working',
      options: {
        working: 'Working days in the period',
        calendar: 'Calendar days in the period',
        fixed: 'Fixed working days per year',
      },
    }),
    perYear: f.number({
      label: 'Working days per year',
      unit: 'days',
      min: 50,
      max: 366,
      default: 260,
      when: { method: 'fixed' },
    }),
    entry: f.choice({
      label: 'Enter',
      default: 'dates',
      options: { dates: 'Dates', count: 'Number of days' },
    }),
    start: f.optional(
      f.date({
        label: 'First paid day',
        when: byDates,
        help: 'The start date, or the first day of the period if leaving.',
      }),
    ),
    end: f.optional(
      f.date({
        label: 'Last paid day',
        when: byDates,
        help: 'The leaving date. Leave empty to pay through the end of the period.',
      }),
    ),
    periodStart: f.optional(
      f.date({
        label: 'First day of the pay period',
        when: { entry: 'dates', frequency: ['weekly', 'biweekly'] },
      }),
    ),
    weekend: f.choice({
      label: 'Days off each week',
      default: 'satSun',
      options: { satSun: 'Saturday and Sunday', friSat: 'Friday and Saturday', sun: 'Sunday only' },
      when: { entry: 'dates', method: ['working', 'fixed'] },
      advanced: true,
    }),
    daysPaid: f.optional(
      f.number({ label: 'Days paid', unit: 'days', min: 0, max: 366, step: 0.5, when: byCount }),
    ),
    daysTotal: f.optional(
      f.number({
        label: 'Days in the full period',
        unit: 'days',
        min: 1,
        max: 366,
        when: { entry: 'count', method: ['working', 'calendar'] },
      }),
    ),
  },
  outputs: {
    pay: money('Prorated pay'),
    full: money('Pay for the full period'),
    daily: money('Daily rate'),
    paid: f.number({ label: 'Days paid', unit: 'days' }),
    total: f.optional(f.number({ label: 'Days in the period', unit: 'days' })),
    share: pct('Share of full pay', 1),
    from: f.optional(f.date({ label: 'Period starts' })),
    to: f.optional(f.date({ label: 'Period ends' })),
  },
  compute: (i) => {
    const periods = PER_YEAR[i.frequency];
    const full = i.salary / periods;
    let paid: number;
    let total: number | null = null;
    let from: string | null = null;
    let to: string | null = null;

    if (i.entry === 'count') {
      check(i.daysPaid !== null, 'Enter the number of days paid.', 'daysPaid');
      paid = i.daysPaid;
      if (i.method !== 'fixed') {
        check(i.daysTotal !== null, 'Enter the number of days in the full period.', 'daysTotal');
        check(
          paid <= i.daysTotal,
          'Days paid can’t be more than the days in the period.',
          'daysPaid',
        );
        total = i.daysTotal;
      }
    } else {
      check(i.start !== null, 'Enter the first paid day.', 'start');
      const a = dayNumber(i.start);
      const { year, month, day } = parseDate(i.start);
      const on = (m: number, d: number) => dayNumber(writeDay({ year, month: m, day: d }));
      let p0: number;
      let p1: number;
      if (i.frequency === 'weekly' || i.frequency === 'biweekly') {
        check(i.periodStart !== null, 'Enter the first day of the pay period.', 'periodStart');
        p0 = dayNumber(i.periodStart);
        p1 = p0 + (i.frequency === 'weekly' ? 6 : 13);
        check(a >= p0 && a <= p1, 'The first paid day must fall inside the pay period.', 'start');
      } else if (i.frequency === 'annually') {
        p0 = on(1, 1);
        p1 = on(12, 31);
      } else {
        const len = daysInMonth(year, month);
        const half = i.frequency === 'semimonthly';
        p0 = on(month, half && day > 15 ? 16 : 1);
        p1 = on(month, half && day <= 15 ? 15 : len);
      }
      const b = i.end === null ? p1 : dayNumber(i.end);
      check(b >= a, 'The last paid day must be on or after the first.', 'end');
      check(
        b <= p1,
        `This pay period ends on ${fromDayNumber(p1)}. Choose a last day on or before it.`,
        'end',
      );
      const off = i.method === 'calendar' ? [] : OFF[i.weekend];
      const count = (x: number, y: number) => {
        let n = 0;
        for (let d = x; d <= y; d++) if (!off.includes(dow(d))) n++;
        return n;
      };
      paid = count(a, b);
      total = count(p0, p1);
      from = fromDayNumber(p0);
      to = fromDayNumber(p1);
    }

    const daily = i.method === 'fixed' ? i.salary / i.perYear : full / total!;
    const pay = daily * paid;
    return { pay, full, daily, paid, total, share: (pay / full) * 100, from, to };
  },
  examples: [
    {
      title: 'Starting mid-month',
      inputs: { salary: 78000, start: '2027-03-15' },
      outputs: {
        pay: 3673.913,
        full: 6500,
        daily: 282.6087,
        paid: 13,
        total: 23,
        share: 56.5217,
        from: '2027-03-01',
        to: '2027-03-31',
      },
      tolerance: 0.001,
    },
    {
      title: 'Leaving in May, working days',
      inputs: { salary: 60000, start: '2024-05-01', end: '2024-05-16' },
      outputs: { pay: 2608.6957, paid: 12, total: 23 },
      tolerance: 0.001,
    },
    {
      title: 'Leaving in May, calendar days',
      inputs: { salary: 60000, method: 'calendar', start: '2024-05-01', end: '2024-05-16' },
      outputs: { pay: 2580.6452, paid: 16, total: 31 },
      tolerance: 0.001,
    },
    {
      title: 'Final week of a two-week period',
      inputs: {
        salary: 65000,
        frequency: 'biweekly',
        periodStart: '2027-01-03',
        start: '2027-01-03',
        end: '2027-01-08',
      },
      outputs: { pay: 1250, full: 2500, paid: 5, total: 10, to: '2027-01-16' },
    },
    {
      title: 'Twice-monthly pay',
      inputs: { salary: 48000, frequency: 'semimonthly', start: '2027-04-21' },
      outputs: { pay: 1454.5455, paid: 8, total: 11, from: '2027-04-16' },
      tolerance: 0.001,
    },
    {
      title: 'Part of a year by calendar days',
      inputs: { salary: 72000, frequency: 'annually', method: 'calendar', start: '2027-09-01' },
      outputs: { pay: 24065.7534, paid: 122, total: 365 },
      tolerance: 0.001,
    },
    {
      title: 'Entering day counts',
      inputs: { salary: 48000, entry: 'count', daysPaid: 18, daysTotal: 23 },
      outputs: { pay: 3130.4348, from: null },
      tolerance: 0.001,
    },
    {
      title: 'Fixed 260-day year',
      inputs: { salary: 52000, method: 'fixed', entry: 'count', daysPaid: 8 },
      outputs: { pay: 1600, daily: 200, total: null },
    },
  ],
  refusals: [
    { inputs: { salary: 60000 }, message: 'first paid day' },
    {
      inputs: { salary: 60000, start: '2027-03-15', end: '2027-03-10' },
      message: 'on or after',
    },
    {
      inputs: { salary: 60000, start: '2027-03-15', end: '2027-04-10' },
      message: 'ends on 2027-03-31',
    },
    {
      inputs: { salary: 60000, frequency: 'weekly', start: '2027-03-15' },
      message: 'first day of the pay period',
    },
    {
      inputs: { salary: 60000, entry: 'count', daysPaid: 25, daysTotal: 22 },
      message: 'more than the days',
    },
  ],
});
