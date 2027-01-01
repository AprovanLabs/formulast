import { defineFormula, f, round } from 'formulast';
import { hms, readDuration, spelled } from '../_shared/duration';

export default defineFormula({
  title: 'Duration arithmetic',
  summary: 'Adds and subtracts lengths of time and can multiply or divide the total.',
  about:
    'Total up race splits, video clips, flight legs, or logged work. Put one duration on each line and start a line with a minus sign to subtract it. Clock form is read as hours:minutes or hours:minutes:seconds, and written units such as 2d 4h 30m work too. A day is always 24 hours. Results are shown to the nearest second.',
  tags: [
    'add time',
    'time calculator',
    'sum hours',
    'hours and minutes',
    'subtract time',
    'duration',
    'elapsed time',
    'time math',
    'how many hours in total',
  ],
  inputs: {
    durations: f.list({
      label: 'Durations',
      of: f.text({ label: 'Duration', maxLength: 60 }),
      min: 1,
      max: 200,
      help: 'One per line, such as 1:45, 0:12:30, 2h 15m, or -0:30 to subtract.',
    }),
    multiply: f.number({ label: 'Multiply the total by', min: 0, max: 10000, default: 1 }),
    divide: f.number({ label: 'Divide the total by', min: 0.001, max: 10000, default: 1 }),
  },
  outputs: {
    total: f.text({ label: 'Total (h:mm:ss)' }),
    inWords: f.text({ label: 'Broken down' }),
    hours: f.number({ label: 'Total hours', unit: 'h', decimals: 4 }),
    minutes: f.number({ label: 'Total minutes', unit: 'min', decimals: 2 }),
    seconds: f.number({ label: 'Total seconds', unit: 's' }),
    average: f.text({ label: 'Average per line' }),
  },
  compute: ({ durations, multiply, divide }) => {
    let sum = 0;
    for (const line of durations) {
      const t = line.trim();
      const neg = t[0] === '-' || t[0] === '−';
      const v = readDuration(neg || t[0] === '+' ? t.slice(1) : t, 'durations');
      sum += neg ? -v : v;
    }
    const seconds = round((sum * multiply) / divide, 3);
    return {
      total: hms(seconds),
      inWords: spelled(seconds),
      hours: seconds / 3600,
      minutes: seconds / 60,
      seconds,
      average: hms(sum / durations.length),
    };
  },
  examples: [
    {
      title: 'Logged work less a break',
      inputs: { durations: ['2:45', '1h 50m', '3:20:30', '-0:45'] },
      outputs: { total: '7:10:30', inWords: '7 h 10 min 30 s', seconds: 25830 },
    },
    {
      title: 'Repeating a daily habit',
      inputs: { durations: ['25 min'], multiply: 365 },
      outputs: { total: '152:05:00', inWords: '6 d 8 h 5 min' },
    },
    {
      title: 'Splitting a shift',
      inputs: { durations: ['9 hours'], divide: 4 },
      outputs: { total: '2:15:00', hours: 2.25 },
    },
    {
      title: 'A negative balance',
      inputs: { durations: ['1:00', '-1:30'] },
      outputs: { total: '-0:30:00', minutes: -30 },
    },
  ],
  refusals: [{ inputs: { durations: ['soon'] }, message: 'Could not read' }],
});
