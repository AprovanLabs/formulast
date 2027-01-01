import { check, defineFormula, f, type JsonObject } from 'formulast';
import {
  addMonthsTo,
  civil,
  inRange,
  iso,
  OUTSIDE,
  pad,
  readStamp,
  writeStamp,
} from '../_shared/w1-cal';
import {
  balance,
  clockText,
  decimal,
  fixedUs,
  KEYS,
  parseDuration,
  US,
  words,
  writeIso,
} from './duration';

const DAYUS = 86400n * US;

export default defineFormula({
  title: 'ISO 8601 duration',
  summary:
    'Reads an ISO 8601 duration, explains it, converts it to other forms, and applies it to a timestamp.',
  about:
    'Reads durations like P1Y2M10DT2H30M, P2W, PT1.5H, and -P3D, plus written units (2 days 4 hours, where m means minutes), clock form (26:30:00), and plain seconds. Weeks may be mixed with other units. A fraction is allowed on the last unit only; for years it must make whole months, and fractional months are refused. Precision is one microsecond. Mixed signs, intervals, and the P0001-02-03 form are refused. Years and months have no fixed length, so total seconds appear only without them. A day counts as 24 hours and a week as 7 days. When applied, years and months go first together and clamp to the end of a shorter month (January 31 plus P1M is February 28), then weeks and days, then the time. A UTC offset is kept fixed, with no daylight saving shift.',
  tags: [
    'dates',
    'iso 8601',
    'duration',
    'pt1h30m',
    'parse duration',
    'duration to seconds',
    'convert seconds to iso duration',
    'period',
  ],
  sources: [
    { title: 'ISO 8601-1:2019, Date and time', url: 'https://www.iso.org/standard/70907.html' },
    {
      title: 'W3C XML Schema Part 2, appendix E: Adding durations to dateTimes',
      url: 'https://www.w3.org/TR/xmlschema-2/#adding-durations-to-dateTimes',
    },
    {
      title: 'RFC 3339, appendix C: Duration',
      url: 'https://www.rfc-editor.org/rfc/rfc3339#appendix-C',
    },
  ],
  inputs: {
    duration: f.text({
      label: 'Duration',
      maxLength: 120,
      help: 'ISO 8601 such as P1Y2M10DT2H30M, or 1 day 6 hours, 30:00:00, or a number of seconds.',
    }),
    timestamp: f.optional(
      f.text({
        label: 'Apply to timestamp',
        maxLength: 40,
        help: 'Optional, such as 2027-01-31 or 2027-01-31T08:00:00+01:00. Start the duration with a minus sign to go back.',
      }),
    ),
  },
  headline: 'lead',
  outputs: {
    iso: f.text({ label: 'ISO 8601 duration' }),
    result: f.optional(f.text({ label: 'Resulting timestamp' })),
    lead: f.text({ label: 'Lead' }),
    description: f.text({ label: 'In words' }),
    seconds: f.optional(f.number({ label: 'Total seconds', unit: 's', decimals: 6 })),
    elapsed: f.optional(
      f.number({ label: 'Seconds moved from the timestamp', unit: 's', decimals: 6 }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
    readAs: f.text({ label: 'Read as' }),
    forms: f.table({
      label: 'Other forms',
      columns: { form: f.text({ label: 'Form' }), value: f.text({ label: 'Value' }) },
    }),
    components: f.json({ label: 'Components', shape: 'object' }),
  },
  compute: ({ duration, timestamp }) => {
    const d = parseDuration(duration);
    const months = d.n.years * 12 + d.n.months;
    const us = fixedUs(d);
    const neg = d.sign < 0 ? '-' : '';
    const notes: string[] = [];
    if (d.spread) notes.push('Fractions were carried into smaller units.');
    if (months)
      notes.push('Years and months vary in length, so there is no fixed total in seconds.');

    const forms = [
      { form: 'ISO 8601', value: writeIso(d) },
      { form: 'ISO 8601, regrouped', value: writeIso(balance(d)) },
      { form: 'Words', value: words(d) },
    ];
    if (!months) {
      forms.push({ form: 'Hours:minutes:seconds', value: neg + clockText(us) });
      for (const [name, per] of [
        ['Weeks', 604800n],
        ['Days', 86400n],
        ['Hours', 3600n],
        ['Minutes', 60n],
        ['Seconds', 1n],
      ] as [string, bigint][])
        forms.push({ form: name, value: neg + decimal(us, per * US) });
      forms.push({ form: 'Milliseconds', value: neg + decimal(us, 1000n) });
    } else forms.push({ form: 'Total months', value: neg + months });

    let result: string | null = null;
    let elapsed: number | null = null;
    if (timestamp?.trim()) {
      const s = readStamp(timestamp);
      check(
        s,
        'Write the timestamp as 2027-01-31 or 2027-01-31T08:00:00Z, in years 1 to 9999.',
        'timestamp',
      );
      check(s.frac.length <= 6, 'The timestamp can have at most 6 decimal places.', 'timestamp');
      const dir = d.sign;
      const moved = months ? addMonthsTo(s.day, dir * months, 'timestamp') : s.day;
      if (civil(moved)[2] !== civil(s.day)[2])
        notes.push(`Clamped to ${iso(moved)}, the end of a shorter month.`);
      const startUs = BigInt(s.sec ?? 0) * US + BigInt(s.frac.padEnd(6, '0'));
      const total = startUs + BigInt(dir) * us;
      let shift = total / DAYUS;
      let rem = total - shift * DAYUS;
      if (rem < 0n) {
        rem += DAYUS;
        shift -= 1n;
      }
      const day = moved + Number(shift);
      check(inRange(day), OUTSIDE, 'timestamp');
      const timed =
        s.sec !== null || d.n.hours > 0 || d.n.minutes > 0 || d.n.seconds > 0 || d.micro > 0;
      const micro = Number(rem % US);
      result = writeStamp({
        day,
        sec: timed ? Number(rem / US) : null,
        frac: micro ? pad(micro, 6).replace(/0+$/, '') : '',
        off: s.off,
      });
      elapsed = Number(BigInt(moved - s.day) * DAYUS + BigInt(dir) * us) / 1e6;
    }

    const components: JsonObject = { negative: d.sign < 0 };
    for (const k of KEYS) components[k] = k === 'seconds' ? d.n.seconds + d.micro / 1e6 : d.n[k];
    return {
      iso: writeIso(d),
      result,
      lead: result ? 'result' : 'iso',
      description: words(d),
      seconds: months ? null : (d.sign * Number(us)) / 1e6,
      elapsed,
      note: notes.length ? notes.join(' ') : null,
      readAs: d.form,
      forms,
      components,
    };
  },
  examples: [
    {
      title: 'Classic ISO 8601 example',
      inputs: { duration: 'P3Y6M4DT12H30M5S', timestamp: '2027-01-15T09:00:00Z' },
      outputs: {
        description: '3 years, 6 months, 4 days, 12 hours, 30 minutes and 5 seconds',
        result: '2030-07-19T21:30:05Z',
        seconds: null,
      },
    },
    {
      title: 'One month after January 31',
      inputs: { duration: 'P1M', timestamp: '2000-01-31' },
      outputs: { result: '2000-02-29', elapsed: 2505600 },
    },
    {
      title: 'Video length in seconds',
      inputs: { duration: 'PT1H2M10S' },
      outputs: { seconds: 3730 },
    },
    {
      title: 'Negative fractional hours',
      inputs: { duration: '-PT36,5H', timestamp: '2027-03-01T12:00:00+02:00' },
      outputs: { iso: '-PT36H30M', seconds: -131400, result: '2027-02-27T23:30:00+02:00' },
    },
    {
      title: 'Written units to ISO',
      inputs: { duration: '2 weeks 3 days 90 minutes' },
      outputs: { iso: 'P2W3DT90M', seconds: 1474200 },
    },
    {
      title: 'Negative duration across a leap day',
      inputs: { duration: '-P1Y', timestamp: '2028-02-29' },
      outputs: { result: '2027-02-28', description: 'minus 1 year' },
    },
  ],
  refusals: [
    { inputs: { duration: 'P1.5M' }, message: 'no fixed length' },
    { inputs: { duration: 'P2H' }, message: 'Put T before' },
  ],
});
