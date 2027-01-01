import {
  check,
  dayNumber,
  daysInMonth,
  defineFormula,
  f,
  fromDayNumber,
  parseDate,
} from 'formulast';
import { MONTH_KEYS, ymd } from '../_shared/calendar';
import { clock24, dayName, dow, readClock } from '../_shared/clock';
import { spelled } from '../_shared/duration';

const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function field(
  text: string,
  name: string,
  lo: number,
  hi: number,
  names: readonly string[] = [],
  base = 0,
): number[] {
  const bad = (m: string) => `${name}: ${m}`;
  const val = (s: string) => {
    const i = names.indexOf(s);
    const v = i >= 0 ? i + base : /^\d{1,2}$/.test(s) ? +s : -1;
    check(v >= lo && v <= hi, bad(`“${s}” is not between ${lo} and ${hi}.`), 'expression');
    return v;
  };
  const on = new Set<number>();
  for (const part of text.split(',')) {
    const [range, stepText, extra] = part.split('/');
    check(extra === undefined && range, bad(`could not read “${part}”.`), 'expression');
    const step = stepText === undefined ? 1 : /^\d{1,2}$/.test(stepText) ? +stepText : 0;
    check(step >= 1, bad('a step must be a whole number of 1 or more.'), 'expression');
    let a = lo;
    let b = hi;
    if (range !== '*') {
      const ends = range.split('-');
      check(ends.length <= 2, bad(`could not read “${range}”.`), 'expression');
      a = val(ends[0]);
      b = ends.length === 2 ? val(ends[1]) : stepText === undefined ? a : hi;
      check(a <= b, bad(`the range “${range}” runs backward.`), 'expression');
    }
    for (let v = a; v <= b; v += step) on.add(v);
  }
  return [...on].sort((x, y) => x - y);
}

