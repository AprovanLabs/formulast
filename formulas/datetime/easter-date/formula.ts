import { dayNumber, defineFormula, f, fromDayNumber } from 'formulast';
import { ymd } from '../_shared/calendar';

const div = (a: number, b: number) => Math.floor(a / b);

/** Anonymous Gregorian algorithm (Meeus/Jones/Butcher). */
function western(y: number) {
  const a = y % 19,
    b = div(y, 100),
    c = y % 100;
  const d = div(b, 4),
    e = b % 4,
    g = div(b - div(b + 8, 25) + 1, 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = div(c, 4),
    k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = div(a + 11 * h + 22 * l, 451);
  const n = h + l - 7 * m + 114;
  return dayNumber(ymd(y, div(n, 31), (n % 31) + 1));
}

/** Meeus's Julian algorithm, moved onto the Gregorian calendar. */
function orthodox(y: number) {
  const d = (19 * (y % 19) + 15) % 30;
  const e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  const n = d + e + 114;
  // After February, the Julian calendar lags by this many days.
  const lag = div(y, 100) - div(y, 400) - 2;
  return dayNumber(ymd(y, div(n, 31), (n % 31) + 1)) + lag;
}

const FEASTS: [string, number][] = [
  ['Mardi Gras', -47],
  ['Ash Wednesday', -46],
  ['Palm Sunday', -7],
  ['Maundy Thursday', -3],
  ['Good Friday', -2],
  ['Easter Sunday', 0],
  ['Easter Monday', 1],
  ['Ascension Day', 39],
  ['Pentecost', 49],
  ['Whit Monday', 50],
  ['Corpus Christi', 60],
];
const ORTHODOX_FEASTS: [string, number][] = [
  ['Clean Monday', -48],
  ['Palm Sunday', -7],
  ['Holy Friday', -2],
  ['Easter Sunday', 0],
  ['Easter Monday', 1],
  ['Ascension Day', 39],
  ['Pentecost', 49],
];

export default defineFormula({
  title: 'Easter date',
  summary:
    'Finds the date of Western and Orthodox Easter in any year, with the holidays tied to it.',
  about:
    'Easter falls on the Sunday after the first ecclesiastical full moon on or after March 21. Western churches compute that moon on the Gregorian calendar and most Orthodox churches on the older Julian calendar, so the two dates can be up to five weeks apart. Every date shown is on the Gregorian calendar. Some churches move Ascension or Corpus Christi to the following Sunday.',
  tags: [
    'easter',
    'computus',
    'orthodox easter',
    'good friday',
    'ash wednesday',
    'pentecost',
    'holidays',
    'pascha',
    'calendar',
    'when is easter',
  ],
  sources: [
    { title: 'Jean Meeus, Astronomical Algorithms, 2nd ed., chapter 8: The Date of Easter' },
  ],
  inputs: {
    year: f.integer({ label: 'Year', min: 1583, max: 4099 }),
    tradition: f.choice({
      label: 'Holidays to list',
      default: 'western',
      options: { western: 'Western', orthodox: 'Orthodox' },
    }),
  },
  outputs: {
    easter: f.date({
      label: 'Easter Sunday',
      follows: { tradition: { orthodox: { label: 'Orthodox Easter Sunday' } } },
    }),
    westernEaster: f.date({ label: 'Western Easter' }),
    orthodoxEaster: f.date({ label: 'Orthodox Easter' }),
    gap: f.integer({ label: 'Days between them', unit: 'days' }),
    holidays: f.table({
      label: 'Related holidays',
      columns: { name: f.text({ label: 'Holiday' }), date: f.date({ label: 'Date' }) },
    }),
  },
  compute: ({ year, tradition }) => {
    const w = western(year);
    const o = orthodox(year);
    const base = tradition === 'western' ? w : o;
    return {
      easter: fromDayNumber(base),
      westernEaster: fromDayNumber(w),
      orthodoxEaster: fromDayNumber(o),
      gap: o - w,
      holidays: (tradition === 'western' ? FEASTS : ORTHODOX_FEASTS).map(([name, k]) => ({
        name,
        date: fromDayNumber(base + k),
      })),
    };
  },
  examples: [
    {
      title: 'Easter 2027',
      inputs: { year: 2027 },
      outputs: {
        easter: '2027-03-28',
        orthodoxEaster: '2027-05-02',
        gap: 35,
        holidays: [
          {},
          { date: '2027-02-10' },
          {},
          {},
          { date: '2027-03-26' },
          {},
          {},
          { date: '2027-05-06' },
          { date: '2027-05-16' },
          {},
          {},
        ],
      },
    },
    {
      title: 'Both traditions agree in 2025',
      inputs: { year: 2025, tradition: 'orthodox' },
      outputs: { easter: '2025-04-20', gap: 0 },
    },
    {
      title: 'An early Easter in 2008',
      inputs: { year: 2008 },
      outputs: { westernEaster: '2008-03-23', orthodoxEaster: '2008-04-27' },
    },
    {
      title: 'The earliest possible, 1818',
      inputs: { year: 1818 },
      outputs: { westernEaster: '1818-03-22', orthodoxEaster: '1818-04-26' },
    },
    {
      title: 'The latest possible, 2038',
      inputs: { year: 2038 },
      outputs: { westernEaster: '2038-04-25' },
    },
  ],
});
