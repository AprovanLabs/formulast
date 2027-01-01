import { dayNumber, dayOfYear, defineFormula, f, isLeap, parseDate } from 'formulast';
import { dayName } from '../_shared/clock';

const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];

export default defineFormula({
  title: 'What day of the week is a date?',
  summary: 'Names the weekday of any date and shows where that date falls in its month and year.',
  about:
    'Find the weekday you were born, check which day a future holiday lands on, or see how far through the year a date is. The Gregorian calendar is extended backward for all dates, so weekdays before a country adopted it (1582 at the earliest, 1752 in Britain and its colonies) will not match records kept in the Julian calendar.',
  tags: [
    'day of the week',
    'weekday',
    'what day was i born',
    'day of year',
    'leap year',
    'calendar',
    'ordinal date',
  ],
  inputs: { date: f.date({ label: 'Date' }) },
  outputs: {
    weekday: f.text({ label: 'Day of the week' }),
    inMonth: f.text({ label: 'Place in the month' }),
    weekend: f.boolean({ label: 'Saturday or Sunday' }),
    dayOfYear: f.integer({ label: 'Day of the year' }),
    daysLeft: f.integer({ label: 'Days left in the year', unit: 'days' }),
    yearProgress: f.percent({
      label: 'Share of the year elapsed',
      decimals: 1,
      help: 'Counting this day as complete.',
    }),
    quarter: f.text({ label: 'Calendar quarter' }),
    leapYear: f.boolean({ label: 'Leap year' }),
  },
  compute: ({ date }) => {
    const { year, month, day } = parseDate(date);
    const name = dayName(dayNumber(date));
    const n = dayOfYear(date);
    const leapYear = isLeap(year);
    const len = leapYear ? 366 : 365;
    return {
      weekday: name,
      inMonth: `The ${ORD[Math.floor((day - 1) / 7)]} ${name} of the month`,
      weekend: name === 'Saturday' || name === 'Sunday',
      dayOfYear: n,
      daysLeft: len - n,
      yearProgress: (n / len) * 100,
      quarter: `Q${Math.ceil(month / 3)}`,
      leapYear,
    };
  },
  examples: [
    {
      title: 'Christmas 2027',
      inputs: { date: '2027-12-25' },
      outputs: {
        weekday: 'Saturday',
        inMonth: 'The fourth Saturday of the month',
        dayOfYear: 359,
        daysLeft: 6,
        quarter: 'Q4',
      },
    },
    {
      title: 'Moon landing',
      inputs: { date: '1969-07-20' },
      outputs: { weekday: 'Sunday', dayOfYear: 201, weekend: true },
    },
    {
      title: 'A leap day',
      inputs: { date: '2028-02-29' },
      outputs: { weekday: 'Tuesday', dayOfYear: 60, daysLeft: 306, leapYear: true },
    },
    { title: 'July 4, 1776', inputs: { date: '1776-07-04' }, outputs: { weekday: 'Thursday' } },
  ],
});