export default defineFormula({
  title: 'Next cron runs',
  summary: 'Lists the upcoming run times of a five-field cron expression after a given moment.',
  about:
    'Reads standard cron: minute, hour, day of month, month, and day of week. Lists (1,15), ranges (1-5), steps (*/10), month and weekday names, and shortcuts such as @daily are understood. Sunday is 0 or 7. When both day fields are restricted, a day matching either one counts, as in Vixie cron. Times stay in the clock you enter, with no daylight saving shifts. Seconds fields and the L, W, and # extensions are not supported.',
  tags: [
    'cron',
    'crontab',
    'cron expression',
    'schedule',
    'cron parser',
    'next run',
    'job scheduler',
    'when will this cron job run',
  ],
  sources: [
    {
      title: 'crontab(5) manual, Vixie cron',
      url: 'https://man7.org/linux/man-pages/man5/crontab.5.html',
    },
  ],
  inputs: {
    expression: f.text({
      label: 'Cron expression',
      maxLength: 120,
      help: 'minute hour day month weekday, such as */15 9-17 * * 1-5.',
    }),
    after: f.date({ label: 'Starting date' }),
    afterTime: f.text({
      label: 'Starting time',
      maxLength: 12,
      default: '00:00',
      help: 'Runs strictly after this moment are listed.',
    }),
    count: f.integer({ label: 'Number of runs', min: 1, max: 50, default: 5 }),
  },
  outputs: {
    next: f.text({ label: 'Next run' }),
    wait: f.text({ label: 'Time until next run' }),
    perDay: f.integer({ label: 'Runs on each matching day' }),
    runs: f.table({
      label: 'Upcoming runs',
      columns: {
        date: f.date({ label: 'Date' }),
        weekday: f.text({ label: 'Weekday' }),
        time: f.text({ label: 'Time' }),
      },
    }),
  },
  compute: ({ expression, after, afterTime, count }) => {
    let e = expression.trim().toLowerCase();
    if (Object.hasOwn(MACROS, e)) e = MACROS[e];
    const p = e.split(/\s+/);
    check(
      p.length === 5,
      'A cron expression has five fields: minute, hour, day of month, month, and day of week.',
      'expression',
    );
    const mins = field(p[0], 'Minute', 0, 59);
    const hrs = field(p[1], 'Hour', 0, 23);
    const doms = new Set(field(p[2], 'Day of month', 1, 31));
    const months = new Set(field(p[3], 'Month', 1, 12, MONTH_KEYS, 1));
    const dows = new Set(field(p[4], 'Day of week', 0, 7, DAYS).map((d) => d % 7));
    const either = p[2][0] !== '*' && p[4][0] !== '*';
    const slots: number[] = [];
    for (const h of hrs) for (const m of mins) slots.push(h * 60 + m);

    const start = parseDate(after);
    const t0 = readClock(afterTime, 'afterTime');
    const d0 = dayNumber(after);
    const runs: { date: string; weekday: string; time: string }[] = [];
    let first = 0;
    // Fifty years is enough to cross the skipped leap day of a century year.
    for (let k = 0; k < 12 * 50 && runs.length < count; k++) {
      const year = start.year + Math.floor((start.month - 1 + k) / 12);
      const month = ((start.month - 1 + k) % 12) + 1;
      if (year > 9999) break;
      if (!months.has(month)) continue;
      const m0 = dayNumber(ymd(year, month, 1));
      const len = daysInMonth(year, month);
      for (let d = k === 0 ? start.day : 1; d <= len && runs.length < count; d++) {
        const n = m0 + d - 1;
        const byDate = doms.has(d);
        const byDay = dows.has((dow(n) + 1) % 7);
        if (!(either ? byDate || byDay : byDate && byDay)) continue;
        for (const s of slots) {
          if (n === d0 && s <= t0) continue;
          if (!runs.length) first = (n - d0) * 1440 + s - t0;
          runs.push({ date: fromDayNumber(n), weekday: dayName(n), time: clock24(s) });
          if (runs.length === count) break;
        }
      }
    }
    check(
      runs.length,
      'This schedule never runs in the next 50 years. Check the day and month fields.',
      'expression',
    );
    return {
      next: `${runs[0].date} ${runs[0].time}`,
      wait: spelled(first * 60),
      perDay: slots.length,
      runs,
    };
  },
  examples: [
    {
      title: 'Weekday mornings',
      inputs: { expression: '30 9 * * 1-5', after: '2027-01-01', afterTime: '10:00' },
      outputs: {
        next: '2027-01-04 09:30',
        wait: '2 d 23 h 30 min',
        runs: [
          { date: '2027-01-04', weekday: 'Monday' },
          { date: '2027-01-05' },
          { date: '2027-01-06' },
          { date: '2027-01-07' },
          { date: '2027-01-08' },
        ],
      },
    },
    {
      title: 'Every 15 minutes in a window',
      inputs: { expression: '*/15 8-9 * * *', after: '2027-03-10', afterTime: '09:20', count: 4 },
      outputs: {
        perDay: 8,
        runs: [
          { time: '09:30' },
          { time: '09:45' },
          { date: '2027-03-11', time: '08:00' },
          { time: '08:15' },
        ],
      },
    },
    {
      title: 'Leap days only',
      inputs: { expression: '0 0 29 2 *', after: '2027-01-01', count: 3 },
      outputs: { runs: [{ date: '2028-02-29' }, { date: '2032-02-29' }, { date: '2036-02-29' }] },
    },
    {
      title: 'Dates or Mondays',
      inputs: { expression: '0 12 1,15 * MON', after: '2027-01-01' },
      outputs: {
        runs: [
          { date: '2027-01-01' },
          { date: '2027-01-04' },
          { date: '2027-01-11' },
          { date: '2027-01-15' },
          { date: '2027-01-18' },
        ],
      },
    },
    {
      title: 'Monthly shortcut',
      inputs: { expression: '@monthly', after: '2027-11-15', count: 3 },
      outputs: { runs: [{ date: '2027-12-01' }, { date: '2028-01-01' }, { date: '2028-02-01' }] },
    },
    {
      title: 'Sunday as 7',
      inputs: { expression: '5 4 * * 7', after: '2027-01-01', count: 1 },
      outputs: { next: '2027-01-03 04:05' },
    },
  ],
  refusals: [
    { inputs: { expression: '0 0 30 2 *', after: '2027-01-01' }, message: 'never runs' },
    { inputs: { expression: '61 * * * *', after: '2027-01-01' }, message: 'Minute' },
  ],
});
