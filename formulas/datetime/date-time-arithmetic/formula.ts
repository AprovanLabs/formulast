import { check, dayNumber, defineFormula, f, MONTHS, parseDate } from 'formulast';
import {
  clock12,
  clock24,
  dateOf,
  dayName,
  offsetField,
  offsetMinutes,
  readClock,
  split,
} from '../_shared/clock';
import { hms, spelled } from '../_shared/duration';

const amount = (label: string, unit: string, max: number) =>
  f.number({ label, unit, min: 0, max, default: 0, when: { mode: ['add', 'subtract'] } });
const OFFSETS = offsetField('').spec.options as Record<string, string>;
const moment = (date: string, time: string, field: string) =>
  dayNumber(date) * 1440 + readClock(time, field);

export default defineFormula({
  title: 'Date and time arithmetic',
  summary:
    'Adds time to a date and clock time, subtracts it, or measures the span between two moments.',
  about:
    'Use this for deadlines counted in hours, overnight shifts, and countdowns that cross midnight. Every day is treated as 24 hours. If a clock change falls inside the period, or the two moments are in different time zones, set the UTC offset in effect at the start and at the result or end under More options. Results are to the minute.',
  tags: [
    'date time calculator',
    'add hours to time',
    'hours between two dates',
    'time from now',
    'hours from now',
    'what time will it be',
    'elapsed time',
    'duration',
    'subtract hours',
    'datetime',
  ],
  headline: { mode: { between: 'span' } },
  inputs: {
    mode: f.choice({
      label: 'What to work out',
      default: 'add',
      options: { add: 'Add time', subtract: 'Subtract time', between: 'Time between two moments' },
    }),
    startDate: f.date({ label: 'Start date' }),
    startTime: f.text({ label: 'Start time', maxLength: 12, help: 'Like 14:30 or 2:30 pm.' }),
    days: amount('Days', 'days', 100000),
    hours: amount('Hours', 'h', 1000000),
    minutes: amount('Minutes', 'min', 10000000),
    endDate: f.optional(f.date({ label: 'End date', when: { mode: 'between' } })),
    endTime: f.optional(f.text({ label: 'End time', maxLength: 12, when: { mode: 'between' } })),
    startOffset: f.choice<string>({
      label: 'UTC offset at the start',
      help: 'Only needed when clocks change or the moments are in different zones.',
      options: OFFSETS,
      default: 'UTC',
      advanced: true,
    }),
    endOffset: f.choice<string>({
      label: 'UTC offset at the result',
      help: 'The offset in effect at the moment worked out. When subtracting, that moment comes before the start.',
      options: { same: 'Same as the start', ...OFFSETS },
      default: 'same',
      advanced: true,
      follows: {
        mode: {
          between: {
            label: 'UTC offset at the end',
            help: 'The offset in effect at the end date and time.',
          },
        },
      },
    }),
  },
  outputs: {
    result: f.optional(f.text({ label: 'Result' })),
    span: f.text({ label: 'Elapsed time' }),
    date: f.optional(f.date({ label: 'Date' })),
    time24: f.optional(f.text({ label: 'Time, 24-hour' })),
    time12: f.optional(f.text({ label: 'Time, 12-hour' })),
    iso: f.optional(f.text({ label: 'ISO 8601' })),
    totalHours: f.number({ label: 'Total hours', unit: 'h', decimals: 2 }),
    hoursMinutes: f.text({ label: 'Hours and minutes' }),
    totalMinutes: f.integer({ label: 'Total minutes', unit: 'min' }),
    totalDays: f.number({ label: 'Total days', unit: 'days', decimals: 3 }),
  },
  compute: ({
    mode,
    startDate,
    startTime,
    days,
    hours,
    minutes,
    endDate,
    endTime,
    startOffset,
    endOffset,
  }) => {
    const o1 = offsetMinutes(startOffset);
    const zone = endOffset === 'same' ? startOffset : endOffset;
    const o2 = offsetMinutes(zone);
    const start = moment(startDate, startTime, 'startTime') - o1;
    let elapsed: number;
    let end: number;
    if (mode === 'between') {
      check(endDate, 'Enter the end date.', 'endDate');
      check(endTime?.trim(), 'Enter the end time.', 'endTime');
      end = moment(endDate, endTime!, 'endTime') - o2;
      elapsed = end - start;
      check(elapsed >= 0, 'The end must come after the start.', 'endDate');
    } else {
      elapsed = Math.round(days * 1440 + hours * 60 + minutes);
      end = start + (mode === 'add' ? elapsed : -elapsed);
    }
    const totals = {
      span: spelled(elapsed * 60),
      totalHours: elapsed / 60,
      hoursMinutes: hms(elapsed * 60, false),
      totalMinutes: elapsed,
      totalDays: elapsed / 1440,
    };
    if (mode === 'between')
      return { result: null, date: null, time24: null, time12: null, iso: null, ...totals };
    const { day, minute } = split(end + o2);
    const date = dateOf(day, 'startDate');
    const { year, month, day: d } = parseDate(date);
    const zoned = o1 !== 0 || o2 !== 0;
    const suffix = !zoned ? '' : o2 === 0 ? 'Z' : zone.slice(3);
    return {
      result: `${dayName(day)}, ${MONTHS[month - 1]} ${d}, ${year}, ${clock12(minute)}${zoned ? ` ${zone}` : ''}`,
      date,
      time24: clock24(minute),
      time12: clock12(minute),
      iso: `${date}T${clock24(minute)}${suffix}`,
      ...totals,
    };
  },
  examples: [
    {
      title: '36 hours from Friday night',
      inputs: { startDate: '2027-01-15', startTime: '22:30', hours: 36 },
      outputs: {
        iso: '2027-01-17T10:30',
        time12: '10:30 AM',
        result: 'Sunday, January 17, 2027, 10:30 AM',
        totalDays: 1.5,
      },
    },
    {
      title: 'Across a leap day',
      inputs: { startDate: '2028-02-28', startTime: '8:15 pm', days: 1, hours: 6, minutes: 50 },
      outputs: { iso: '2028-03-01T03:05', totalMinutes: 1850 },
    },
    {
      title: '72 hours before a flight',
      inputs: { mode: 'subtract', startDate: '2027-01-02', startTime: '07:00', hours: 72 },
      outputs: { iso: '2026-12-30T07:00', date: '2026-12-30' },
    },
    {
      title: 'An overnight shift',
      inputs: {
        mode: 'between',
        startDate: '2027-03-05',
        startTime: '19:45',
        endDate: '2027-03-06',
        endTime: '07:15',
      },
      outputs: { span: '11 h 30 min', totalHours: 11.5, hoursMinutes: '11:30' },
    },
    {
      title: 'Over a spring clock change',
      inputs: {
        mode: 'between',
        startDate: '2027-03-13',
        startTime: '20:00',
        endDate: '2027-03-14',
        endTime: '08:00',
        startOffset: 'UTC-06:00',
        endOffset: 'UTC-05:00',
      },
      outputs: { totalHours: 11 },
    },
    {
      title: 'Adding time across a clock change',
      inputs: {
        startDate: '2027-03-13',
        startTime: '20:00',
        hours: 12,
        startOffset: 'UTC-06:00',
        endOffset: 'UTC-05:00',
      },
      outputs: { iso: '2027-03-14T09:00-05:00' },
    },
    {
      title: 'Subtracting back across a clock change',
      inputs: {
        mode: 'subtract',
        startDate: '2027-03-14',
        startTime: '09:00',
        hours: 12,
        startOffset: 'UTC-05:00',
        endOffset: 'UTC-06:00',
      },
      outputs: { iso: '2027-03-13T20:00-06:00', time12: '8:00 PM' },
    },
    {
      title: 'Keeping one offset',
      inputs: { startDate: '2027-01-15', startTime: '10:00', hours: 2, startOffset: 'UTC-06:00' },
      outputs: {
        iso: '2027-01-15T12:00-06:00',
        result: 'Friday, January 15, 2027, 12:00 PM UTC-06:00',
      },
    },
  ],
  refusals: [
    {
      inputs: {
        mode: 'between',
        startDate: '2027-03-05',
        startTime: '10:00',
        endDate: '2027-03-04',
        endTime: '10:00',
      },
      message: 'after the start',
    },
  ],
});
