import { dayNumber, defineFormula, f } from 'formulast';
import { shiftMonths } from '../_shared/calendar';
import { dateOf, dayName } from '../_shared/clock';

const amount = (label: string, max: number) => f.integer({ label, min: 0, max, default: 0 });

export default defineFormula({
  title: 'What date is it after adding or subtracting time?',
  summary:
    'Finds the date a given number of years, months, weeks, and days before or after another.',
  about:
    'Use this for deadlines, notice periods, warranties, and countdowns. Years and months are applied first, then weeks and days. When the target month is shorter, the result falls on its last day, so one month after January 31 is February 28 or 29. All days are calendar days, weekends included.',
  tags: [
    'add days',
    'subtract days',
    'days from today',
    'date from now',
    'deadline',
    'future date',
    'date arithmetic',
    'calendar',
  ],
  inputs: {
    start: f.date({ label: 'Start date' }),
    direction: f.choice({
      label: 'Direction',
      default: 'add',
      options: { add: 'Add', subtract: 'Subtract' },
    }),
    days: amount('Days', 1000000),
    weeks: amount('Weeks', 150000),
    months: amount('Months', 36000),
    years: amount('Years', 3000),
  },
  outputs: {
    result: f.date({ label: 'Resulting date' }),
    weekday: f.text({ label: 'Day of the week' }),
    daysMoved: f.integer({ label: 'Calendar days moved', unit: 'days' }),
  },
  compute: ({ start, direction, days, weeks, months, years }) => {
    const sign = direction === 'add' ? 1 : -1;
    const mid = shiftMonths(start, sign * (years * 12 + months), 'start');
    const n = dayNumber(mid) + sign * (weeks * 7 + days);
    return { result: dateOf(n, 'start'), weekday: dayName(n), daysMoved: n - dayNumber(start) };
  },
  examples: [
    {
      title: '90 days ahead',
      inputs: { start: '2027-01-01', days: 90 },
      outputs: { result: '2027-04-01', weekday: 'Thursday', daysMoved: 90 },
    },
    {
      title: '45 days back',
      inputs: { start: '2027-03-01', direction: 'subtract', days: 45 },
      outputs: { result: '2027-01-15', weekday: 'Friday', daysMoved: -45 },
    },
    {
      title: 'One month after January 31',
      inputs: { start: '2027-01-31', months: 1 },
      outputs: { result: '2027-02-28', daysMoved: 28 },
    },
    {
      title: 'A year after a leap day',
      inputs: { start: '2024-02-29', years: 1 },
      outputs: { result: '2025-02-28', daysMoved: 365 },
    },
    {
      title: 'Mixed amounts',
      inputs: { start: '2027-01-10', years: 1, months: 2, weeks: 1, days: 3 },
      outputs: { result: '2028-03-20' },
    },
  ],
  refusals: [
    { inputs: { start: '9999-12-01', months: 2 }, message: 'outside the supported years' },
  ],
});
