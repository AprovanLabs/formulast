import { defineFormula, f, fromDayNumber, MONTHS, parseDate, WEEKDAYS, weekday } from 'formulast';
import { clock, utcOffset } from '../_shared/common';
import { centuries, cosD, deltaT, MEEUS } from '../_shared/sky';

// Mean instants for years 1000 to 3000 (Meeus table 27.B).
const MEAN = [
  [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
];
// Periodic corrections (Meeus table 27.C).
const TERMS = [
  [485, 324.96, 1934.136],
  [203, 337.23, 32964.467],
  [199, 342.08, 20.186],
  [182, 27.85, 445267.112],
  [156, 73.14, 45036.886],
  [136, 171.52, 22518.443],
  [77, 222.54, 65928.934],
  [74, 296.72, 3034.906],
  [70, 243.58, 9037.513],
  [58, 119.81, 33718.147],
  [52, 297.17, 150.678],
  [50, 21.02, 2281.226],
  [45, 247.54, 29929.562],
  [44, 325.15, 31555.956],
  [29, 60.93, 4443.417],
  [18, 155.12, 67555.328],
  [17, 288.79, 4562.452],
  [16, 198.04, 62894.029],
  [14, 199.76, 31436.921],
  [12, 95.39, 14577.848],
  [12, 287.11, 31931.756],
  [12, 320.81, 34777.259],
  [9, 227.73, 1222.114],
  [8, 15.45, 16859.074],
];
const NAMES = ['March equinox', 'June solstice', 'September equinox', 'December solstice'];
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

/** Universal-time Julian date of event k in a year. */
function instant(year: number, k: number) {
  const y = (year - 2000) / 1000;
  const j0 = MEAN[k].reduceRight((a, c) => a * y + c, 0);
  const t = centuries(j0);
  const w = 35999.373 * t - 2.47;
  const s = TERMS.reduce((a, [amp, b, c]) => a + amp * cosD(b + c * t), 0);
  const jde = j0 + (0.00001 * s) / (1 + 0.0334 * cosD(w) + 0.0007 * cosD(2 * w));
  return jde - deltaT(jde);
}

export default defineFormula({
  title: 'Equinoxes and solstices',
  summary:
    'Finds the dates and times of the equinoxes and solstices that begin the astronomical seasons in a year.',
  about:
    'Each equinox and solstice is a single instant worldwide, so its calendar date depends on your time zone. Times come from Jean Meeus’s method and are usually within a minute of almanac values between 1950 and 2050. Later dates are less certain because Earth’s rotation drifts unpredictably. Seasons differ in length because Earth moves faster along its orbit in early January. If your region uses daylight saving, the offset may differ between events.',
  tags: [
    'equinox',
    'solstice',
    'first day of spring',
    'when does summer start',
    'first day of fall',
    'winter solstice',
    'summer solstice',
    'vernal equinox',
    'seasons',
    'when is the equinox',
  ],
  equation:
    'JDE = JDE₀ + 0.00001·S ÷ Δλ\nS = Σ A·cos(B + C·T)\nΔλ = 1 + 0.0334·cos W + 0.0007·cos 2W',
  sources: [
    MEEUS,
    {
      title: 'U.S. Naval Observatory, Earth’s Seasons',
      url: 'https://aa.usno.navy.mil/data/Earth_Seasons',
    },
  ],
  inputs: {
    year: f.integer({ label: 'Year', min: 1900, max: 2100 }),
    utcOffset: utcOffset(),
    hemisphere: f.choice({
      label: 'Hemisphere',
      default: 'north',
      options: { north: 'Northern', south: 'Southern' },
    }),
  },
  outputs: {
    march: f.text({ label: 'March equinox' }),
    june: f.text({ label: 'June solstice' }),
    september: f.text({ label: 'September equinox' }),
    december: f.text({ label: 'December solstice' }),
    events: f.table({
      label: 'Seasons',
      columns: {
        event: f.text({ label: 'Event' }),
        season: f.text({ label: 'Begins' }),
        date: f.date({ label: 'Date' }),
        weekday: f.text({ label: 'Weekday' }),
        time: f.text({ label: 'Time' }),
        length: f.number({ label: 'Season length', unit: 'days', decimals: 2 }),
        jd: f.number({ label: 'Julian date (UT)', decimals: 4, grouping: false }),
      },
    }),
  },
  compute: ({ year, utcOffset: off, hemisphere }) => {
    const at = [0, 1, 2, 3].map((k) => instant(year, k));
    const next = [...at.slice(1), instant(year + 1, 0)];
    const events = at.map((jd, k) => {
      const minutes = Math.round((jd - 2440587.5) * 1440 + off * 60);
      const date = fromDayNumber(Math.floor(minutes / 1440));
      return {
        event: NAMES[k],
        season: SEASONS[(k + (hemisphere === 'south' ? 2 : 0)) % 4],
        date,
        weekday: WEEKDAYS[weekday(date)],
        time: clock(minutes),
        length: next[k] - jd,
        jd,
      };
    });
    const [march, june, september, december] = events.map((e) => {
      const d = parseDate(e.date);
      return `${MONTHS[d.month - 1]} ${d.day}, ${e.time}`;
    });
    return { march, june, september, december, events };
  },
  examples: [
    {
      title: '2027 in UTC',
      inputs: { year: 2027 },
      outputs: {
        june: 'June 21, 14:11',
        events: [
          { jd: 2461485.35069 },
          { jd: 2461578.09097 },
          { jd: 2461671.75139 },
          { jd: 2461761.6125 },
        ],
      },
      tolerance: 0.0015,
    },
    {
      title: '1962 in UTC',
      inputs: { year: 1962 },
      outputs: {
        events: [
          { jd: 2437744.60347 },
          { jd: 2437837.39167 },
          { jd: 2437931.02431 },
          { jd: 2438020.84375 },
        ],
      },
      tolerance: 0.0015,
    },
    {
      title: '2000 in Chicago (UTC−6)',
      inputs: { year: 2000, utcOffset: -6 },
      outputs: {
        events: [
          { date: '2000-03-20' },
          { date: '2000-06-20' },
          { date: '2000-09-22' },
          { date: '2000-12-21' },
        ],
      },
    },
    {
      title: '2000 in Sydney',
      inputs: { year: 2000, utcOffset: 10, hemisphere: 'south' },
      outputs: {
        events: [
          { season: 'Autumn', date: '2000-03-20' },
          { season: 'Winter' },
          { date: '2000-09-23' },
          { season: 'Summer', date: '2000-12-21' },
        ],
      },
    },
  ],
});
