import { defineFormula, f, fromDayNumber } from 'formulast';
import { clock, julian, readClock, utcOffset } from '../_shared/common';
import { illumination, lunation, phaseTime } from './phases';

const MAIN = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
const BETWEEN = ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent'];
const kind = (q: number) => ((q % 4) + 4) % 4;

export default defineFormula({
  title: 'Moon phase',
  summary:
    'Names the moon’s phase on a given date, with its illumination and the dates of coming phases.',
  about:
    'The moon runs through its phases about every 29.5 days. A date takes the name of a new moon, quarter, or full moon when that instant falls within the same calendar day, and an in-between name otherwise. Phase times use the main terms of Jean Meeus’s method and usually land within a few minutes of almanac values between 1900 and 2100. Illumination is good to about one percent.',
  tags: [
    'moon phase',
    'lunar phase',
    'full moon',
    'new moon',
    'moon',
    'lunar calendar',
    'astronomy',
    'illumination',
    'when is the next full moon',
  ],
  equation:
    'mean phase JDE = 2451550.09766 + 29.530588861·k\nilluminated fraction = (1 + cos i) ÷ 2',
  sources: [{ title: 'Jean Meeus, Astronomical Algorithms, 2nd ed. (1998), chapters 48 and 49' }],
  inputs: {
    date: f.date({ label: 'Date' }),
    time: f.text({ label: 'Local time', maxLength: 5, default: '12:00', help: '24-hour clock.' }),
    utcOffset: utcOffset(),
  },
  outputs: {
    phase: f.text({ label: 'Phase' }),
    illuminated: f.percent({ label: 'Illuminated', decimals: 0 }),
    age: f.number({ label: 'Days since new moon', unit: 'days', decimals: 1 }),
    trend: f.text({ label: 'Trend' }),
    nextFull: f.date({ label: 'Next full moon' }),
    nextNew: f.date({ label: 'Next new moon' }),
    cycle: f.number({
      label: 'Progress through the cycle',
      help: '0 is new, 0.5 is full, 1 is new again.',
      decimals: 3,
    }),
    upcoming: f.table({
      label: 'Coming phases',
      columns: {
        phase: f.text({ label: 'Phase' }),
        date: f.date({ label: 'Date' }),
        time: f.text({ label: 'Local time' }),
      },
    }),
  },
  compute: ({ date, time, utcOffset: off }) => {
    const start = julian(date) - off / 24;
    const jd = start + readClock(time) / 1440;
    let q = Math.floor(lunation(jd) * 4) - 1;
    while (phaseTime(q + 1) <= jd) q++;
    const before = phaseTime(q);
    const after = phaseTime(q + 1);
    const local = (j: number) => {
      const m = Math.round((j + off / 24 - 2440587.5) * 1440);
      return { date: fromDayNumber(Math.floor(m / 1440)), time: clock(m) };
    };
    const today = (j: number) => j >= start && j < start + 1;
    const phase = today(before)
      ? MAIN[kind(q)]
      : today(after)
        ? MAIN[kind(q + 1)]
        : BETWEEN[kind(q)];
    const next = (want: number) => {
      let n = q + 1;
      while (kind(n) !== want) n++;
      return local(phaseTime(n)).date;
    };
    return {
      phase,
      illuminated: illumination(jd) * 100,
      age: jd - phaseTime(q - kind(q)),
      trend: kind(q) < 2 ? 'Waxing' : 'Waning',
      nextFull: next(2),
      nextNew: next(0),
      cycle: (kind(q) + (jd - before) / (after - before)) / 4,
      upcoming: [1, 2, 3, 4].map((i) => ({ phase: MAIN[kind(q + i)], ...local(phaseTime(q + i)) })),
    };
  },
  examples: [
    {
      title: 'First quarter, June 2026',
      inputs: { date: '2026-06-21', time: '12:00', utcOffset: -5 },
      outputs: { phase: 'First quarter', illuminated: 48 },
      tolerance: 1.5,
    },
    {
      title: 'Full moon of January 2026',
      inputs: { date: '2026-01-03', utcOffset: 0 },
      outputs: { phase: 'Full moon', nextNew: '2026-01-18', nextFull: '2026-02-01' },
    },
    {
      title: 'Gibbous moon in December',
      inputs: { date: '2026-12-21', utcOffset: 1 },
      outputs: { phase: 'Waxing gibbous', illuminated: 90 },
      tolerance: 1.5,
    },
    {
      title: 'Meeus’s worked example',
      inputs: { date: '1992-04-12', time: '00:00', utcOffset: 0 },
      outputs: { phase: 'Waxing gibbous', illuminated: 68 },
      tolerance: 1,
    },
  ],
});
