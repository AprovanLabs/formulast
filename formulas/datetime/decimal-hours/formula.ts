import { check, defineFormula, f } from 'formulast';
import { hms, readDuration } from '../_shared/duration';

export default defineFormula({
  title: 'How do hours and minutes convert to decimal?',
  summary: 'Converts between hours and minutes and the decimal hours used on timesheets.',
  about:
    'Payroll and billing systems often want 7.75 hours where a clock shows 7:45. Type a time with a colon or with units to get decimal hours, or type a plain decimal number to get hours and minutes. Rounding to the nearest 6 or 15 minutes follows common billing and timekeeping increments.',
  tags: [
    'decimal hours',
    'minutes to decimal',
    'hours to decimal',
    'timesheet',
    'payroll',
    'billable hours',
    'time conversion',
    'hh:mm',
  ],
  equation: 'decimal hours = hours + minutes ÷ 60\nminutes = (decimal hours − whole hours) × 60',
  inputs: {
    time: f.text({
      label: 'Time',
      maxLength: 40,
      help: 'Enter 7:45 or 7h 45m to get decimal hours, or 7.75 to get hours and minutes.',
    }),
    rounding: f.choice({
      label: 'Round to nearest',
      default: 'none',
      options: {
        none: 'No rounding',
        m1: '1 minute',
        m5: '5 minutes',
        m6: '6 minutes (0.1 h)',
        m15: '15 minutes',
        m30: '30 minutes',
      },
    }),
  },
  outputs: {
    answer: f.text({ label: 'Converted' }),
    decimalHours: f.number({ label: 'Decimal hours', unit: 'h', decimals: 2 }),
    hoursMinutes: f.text({ label: 'Hours and minutes' }),
    totalMinutes: f.number({ label: 'Total minutes', unit: 'min', decimals: 2 }),
    table: f.table({
      label: 'Minutes to decimal hours',
      columns: {
        minutes: f.integer({ label: 'Minutes' }),
        hours: f.number({ label: 'Hours', decimals: 2 }),
      },
    }),
  },
  compute: ({ time, rounding }) => {
    const t = time.trim();
    check(t, 'Enter a time such as 7:45 or 7.75.', 'time');
    const plain = /^(\d{1,7}(\.\d{0,6})?|\.\d{1,6})$/.test(t);
    let s = plain ? +t * 3600 : readDuration(t, 'time');
    if (rounding !== 'none') {
      const step = +rounding.slice(1) * 60;
      s = Math.round(s / step + 1e-9) * step;
    }
    const hoursMinutes = hms(s, false);
    const decimalHours = s / 3600;
    return {
      answer: !plain ? `${decimalHours.toFixed(2)} hours` : hoursMinutes,
      decimalHours,
      hoursMinutes,
      totalMinutes: s / 60,
      table: [5, 6, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => ({
        minutes: m,
        hours: m / 60,
      })),
    };
  },
  examples: [
    {
      title: 'A workday in decimal',
      inputs: { time: '7:45' },
      outputs: { decimalHours: 7.75, answer: '7.75 hours', totalMinutes: 465 },
    },
    {
      title: 'Decimal back to the clock',
      inputs: { time: '3.4' },
      outputs: { hoursMinutes: '3:24', answer: '3:24' },
    },
    {
      title: 'Rounded to a quarter hour',
      inputs: { time: '8h 8m', rounding: 'm15' },
      outputs: { decimalHours: 8.25 },
    },
    {
      title: 'Minutes only',
      inputs: { time: '100 min' },
      outputs: { hoursMinutes: '1:40', decimalHours: 1.666667 },
    },
  ],
  refusals: [{ inputs: { time: '7:75' }, message: 'Could not read' }],
});
