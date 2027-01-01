import { dayNumber, defineFormula, f } from 'formulast';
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

const shiftText = (d: number) =>
  d === 0
    ? 'Same day'
    : d === 1
      ? 'Next day'
      : d === -1
        ? 'Previous day'
        : d > 0
          ? `${d} days later`
          : `${-d} days earlier`;

export default defineFormula({
  title: 'Time zone converter',
  summary:
    'Converts a date and time between two fixed UTC offsets and lines up the hours of the day.',
  about:
    'Pick the UTC offset in effect at each place on that date. Cities in the list sit at their standard-time offset, so during daylight saving time choose the offset one hour later. For example, New York is UTC−05:00 in winter and UTC−04:00 in summer. The hour-by-hour table helps find a meeting time that suits both sides.',
  tags: [
    'time zone',
    'timezone converter',
    'utc offset',
    'gmt',
    'world clock',
    'time difference',
    'meeting planner',
    'utc',
    'what time is it there',
  ],
  equation: 'target time = source time − source offset + target offset',
  inputs: {
    date: f.date({ label: 'Date' }),
    time: f.text({ label: 'Time', maxLength: 12, help: 'Such as 09:30 or 9:30 am.' }),
    from: offsetField('From', undefined, false),
    to: offsetField('To'),
  },
  outputs: {
    converted: f.text({ label: 'Converted time' }),
    convertedDate: f.date({ label: 'Date there' }),
    weekday: f.text({ label: 'Day of the week there' }),
    converted12: f.text({ label: '12-hour time' }),
    dayShift: f.text({ label: 'Day change' }),
    difference: f.number({
      label: 'Hours ahead',
      unit: 'h',
      help: 'Negative when the target is behind.',
    }),
    utc: f.text({ label: 'In UTC' }),
    hours: f.table({
      label: 'Hour by hour',
      columns: {
        source: f.text({ label: 'From' }),
        target: f.text({ label: 'To' }),
        day: f.text({ label: 'Day' }),
      },
    }),
  },
  compute: ({ date, time, from, to }) => {
    const d0 = dayNumber(date);
    const a = offsetMinutes(from);
    const diff = offsetMinutes(to) - a;
    const src = d0 * 1440 + readClock(time, 'time');
    const t = split(src + diff);
    const u = split(src - a);
    return {
      converted: clock24(t.minute),
      convertedDate: dateOf(t.day, 'date'),
      weekday: dayName(t.day),
      converted12: clock12(t.minute),
      dayShift: shiftText(t.day - d0),
      difference: diff / 60,
      utc: `${dateOf(u.day, 'date')}T${clock24(u.minute)}Z`,
      hours: Array.from({ length: 24 }, (_, h) => {
        const x = split(d0 * 1440 + h * 60 + diff);
        return { source: clock24(h * 60), target: clock24(x.minute), day: shiftText(x.day - d0) };
      }),
    };
  },
  examples: [
    {
      title: 'New York morning in London',
      inputs: { date: '2027-01-12', time: '09:00', from: 'UTC-05:00', to: 'UTC' },
      outputs: {
        converted: '14:00',
        converted12: '2:00 PM',
        dayShift: 'Same day',
        difference: 5,
        weekday: 'Tuesday',
      },
    },
    {
      title: 'Los Angeles evening in Tokyo',
      inputs: { date: '2027-01-31', time: '6pm', from: 'UTC-08:00', to: 'UTC+09:00' },
      outputs: {
        converted: '11:00',
        convertedDate: '2027-02-01',
        dayShift: 'Next day',
        utc: '2027-02-01T02:00Z',
      },
    },
    {
      title: 'India to Chicago',
      inputs: { date: '2027-03-01', time: '08:15', from: 'UTC+05:30', to: 'UTC-06:00' },
      outputs: { converted: '20:45', convertedDate: '2027-02-28', difference: -11.5 },
    },
    {
      title: 'Across the date line',
      inputs: { date: '2027-06-01', time: '23:30', from: 'UTC-12:00', to: 'UTC+14:00' },
      outputs: { converted: '01:30', convertedDate: '2027-06-03', dayShift: '2 days later' },
    },
  ],
  refusals: [
    {
      inputs: { date: '2027-01-01', time: '24:30', from: 'UTC', to: 'UTC' },
      message: 'Write the time',
    },
  ],
});
