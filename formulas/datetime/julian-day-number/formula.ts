import { check, dayNumber, defineFormula, f, fromDayNumber } from 'formulast';
import { clock24, dayName, FIRST_DAY, LAST_DAY, readClock } from '../_shared/clock';

const EPOCH = 2440588; // Julian day number of 1970-01-01

export default defineFormula({
  title: 'Julian day number',
  summary: 'Converts between calendar dates and the Julian day count used in astronomy.',
  about:
    'The Julian day is a continuous count of days used by astronomers. Each Julian day begins at noon, so midnight starts halfway through one. The Julian day number is the whole number for that calendar date, and the modified Julian date starts at midnight on November 17, 1858. Fill in a date, or fill in a Julian date to convert back. Dates use the Gregorian calendar throughout.',
  tags: [
    'julian day',
    'julian date',
    'jd',
    'mjd',
    'modified julian date',
    'j2000',
    'astronomy',
    'rata die',
    'what is the julian day',
  ],
  equation: 'JD = JDN − 0.5 + hours ÷ 24\nMJD = JD − 2400000.5\nJ2000.0 = JD 2451545.0',
  sources: [
    {
      title: 'U.S. Naval Observatory, Julian Date Converter',
      url: 'https://aa.usno.navy.mil/data/JulianDate',
    },
  ],
  solve: { inputs: ['date', 'julian'], count: 1 },
  inputs: {
    date: f.optional(f.date({ label: 'Date' })),
    julian: f.optional(f.number({ label: 'Julian date', min: 1721426, max: 5373484 })),
    time: f.text({
      label: 'Time of day (UT)',
      maxLength: 12,
      default: '00:00',
      when: { julian: null },
    }),
  },
  outputs: {
    julianDate: f.number({ label: 'Julian date', decimals: 5, grouping: false }),
    calendar: f.text({ label: 'Calendar date and time' }),
    jdn: f.integer({ label: 'Julian day number', grouping: false }),
    mjd: f.number({ label: 'Modified Julian date', decimals: 5, grouping: false }),
    sinceJ2000: f.number({ label: 'Days since J2000.0', decimals: 3 }),
    rataDie: f.integer({ label: 'Rata Die day number', grouping: false }),
    weekday: f.text({ label: 'Day of the week' }),
  },
  headline: { date: { null: 'calendar' } },
  compute: ({ date, time, julian }) => {
    check(
      (date === null) !== (julian === null),
      date === null
        ? 'Enter a date or a Julian date.'
        : 'Clear either the date or the Julian date.',
      'julian',
    );
    let minutes: number;
    if (date !== null) minutes = dayNumber(date) * 1440 + readClock(time, 'time');
    else minutes = Math.round((julian! - (EPOCH - 0.5)) * 1440);
    const day = Math.floor(minutes / 1440);
    const min = minutes - day * 1440;
    check(
      day >= FIRST_DAY && day <= LAST_DAY,
      'That is outside the supported years 1 to 9999.',
      'julian',
    );
    const mjd = day + 40587 + min / 1440;
    const julianDate = julian ?? day + EPOCH - 0.5 + min / 1440;
    return {
      julianDate,
      calendar: `${fromDayNumber(day)} ${clock24(min)}`,
      jdn: day + EPOCH,
      mjd: julian === null ? mjd : julian - 2400000.5,
      sinceJ2000: julianDate - 2451545,
      rataDie: day + 719163,
      weekday: dayName(day),
    };
  },
  examples: [
    {
      title: 'Start of 2027',
      inputs: { date: '2027-01-01' },
      outputs: { julianDate: 2461406.5, jdn: 2461407, mjd: 61406 },
      tolerance: 1e-6,
    },
    {
      title: 'J2000.0 epoch',
      inputs: { date: '2000-01-01', time: '12:00' },
      outputs: { julianDate: 2451545, sinceJ2000: 0, rataDie: 730120 },
      tolerance: 1e-6,
    },
    {
      title: 'Sputnik launch (Meeus 7.a)',
      inputs: { date: '1957-10-04', time: '19:26' },
      outputs: { julianDate: 2436116.31 },
      tolerance: 0.001,
    },
    {
      title: 'Unix epoch',
      inputs: { julian: 2440587.5 },
      outputs: { calendar: '1970-01-01 00:00', mjd: 40587, weekday: 'Thursday' },
    },
    {
      title: 'Back from a Julian date',
      inputs: { julian: 2436116.31 },
      outputs: { calendar: '1957-10-04 19:26' },
    },
  ],
  refusals: [{ inputs: {}, message: 'Enter a date' }],
});
