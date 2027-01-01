import { defineFormula, f, fromDayNumber, MONTHS, WEEKDAYS } from 'formulast';
import {
  MONTH_KEYS,
  monthField,
  NTH,
  nthField,
  nthWeekday,
  WEEKDAY_KEYS,
  weekdayField,
} from '../_shared/calendar';

export default defineFormula({
  title: 'Nth weekday of the month',
  summary: 'Finds dates such as the fourth Thursday of November or the last Monday of May.',
  about:
    'Many holidays, clock changes, and board meetings are set by a rule like “the second Sunday in March”. This finds that date for one year and lists it for the years after. A fifth occurrence exists in only some months, and years without one are marked as skipped.',
  tags: [
    'nth weekday',
    'last friday of month',
    'first monday',
    'thanksgiving',
    'holiday date',
    'floating holiday',
    'calendar',
    'recurring',
    'when is the last friday',
  ],
  inputs: {
    nth: nthField('Which'),
    weekday: weekdayField('Weekday'),
    month: monthField('Month'),
    year: f.integer({ label: 'Year', min: 1, max: 9900 }),
    years: f.integer({ label: 'Years to list', min: 1, max: 50, default: 10 }),
  },
  outputs: {
    date: f.optional(f.date({ label: 'Date' })),
    note: f.text({ label: 'Rule' }),
    upcoming: f.table({
      label: 'Year by year',
      columns: { year: f.text({ label: 'Year' }), date: f.text({ label: 'Date' }) },
    }),
  },
  compute: ({ nth, weekday, month, year, years }) => {
    const m = MONTH_KEYS.indexOf(month) + 1;
    const w = WEEKDAY_KEYS.indexOf(weekday);
    const at = (y: number) => {
      const d = nthWeekday(y, m, w, NTH[nth]);
      return d === null ? null : fromDayNumber(d);
    };
    const date = at(year);
    return {
      date,
      note: date
        ? `${nth[0].toUpperCase()}${nth.slice(1)} ${WEEKDAYS[w]} of ${MONTHS[m - 1]}`
        : `${MONTHS[m - 1]} ${year} has no fifth ${WEEKDAYS[w]}`,
      upcoming: Array.from({ length: years }, (_, i) => ({
        year: String(year + i),
        date: at(year + i) ?? 'Skipped',
      })),
    };
  },
  examples: [
    {
      title: 'US Thanksgiving',
      inputs: { nth: 'fourth', weekday: 'thu', month: 'nov', year: 2027, years: 4 },
      outputs: {
        date: '2027-11-25',
        note: 'Fourth Thursday of November',
        upcoming: [
          { date: '2027-11-25' },
          { date: '2028-11-23' },
          { date: '2029-11-22' },
          { date: '2030-11-28' },
        ],
      },
    },
    {
      title: 'US Memorial Day',
      inputs: { nth: 'last', weekday: 'mon', month: 'may', year: 2027, years: 1 },
      outputs: { date: '2027-05-31' },
    },
    {
      title: 'US daylight saving starts',
      inputs: { nth: 'second', weekday: 'sun', month: 'mar', year: 2027, years: 1 },
      outputs: { date: '2027-03-14' },
    },
    {
      title: 'No fifth Monday',
      inputs: { nth: 'fifth', weekday: 'mon', month: 'feb', year: 2027, years: 1 },
      outputs: { date: null, note: 'February 2027 has no fifth Monday' },
    },
  ],
});
