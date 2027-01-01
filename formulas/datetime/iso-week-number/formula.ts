import { dayNumber, defineFormula, f, parseDate } from 'formulast';
import { ymd } from '../_shared/calendar';
import { dateOf, dow, pad } from '../_shared/clock';

/** Monday of ISO week 1: the week holding January 4. */
const week1 = (year: number) => {
  const jan4 = year > 9999 ? dayNumber('9999-12-31') + 4 : dayNumber(ymd(year, 1, 4));
  return jan4 - dow(jan4);
};

export default defineFormula({
  title: 'ISO week number',
  summary: 'Finds the ISO 8601 week number of a date and the Monday-to-Sunday span of that week.',
  about:
    'ISO weeks start on Monday, and week 1 is the week containing the year’s first Thursday. Because of that, the first days of January can belong to the last week of the previous year, and the last days of December to week 1 of the next. Most years have 52 ISO weeks and some have 53. This numbering is standard in Europe and in much business planning.',
  tags: [
    'week number',
    'iso week',
    'calendar week',
    'week of year',
    'kw',
    'iso 8601',
    'calendar',
    'what week is it',
  ],
  sources: [
    {
      title: 'ISO 8601-1:2019, Date and time — Representations for information interchange',
      url: 'https://www.iso.org/standard/70907.html',
    },
  ],
  inputs: { date: f.date({ label: 'Date' }) },
  outputs: {
    week: f.integer({ label: 'ISO week' }),
    isoDate: f.text({ label: 'ISO week date' }),
    weekYear: f.text({ label: 'ISO week-numbering year' }),
    weekStart: f.date({ label: 'Week starts (Monday)' }),
    weekEnd: f.date({ label: 'Week ends (Sunday)' }),
    dayOfWeek: f.integer({ label: 'ISO day of week', help: '1 for Monday through 7 for Sunday.' }),
    weeksInYear: f.integer({ label: 'ISO weeks in that year' }),
  },
  compute: ({ date }) => {
    const n = dayNumber(date);
    const monday = n - dow(n);
    const weekStart = dateOf(monday, 'date');
    const weekEnd = dateOf(monday + 6, 'date');
    const year = parseDate(dateOf(monday + 3)).year;
    const week = (monday - week1(year)) / 7 + 1;
    return {
      week,
      isoDate: `${String(year).padStart(4, '0')}-W${pad(week)}-${dow(n) + 1}`,
      weekYear: String(year),
      weekStart,
      weekEnd,
      dayOfWeek: dow(n) + 1,
      weeksInYear: (week1(year + 1) - week1(year)) / 7,
    };
  },
  examples: [
    {
      title: 'Mid-March 2027',
      inputs: { date: '2027-03-15' },
      outputs: {
        week: 11,
        isoDate: '2027-W11-1',
        weekStart: '2027-03-15',
        weekEnd: '2027-03-21',
        weeksInYear: 52,
      },
    },
    {
      title: 'New Year’s Day in week 53',
      inputs: { date: '2027-01-01' },
      outputs: { week: 53, weekYear: '2026', isoDate: '2026-W53-5', weeksInYear: 53 },
    },
    {
      title: 'Late December in week 1',
      inputs: { date: '2024-12-30' },
      outputs: { isoDate: '2025-W01-1' },
    },
    {
      title: 'January 1, 2000',
      inputs: { date: '2000-01-01' },
      outputs: { isoDate: '1999-W52-6' },
    },
  ],
});
