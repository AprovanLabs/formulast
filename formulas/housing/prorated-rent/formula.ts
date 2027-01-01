import { check, daysInMonth, defineFormula, f, parseDate } from 'formulast';
import { amount, money, pct } from '../_shared/money';

const METHODS = {
  actual: 'Actual days in the month',
  thirty: '30-day month',
  year: '365-day year',
};
type Method = keyof typeof METHODS;

export default defineFormula({
  title: 'Prorated rent',
  summary:
    'Works out the rent for part of a month using actual days, a 30-day month, or a 365-day year.',
  about:
    'When a tenancy starts or ends mid-month, rent is usually charged by the day. Leases differ on how a day’s rent is found: dividing by the actual length of that month, by a fixed 30 days, or dividing a year of rent by 365. The gap is widest in February. Both the first and last day count here. A stay that covers the whole month costs one full month’s rent under every method, and no partial month is charged more than that. The daily rate is kept unrounded until the total. Use the method your lease or local rules name.',
  tags: [
    'prorated rent',
    'pro rata rent',
    'rent proration',
    'partial month rent',
    'daily rent',
    'move in',
    'move out',
    'rent',
    'lease',
    'how much rent for half a month',
  ],
  equation:
    'actual days: daily rent = rent ÷ days in the month\n30-day month: daily rent = rent ÷ 30\n365-day year: daily rent = rent × 12 ÷ 365\nprorated rent = min(rent, daily rent × days occupied)',
  inputs: {
    rent: amount('Monthly rent'),
    start: f.date({
      label: 'First day of occupancy this month',
      help: 'The move-in date, or the 1st if you are moving out.',
    }),
    end: f.optional(
      f.date({
        label: 'Last day of occupancy',
        help: 'The move-out date. Leave empty to count through the end of the month.',
      }),
    ),
    method: f.choice({ label: 'Method', options: METHODS, default: 'actual' }),
  },
  outputs: {
    due: money('Prorated rent'),
    days: f.integer({ label: 'Days charged', unit: 'days' }),
    daily: money('Daily rent'),
    share: pct('Share of a full month', 1),
    monthDays: f.integer({ label: 'Days in this month', unit: 'days' }),
    comparison: f.table({
      label: 'All three methods',
      columns: {
        name: f.text({ label: 'Method' }),
        perDay: money('Daily rent'),
        total: money('Prorated rent'),
      },
    }),
  },
  compute: ({ rent, start, end, method }) => {
    const a = parseDate(start);
    const monthDays = daysInMonth(a.year, a.month);
    let last = monthDays;
    if (end !== null) {
      const b = parseDate(end);
      check(
        a.year === b.year && a.month === b.month,
        'Choose a last day in the same month as the first day. Work out each partial month separately.',
        'end',
      );
      check(b.day >= a.day, 'The last day must be on or after the first day.', 'end');
      last = b.day;
    }
    const days = last - a.day + 1;
    const perDay: Record<Method, number> = {
      actual: rent / monthDays,
      thirty: rent / 30,
      year: (rent * 12) / 365,
    };
    const total = (m: Method) => (days === monthDays ? rent : Math.min(rent, perDay[m] * days));
    const due = total(method);
    return {
      due,
      days,
      daily: perDay[method],
      share: (due / rent) * 100,
      monthDays,
      comparison: (Object.keys(METHODS) as Method[]).map((m) => ({
        name: METHODS[m],
        perDay: perDay[m],
        total: total(m),
      })),
    };
  },
  examples: [
    {
      title: 'Moving in on October 16',
      inputs: { rent: 1800, start: '2027-10-16' },
      outputs: {
        due: 929.0323,
        days: 16,
        daily: 58.0645,
        comparison: [{ total: 929.0323 }, { total: 960 }, { total: 946.8493 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Moving out mid-February, 30-day month',
      inputs: { rent: 1800, start: '2027-02-01', end: '2027-02-15', method: 'thirty' },
      outputs: { due: 900, days: 15, daily: 60, share: 50 },
    },
    {
      title: 'Leap-year February, 365-day year',
      inputs: { rent: 2000, start: '2028-02-10', method: 'year' },
      outputs: {
        due: 1315.0685,
        days: 20,
        monthDays: 29,
        daily: 65.7534,
        comparison: [{ total: 1379.3103 }, { total: 1333.3333 }, { total: 1315.0685 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Short stay inside one month',
      inputs: { rent: 1500, start: '2027-06-05', end: '2027-06-20' },
      outputs: { due: 800, days: 16, daily: 50 },
    },
  ],
  refusals: [
    { inputs: { rent: 1500, start: '2027-06-20', end: '2027-06-05' }, message: 'on or after' },
    { inputs: { rent: 1500, start: '2027-06-20', end: '2027-07-05' }, message: 'same month' },
  ],
});
