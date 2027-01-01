import { check, defineFormula, f, sum } from 'formulast';
import { nameOf } from '../_shared/common';

/** Minutes after midnight from "9:30", "17:45", "5pm", or "9:30 AM". "24:00" is 1440. */
function clock(text: string, row: number): number {
  const m = /^(\d{1,2})(?::?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i.exec(text.trim());
  const bad = `Row ${row}: write times like 08:30, 17:45, or 5:45 pm.`;
  check(m, bad, 'shifts');
  let h = +m[1];
  const min = +(m[2] ?? 0);
  check(min < 60, bad, 'shifts');
  if (m[3]) {
    check(h >= 1 && h <= 12, bad, 'shifts');
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else check(h < 24 || (h === 24 && min === 0), bad, 'shifts');
  return h * 60 + min;
}

const hm = (mins: number) => `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;

export default defineFormula({
  title: 'Time card hours',
  summary: 'Adds up the hours on a time card from start and end times, less unpaid breaks.',
  about:
    'Enter when each shift started and ended, in 24-hour or am/pm form, and any unpaid break. A shift that ends earlier than it starts is treated as running past midnight. Write 00:00 to 24:00 for a full 24-hour shift. Add an hourly rate to estimate gross pay. Every hour is paid at the same rate here, so overtime premiums and rounding rules from your employer are not applied.',
  tags: [
    'timesheet',
    'time card',
    'hours worked',
    'work hours',
    'clock in',
    'payroll',
    'shift',
    'weekly hours',
    'how many hours did i work',
  ],
  equation: 'hours = (end − start − break) ÷ 60\npay = total hours × hourly rate',
  inputs: {
    shifts: f.table({
      label: 'Shifts',
      min: 1,
      max: 62,
      help: 'Times such as 08:30, 17:45, or 5:45 pm.',
      columns: {
        day: f.text({ label: 'Day', maxLength: 30, default: '' }),
        start: f.text({ label: 'Start', maxLength: 12 }),
        end: f.text({ label: 'End', maxLength: 12 }),
        breakMinutes: f.integer({ label: 'Break', unit: 'min', min: 0, max: 1440, default: 0 }),
      },
    }),
    rate: f.optional(f.money({ label: 'Hourly rate', min: 0, max: 1e5 })),
  },
  outputs: {
    totalHours: f.number({ label: 'Total hours', unit: 'h', decimals: 2 }),
    hoursMinutes: f.text({ label: 'Hours and minutes' }),
    pay: f.optional(f.money({ label: 'Gross pay' })),
    averageShift: f.number({ label: 'Average shift', unit: 'h', decimals: 2 }),
    daily: f.table({
      label: 'By shift',
      columns: {
        day: f.text({ label: 'Day' }),
        worked: f.text({ label: 'Worked' }),
        hours: f.number({ label: 'Decimal hours', decimals: 2 }),
      },
    }),
  },
  compute: ({ shifts, rate }) => {
    const mins = shifts.map((s, i) => {
      const diff = clock(s.end, i + 1) - (clock(s.start, i + 1) % 1440);
      const span = diff < 0 ? diff + 1440 : diff;
      check(s.breakMinutes <= span, `Row ${i + 1}: the break is longer than the shift.`, 'shifts');
      return span - s.breakMinutes;
    });
    const total = sum(mins);
    return {
      totalHours: total / 60,
      hoursMinutes: hm(total),
      pay: rate === null ? null : (total / 60) * rate,
      averageShift: total / 60 / mins.length,
      daily: shifts.map((s, i) => ({
        day: nameOf(s.day, i, 'Shift'),
        worked: hm(mins[i]),
        hours: mins[i] / 60,
      })),
    };
  },
  examples: [
    {
      title: 'A standard week',
      inputs: {
        rate: 22,
        shifts: [
          { day: 'Mon', start: '08:30', end: '17:00', breakMinutes: 30 },
          { day: 'Tue', start: '08:45', end: '17:15', breakMinutes: 30 },
          { day: 'Wed', start: '09:00', end: '18:00', breakMinutes: 45 },
          { day: 'Thu', start: '08:30', end: '16:45', breakMinutes: 30 },
          { day: 'Fri', start: '08:00', end: '14:30', breakMinutes: 0 },
        ],
      },
      // 8 + 8 + 8.25 + 7.75 + 6.5
      outputs: { totalHours: 38.5, hoursMinutes: '38:30', pay: 847, averageShift: 7.7 },
    },
    {
      title: 'Overnight shift',
      inputs: {
        shifts: [{ day: 'Saturday', start: '10:00 pm', end: '6:30 am', breakMinutes: 30 }],
      },
      outputs: { totalHours: 8, pay: null },
    },
    {
      title: 'A full day ending at 24:00',
      inputs: {
        rate: 20,
        shifts: [{ day: 'Sat', start: '00:00', end: '24:00', breakMinutes: 0 }],
      },
      outputs: { totalHours: 24, hoursMinutes: '24:00', pay: 480 },
    },
    {
      title: 'Evening shift ending at 24:00',
      inputs: { shifts: [{ start: '18:00', end: '24:00' }] },
      outputs: { totalHours: 6 },
    },
    {
      title: 'Across noon',
      inputs: { shifts: [{ day: 'Sunday', start: '11am', end: '12:20pm', breakMinutes: 0 }] },
      outputs: { hoursMinutes: '1:20' },
    },
  ],
  refusals: [
    {
      inputs: { shifts: [{ day: 'Mon', start: '25:00', end: '17:00', breakMinutes: 0 }] },
      message: 'write times like',
    },
    {
      inputs: { shifts: [{ day: 'Mon', start: '9:00', end: '9:30', breakMinutes: 45 }] },
      message: 'longer than the shift',
    },
  ],
});
