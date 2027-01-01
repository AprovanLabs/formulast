import { dayNumber, defineFormula, f, parseDate } from 'formulast';
import { nthWeekday, shiftMonths } from '../_shared/calendar';
import { dateOf, dayName, dow } from '../_shared/clock';

const SPACED = ['daily', 'weekly', 'monthly', 'monthlyWeekday', 'yearly'];

export default defineFormula({
  title: 'Recurring dates',
  summary: 'Lists the dates of an event that repeats daily, weekly, monthly, or yearly.',
  about:
    'Plan paydays, rent, classes, or maintenance. The first date is the start date itself, moved forward to Monday for weekday schedules that begin on a weekend. Monthly and yearly dates that fall past the end of a short month use its last day and return to the original day afterward. The weekday pattern keeps the position of the start date in its month, such as the second Tuesday, and treats a fifth occurrence as the last.',
  tags: [
    'repeat schedule',
    'every two weeks',
    'biweekly',
    'payday',
    'rrule',
    'recurrence',
    'calendar',
    'when does this event repeat',
  ],
  inputs: {
    start: f.date({ label: 'First date' }),
    pattern: f.choice({
      label: 'Repeats',
      default: 'weekly',
      options: {
        daily: 'Daily',
        weekdays: 'Every weekday (Mon–Fri)',
        weekly: 'Weekly',
        monthly: 'Monthly on the same date',
        monthlyWeekday: 'Monthly on the same weekday',
        yearly: 'Yearly',
      },
    }),
    every: f.integer({
      label: 'Every',
      min: 1,
      max: 100,
      default: 1,
      unit: 'weeks',
      help: 'For example, 2 means every other one.',
      when: { pattern: SPACED },
      follows: {
        pattern: {
          daily: { unit: 'days' },
          monthly: { unit: 'months' },
          monthlyWeekday: { unit: 'months' },
          yearly: { unit: 'years' },
        },
      },
    }),
    count: f.integer({ label: 'Number of dates', min: 1, max: 200, default: 12 }),
    weekend: f.choice({
      label: 'If a date falls on a weekend',
      default: 'keep',
      advanced: true,
      when: { pattern: SPACED },
      options: { keep: 'Keep it', before: 'Move to Friday', after: 'Move to Monday' },
    }),
  },
  outputs: {
    last: f.date({ label: 'Final date' }),
    rule: f.text({ label: 'Schedule' }),
    dates: f.table({
      label: 'Dates',
      columns: {
        n: f.integer({ label: '#' }),
        date: f.date({ label: 'Date' }),
        weekday: f.text({ label: 'Weekday' }),
      },
    }),
  },
  compute: ({ start, pattern, every, count, weekend }) => {
    const d0 = dayNumber(start);
    const { day } = parseDate(start);
    const wd = dow(d0);
    const nth = Math.ceil(day / 7) === 5 ? -1 : Math.ceil(day / 7);
    const out: number[] = [];
    let cursor = d0;
    for (let i = 0; i < count; i++) {
      let d: number;
      if (pattern === 'daily') d = d0 + i * every;
      else if (pattern === 'weekly') d = d0 + i * every * 7;
      else if (pattern === 'weekdays') {
        while (dow(cursor) >= 5) cursor++;
        d = cursor++;
      } else if (pattern === 'monthly') d = dayNumber(shiftMonths(start, i * every, 'count'));
      else if (pattern === 'yearly') d = dayNumber(shiftMonths(start, i * every * 12, 'count'));
      else {
        const at = parseDate(shiftMonths(start, i * every, 'count'));
        d = nthWeekday(at.year, at.month, wd, nth)!;
      }
      const w = dow(d);
      if (w >= 5 && weekend === 'before') d -= w - 4;
      if (w >= 5 && weekend === 'after') d += 7 - w;
      out.push(d);
    }
    const unit = {
      daily: 'day',
      weekly: 'week',
      monthly: 'month',
      monthlyWeekday: 'month',
      yearly: 'year',
      weekdays: 'weekday',
    }[pattern];
    const freq =
      pattern === 'weekdays'
        ? 'Every weekday'
        : every === 1
          ? `Every ${unit}`
          : `Every ${every} ${unit}s`;
    const ord = nth < 0 ? 'last' : ['first', 'second', 'third', 'fourth'][nth - 1];
    const on =
      pattern === 'weekly'
        ? ` on ${dayName(d0)}`
        : pattern === 'monthly'
          ? ` on day ${day}`
          : pattern === 'monthlyWeekday'
            ? ` on the ${ord} ${dayName(d0)}`
            : '';
    const dates = out.map((d, i) => ({ n: i + 1, date: dateOf(d, 'count'), weekday: dayName(d) }));
    return { last: dates[dates.length - 1].date, rule: freq + on, dates };
  },
  examples: [
    {
      title: 'Biweekly paydays',
      inputs: { start: '2027-01-08', every: 2, count: 6 },
      outputs: {
        last: '2027-03-19',
        rule: 'Every 2 weeks on Friday',
        dates: [
          { date: '2027-01-08' },
          { date: '2027-01-22' },
          { date: '2027-02-05' },
          { date: '2027-02-19' },
          { date: '2027-03-05' },
          { date: '2027-03-19' },
        ],
      },
    },
    {
      title: 'Second Tuesday of each month',
      inputs: { start: '2027-01-12', pattern: 'monthlyWeekday', count: 4 },
      outputs: {
        rule: 'Every month on the second Tuesday',
        dates: [
          { date: '2027-01-12' },
          { date: '2027-02-09' },
          { date: '2027-03-09' },
          { date: '2027-04-13' },
        ],
      },
    },
    {
      title: 'Month-end rent',
      inputs: { start: '2027-01-31', pattern: 'monthly', count: 3 },
      outputs: { dates: [{ date: '2027-01-31' }, { date: '2027-02-28' }, { date: '2027-03-31' }] },
    },
    {
      title: 'Moved off the weekend',
      inputs: { start: '2027-01-31', pattern: 'monthly', count: 2, weekend: 'before' },
      outputs: { dates: [{ date: '2027-01-29' }, { date: '2027-02-26' }] },
    },
    {
      title: 'Weekdays over a weekend',
      inputs: { start: '2027-01-08', pattern: 'weekdays', count: 3 },
      outputs: { dates: [{ date: '2027-01-08' }, { date: '2027-01-11' }, { date: '2027-01-12' }] },
    },
    {
      title: 'Yearly from a leap day',
      inputs: { start: '2024-02-29', pattern: 'yearly', count: 5 },
      outputs: { last: '2028-02-29' },
    },
    {
      title: 'Every third day',
      inputs: { start: '2027-01-30', pattern: 'daily', every: 3, count: 3 },
      outputs: { rule: 'Every 3 days', last: '2027-02-05' },
    },
  ],
});
