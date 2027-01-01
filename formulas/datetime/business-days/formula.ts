import { check, dayNumber, defineFormula, f, fromDayNumber } from 'formulast';

// 1970-01-01 was a Thursday; 0 is Monday.
const dow = (n: number) => (((n + 3) % 7) + 7) % 7;

export default defineFormula({
  title: 'Business days between dates',
  summary: 'Counts the working days between two dates, skipping weekends and holidays.',
  about:
    'Counts each working day from the start date up to the end date. By default both ends are included, which suits project lengths and leave requests. Turn that off for deadlines counted from the day after. Holidays that fall on a weekend are not subtracted twice.',
  tags: ['working days', 'weekdays', 'workdays', 'date difference', 'holidays', 'deadline'],
  inputs: {
    start: f.date({ label: 'Start date' }),
    end: f.date({ label: 'End date' }),
    includeEnd: f.boolean({ label: 'Count the end date', default: true }),
    weekend: f.choice({
      label: 'Weekend',
      default: 'satSun',
      options: { satSun: 'Saturday and Sunday', friSat: 'Friday and Saturday', sun: 'Sunday only' },
    }),
    holidays: f.list({
      label: 'Holidays',
      of: f.date({ label: 'Holiday' }),
      max: 100,
      default: [],
      advanced: true,
      help: 'One date per line, written YYYY-MM-DD.',
    }),
  },
  outputs: {
    workdays: f.integer({ label: 'Business days', unit: 'days' }),
    calendarDays: f.integer({ label: 'Calendar days', unit: 'days' }),
    weekendDays: f.integer({ label: 'Weekend days', unit: 'days' }),
    holidaysSkipped: f.integer({ label: 'Holidays skipped', unit: 'days' }),
    lastWorkday: f.optional(f.date({ label: 'Last business day' })),
  },
  compute: ({ start, end, includeEnd, weekend, holidays }) => {
    const a = dayNumber(start);
    const b = dayNumber(end);
    check(b >= a, 'The end date must be on or after the start date.', 'end');
    const off = weekend === 'satSun' ? [5, 6] : weekend === 'friSat' ? [4, 5] : [6];
    const last = includeEnd ? b : b - 1;
    const total = last - a + 1;
    let weekendDays = Math.floor(total / 7) * off.length;
    for (let i = 0; i < total % 7; i++) if (off.includes(dow(a + i))) weekendDays++;
    const skipped = new Set(
      holidays.map(dayNumber).filter((d) => d >= a && d <= last && !off.includes(dow(d))),
    );
    let d = last;
    while (d >= a && (off.includes(dow(d)) || skipped.has(d))) d--;
    return {
      workdays: total - weekendDays - skipped.size,
      calendarDays: total,
      weekendDays,
      holidaysSkipped: skipped.size,
      lastWorkday: d >= a ? fromDayNumber(d) : null,
    };
  },
  examples: [
    {
      title: 'January 2027',
      inputs: { start: '2027-01-01', end: '2027-01-31', holidays: ['2027-01-01', '2027-01-18'] },
      outputs: {
        workdays: 19,
        calendarDays: 31,
        weekendDays: 10,
        holidaysSkipped: 2,
        lastWorkday: '2027-01-29',
      },
    },
    {
      title: 'A full year',
      inputs: { start: '2024-01-01', end: '2024-12-31' },
      outputs: { workdays: 262, calendarDays: 366 },
    },
    {
      title: 'Friday–Saturday weekend',
      inputs: { start: '2027-01-03', end: '2027-01-10', includeEnd: false, weekend: 'friSat' },
      outputs: { workdays: 5, lastWorkday: '2027-01-07' },
    },
  ],
  refusals: [{ inputs: { start: '2027-02-01', end: '2027-01-01' }, message: 'on or after' }],
});
