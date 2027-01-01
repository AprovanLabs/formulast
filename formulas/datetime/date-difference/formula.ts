import { check, dayNumber, defineFormula, f, plural } from 'formulast';
import { span, spanText } from '../_shared/calendar';
import { dateOf, dow } from '../_shared/clock';

export default defineFormula({
  title: 'How many days are between two dates?',
  summary: 'Measures the time between two dates in days, weeks, months, and years.',
  about:
    'By default the count runs from the start date up to, but not including, the end date, the same way hotel nights are counted. Include the end date when both days count, as for an event or a rental period. Calendar months are counted first and the remainder in days. A month that starts on the 31st ends on the last day of a shorter month.',
  tags: [
    'days between dates',
    'date difference',
    'days until',
    'countdown',
    'duration',
    'weeks between',
    'months between',
    'calendar',
  ],
  inputs: {
    start: f.date({ label: 'Start date' }),
    end: f.date({ label: 'End date' }),
    includeEnd: f.boolean({ label: 'Include the end date', default: false }),
  },
  outputs: {
    days: f.integer({ label: 'Days', unit: 'days' }),
    breakdown: f.text({ label: 'Years, months, and days' }),
    weeks: f.text({ label: 'Weeks and days' }),
    totalMonths: f.integer({ label: 'Whole months' }),
    weekdays: f.integer({ label: 'Weekdays (Mon–Fri)', unit: 'days' }),
    weekendDays: f.integer({ label: 'Weekend days', unit: 'days' }),
    hours: f.integer({ label: 'Hours', unit: 'h' }),
  },
  compute: ({ start, end, includeEnd }) => {
    const a = dayNumber(start);
    const b = dayNumber(end);
    check(b >= a, 'The end date must be on or after the start date.', 'end');
    const stop = includeEnd ? b + 1 : b;
    const days = stop - a;
    const s = span(start, dateOf(stop, 'end'));
    let weekendDays = Math.floor(days / 7) * 2;
    for (let i = 0; i < days % 7; i++) if (dow(a + i) >= 5) weekendDays++;
    return {
      days,
      breakdown: spanText(s.months, s.days),
      weeks: `${plural(Math.floor(days / 7), 'week')}, ${plural(days % 7, 'day')}`,
      totalMonths: s.months,
      weekdays: days - weekendDays,
      weekendDays,
      hours: days * 24,
    };
  },
  examples: [
    {
      title: 'New Year to Christmas 2027',
      inputs: { start: '2027-01-01', end: '2027-12-25' },
      outputs: {
        days: 358,
        breakdown: '11 months, 24 days',
        weeks: '51 weeks, 1 day',
        weekendDays: 102,
        weekdays: 256,
      },
    },
    {
      title: 'A leap-year February, inclusive',
      inputs: { start: '2024-02-01', end: '2024-02-29', includeEnd: true },
      outputs: { days: 29, breakdown: '1 month', weekdays: 21 },
    },
    {
      title: 'Across several years',
      inputs: { start: '1990-06-15', end: '2027-01-01' },
      outputs: { days: 13349, breakdown: '36 years, 6 months, 17 days', totalMonths: 438 },
    },
    {
      title: 'Month-end start',
      inputs: { start: '2027-01-31', end: '2027-03-01' },
      outputs: { days: 29, breakdown: '1 month, 1 day' },
    },
  ],
  refusals: [{ inputs: { start: '2027-02-01', end: '2027-01-01' }, message: 'on or after' }],
});
