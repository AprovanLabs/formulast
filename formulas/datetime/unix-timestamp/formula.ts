import { check, dayNumber, defineFormula, f, readDay } from 'formulast';
import {
  dateOf,
  dayName,
  FIRST_DAY,
  LAST_DAY,
  offsetField,
  offsetMinutes,
  pad,
} from '../_shared/clock';

const SCALE = { seconds: 1000, milliseconds: 1, microseconds: 1e-3, nanoseconds: 1e-6 };
type Scale = keyof typeof SCALE;

function iso(ms: number, suffix: string) {
  const day = Math.floor(ms / 86400000);
  const r = ms - day * 86400000;
  const frac = r % 1000;
  const s = (r - frac) / 1000;
  return `${dateOf(day, 'value')}T${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}${frac ? `.${String(frac).padStart(3, '0')}` : ''}${suffix}`;
}

export default defineFormula({
  title: 'Unix timestamp',
  summary:
    'Converts a Unix timestamp to a readable date and time, or a date and time back to a timestamp.',
  about:
    'Unix time counts seconds since midnight UTC on January 1, 1970, ignoring leap seconds. Paste a timestamp or an ISO 8601 date such as 2027-01-15 08:00. Automatic detection reads timestamps of 12 or more digits as milliseconds, 15 or more as microseconds, and 18 or more as nanoseconds. A date without its own offset is read in the chosen time zone. Precision is one millisecond.',
  tags: [
    'epoch',
    'epoch converter',
    'posix time',
    'timestamp to date',
    'iso 8601',
    'milliseconds',
    'utc',
    'what date is this timestamp',
  ],
  equation: 'timestamp = (days since 1970-01-01) × 86,400 + seconds since midnight UTC',
  sources: [
    {
      title: 'RFC 3339, Date and Time on the Internet: Timestamps',
      url: 'https://www.rfc-editor.org/rfc/rfc3339',
    },
  ],
  inputs: {
    value: f.text({
      label: 'Timestamp or date',
      maxLength: 40,
      help: 'Such as 1800000000 or 2027-01-15 08:00:00.',
    }),
    zone: offsetField('Time zone', 'UTC'),
    unit: f.choice({
      label: 'Timestamp unit',
      default: 'auto',
      advanced: true,
      options: {
        auto: 'Detect automatically',
        seconds: 'Seconds',
        milliseconds: 'Milliseconds',
        microseconds: 'Microseconds',
        nanoseconds: 'Nanoseconds',
      },
    }),
  },
  outputs: {
    local: f.text({ label: 'Date and time' }),
    seconds: f.number({ label: 'Unix seconds', grouping: false }),
    milliseconds: f.integer({ label: 'Unix milliseconds', grouping: false }),
    utc: f.text({ label: 'UTC' }),
    weekday: f.text({ label: 'Day of the week' }),
    readAs: f.text({ label: 'Input read as' }),
  },
  headline: { readAs: { 'Calendar date': 'seconds' } },
  compute: ({ value, zone, unit }) => {
    const t = value.trim();
    const off = offsetMinutes(zone);
    let ms: number;
    let readAs: string;
    const num = /^([+-]?)(\d{1,20})(?:\.(\d{1,9}))?$/.exec(t.replace(/[,_]/g, ''));
    if (num) {
      const digits = num[2].replace(/^0+/, '').length;
      const scale: Scale =
        unit !== 'auto'
          ? unit
          : digits >= 18
            ? 'nanoseconds'
            : digits >= 15
              ? 'microseconds'
              : digits >= 12
                ? 'milliseconds'
                : 'seconds';
      const k = SCALE[scale];
      const whole =
        k >= 1 ? Number(num[2]) * k : Number(BigInt(num[2]) / BigInt(Math.round(1 / k)));
      ms = Math.round(whole + (num[3] ? Number(`0.${num[3]}`) * k : 0)) * (num[1] === '-' ? -1 : 1);
      readAs = `Timestamp in ${scale}`;
    } else {
      const m =
        /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
          t,
        );
      check(
        m && readDay(m[1]),
        'Enter a Unix timestamp or a date like 2027-01-15 08:00:00.',
        'value',
      );
      const [h, mi, s] = [+(m[2] ?? 0), +(m[3] ?? 0), +(m[4] ?? 0)];
      check(h < 24 && mi < 60 && s < 60, 'The time of day is out of range.', 'value');
      let given = off;
      if (m[6]) {
        const z = m[6].replace(':', '');
        given =
          z.toUpperCase() === 'Z'
            ? 0
            : (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +(z.slice(3, 5) || 0));
        check(Math.abs(given) < 1440, 'The UTC offset is out of range.', 'value');
      }
      const frac = m[5] ? +m[5].slice(0, 3).padEnd(3, '0') : 0;
      ms = dayNumber(m[1]) * 86400000 + ((h * 60 + mi - given) * 60 + s) * 1000 + frac;
      readAs = 'Calendar date';
    }
    const lo = FIRST_DAY * 86400000 + 86400000;
    const hi = LAST_DAY * 86400000;
    check(
      ms >= lo && ms < hi,
      'That moment is outside the supported years 1 to 9999. Check the timestamp unit.',
      'value',
    );
    const localMs = ms + off * 60000;
    return {
      local: iso(localMs, off === 0 ? 'Z' : zone.slice(3)),
      seconds: ms / 1000,
      milliseconds: ms,
      utc: iso(ms, 'Z'),
      weekday: dayName(Math.floor(localMs / 86400000)),
      readAs,
    };
  },
  examples: [
    {
      title: '1.8 billion seconds',
      inputs: { value: '1800000000' },
      outputs: { utc: '2027-01-15T08:00:00Z', weekday: 'Friday', milliseconds: 1800000000000 },
    },
    {
      title: 'Milliseconds in New York',
      inputs: { value: '1700000000123', zone: 'UTC-05:00' },
      outputs: {
        utc: '2023-11-14T22:13:20.123Z',
        local: '2023-11-14T17:13:20.123-05:00',
        seconds: 1700000000.123,
      },
      tolerance: 0.0005,
    },
    {
      title: 'A date to a timestamp',
      inputs: { value: '2027-01-01' },
      outputs: { seconds: 1798761600 },
      tolerance: 0,
    },
    {
      title: 'A date with its own offset',
      inputs: { value: '2027-07-04T12:00:00-04:00' },
      outputs: { seconds: 1814716800, utc: '2027-07-04T16:00:00Z' },
      tolerance: 0,
    },
    {
      title: 'The 32-bit limit',
      inputs: { value: '2147483647' },
      outputs: { utc: '2038-01-19T03:14:07Z' },
    },
    {
      title: 'Before 1970',
      inputs: { value: '-86400' },
      outputs: { utc: '1969-12-31T00:00:00Z', weekday: 'Wednesday' },
    },
  ],
  refusals: [{ inputs: { value: '2027-02-30' }, message: 'Enter a Unix timestamp' }],
});
