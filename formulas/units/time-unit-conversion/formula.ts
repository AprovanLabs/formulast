import { converter } from '../_shared/convert';

const DAY = 86400;

export default converter({
  title: 'Time conversion',
  summary: 'Converts lengths of time between units from nanoseconds to centuries.',
  about:
    'Converts a span of time from one unit to another. A day here is always 24 hours. Because calendar months and years vary, each longer unit states its length: a common year is 365 days, a Julian year is 365.25 days, and an average month is a twelfth of a Julian year. To count between actual dates, use the date difference tool.',
  tags: [
    'time conversion',
    'seconds to hours',
    'minutes to hours',
    'hours to days',
    'days to years',
    'milliseconds',
    'nanoseconds',
    'weeks to months',
    'how many seconds in a day',
    'how many hours in a year',
  ],
  label: 'Time',
  units: {
    ns: ['Nanoseconds', 'ns', 1e-9],
    us: ['Microseconds', 'µs', 1e-6],
    ms: ['Milliseconds', 'ms', 1e-3],
    s: ['Seconds', 's', 1],
    min: ['Minutes', 'min', 60],
    h: ['Hours', 'h', 3600],
    d: ['Days', 'd', DAY],
    wk: ['Weeks', 'wk', 7 * DAY],
    mo30: ['Months of 30 days', '30-day mo', 30 * DAY],
    mo: ['Average months of 30.4375 days', 'mo', (365.25 * DAY) / 12],
    yr: ['Years of 365 days', 'yr', 365 * DAY],
    jyr: ['Julian years of 365.25 days', 'a', 365.25 * DAY],
    dec: ['Decades of 3,652.5 days', 'decade', 3652.5 * DAY],
    cen: ['Centuries of 36,525 days', 'century', 36525 * DAY],
  },
  examples: [
    {
      title: 'Seconds in a day',
      inputs: { value: 1, from: 'd', to: 's' },
      outputs: { result: 86400 },
    },
    {
      title: 'A million seconds in days',
      inputs: { value: 1000000, from: 's', to: 'd' },
      outputs: { result: 11.574074 },
      tolerance: 0.000001,
    },
    {
      title: 'Hours in a year',
      inputs: { value: 1, from: 'yr', to: 'h' },
      outputs: { result: 8760 },
    },
    {
      title: 'Seconds in a 365-day year',
      inputs: { value: 1, from: 'yr', to: 's' },
      outputs: { result: 31536000 },
    },
    {
      title: 'Milliseconds to minutes',
      inputs: { value: 90000, from: 'ms', to: 'min' },
      outputs: { result: 1.5 },
    },
    {
      title: 'A Julian year in seconds',
      inputs: { value: 1, from: 'jyr', to: 's' },
      outputs: { result: 31557600 },
    },
  ],
});
