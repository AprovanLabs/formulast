import { check, defineFormula, f } from 'formulast';

const INDEX = [
  [0, 50],
  [51, 100],
  [101, 150],
  [151, 200],
  [201, 300],
  [301, 500],
];
const CATEGORY = [
  ['Good', 'Green', 'Air quality is satisfactory and poses little or no risk.'],
  ['Moderate', 'Yellow', 'Acceptable for most people. Unusually sensitive people may be affected.'],
  [
    'Unhealthy for sensitive groups',
    'Orange',
    'Sensitive groups may feel effects. The general public is less likely to.',
  ],
  [
    'Unhealthy',
    'Red',
    'Some of the general public may feel effects, and sensitive groups more serious ones.',
  ],
  ['Very unhealthy', 'Purple', 'Health alert: the risk of effects is higher for everyone.'],
  [
    'Hazardous',
    'Maroon',
    'Health warning of emergency conditions: everyone is more likely to be affected.',
  ],
];

// Upper breakpoints in units of the truncation step. Ozone is in ppb.
type Scale = { name: string; unit: string; per: number; hi: number[]; first?: number };
const SCALES: Record<string, Scale> = {
  pm25: { name: 'PM2.5', unit: 'µg/m³', per: 10, hi: [90, 354, 554, 1254, 2254, 3254] },
  pm10: { name: 'PM10', unit: 'µg/m³', per: 1, hi: [54, 154, 254, 354, 424, 604] },
  ozone8: { name: 'Ozone (8-hour)', unit: 'ppb', per: 1, hi: [54, 70, 85, 105, 200] },
  ozone1: {
    name: 'Ozone (1-hour)',
    unit: 'ppb',
    per: 1,
    hi: [0, 124, 164, 204, 404, 604],
    first: 2,
  },
  co: { name: 'Carbon monoxide', unit: 'ppm', per: 10, hi: [44, 94, 124, 154, 304, 504] },
  so2: { name: 'Sulfur dioxide', unit: 'ppb', per: 1, hi: [35, 75, 185, 304, 604, 1004] },
  no2: { name: 'Nitrogen dioxide', unit: 'ppb', per: 1, hi: [53, 100, 360, 649, 1249, 2049] },
};

const trunc = (v: number, per: number) => Math.floor(v * per + 1e-7);

function index(s: Scale, c: number) {
  let k = s.first ?? 0;
  while (k < s.hi.length - 1 && c > s.hi[k]) k++;
  const lo = k === 0 ? 0 : s.hi[k - 1] + 1;
  const [i0, i1] = INDEX[k];
  return Math.round(i0 + ((i1 - i0) * (c - lo)) / (s.hi[k] - lo) + 1e-9);
}
const band = (v: number) => {
  const k = INDEX.findIndex(([, hi]) => v <= hi);
  return CATEGORY[k < 0 ? 5 : k];
};
const reading = (label: string, unit: string, max: number, help?: string, advanced?: boolean) =>
  f.optional(f.number({ label, unit, min: 0, max, help, advanced }));

export default defineFormula({
  title: 'Air quality index',
  summary: 'Converts pollutant concentrations into the US Air Quality Index and its category.',
  about:
    'Fill in whichever pollutants you have. Each is scored on the EPA scale, and the highest score becomes the overall index. The breakpoints include the 2024 update for fine particles. Official values use 24-hour averages for particles and 8-hour averages for ozone and carbon monoxide, so a single instant reading from a home sensor gives only a rough guide. Values above 500 extend the top band, as EPA directs. Other countries use different scales.',
  tags: [
    'aqi',
    'air quality index',
    'pm2.5 to aqi',
    'air pollution',
    'ozone',
    'pm10',
    'wildfire smoke',
    'what is the aqi',
    'epa air quality',
  ],
  equation:
    'I = (I_hi − I_lo) ÷ (BP_hi − BP_lo)·(C − BP_lo) + I_lo\nAQI = highest I among the pollutants',
  sources: [
    {
      title:
        'US EPA, Technical Assistance Document for the Reporting of Daily Air Quality (EPA-403/B-26-003, 2026)',
      url: 'https://document.airnow.gov/technical-assistance-document-for-the-reporting-of-daily-air-quailty.pdf',
    },
  ],
  caution:
    'For general information only. Follow official forecasts such as AirNow and advice from local health officials, especially if you have heart or lung disease.',
  inputs: {
    pm25: reading('PM2.5, 24-hour', 'µg/m³', 10000),
    pm10: reading('PM10, 24-hour', 'µg/m³', 20000),
    ozone8: reading('Ozone, 8-hour', 'ppb', 2000, '0.070 ppm is 70 ppb.'),
    co: reading('Carbon monoxide, 8-hour', 'ppm', 1000),
    so2: reading('Sulfur dioxide, 1-hour', 'ppb', 20000),
    no2: reading('Nitrogen dioxide, 1-hour', 'ppb', 20000),
    ozone1: reading('Ozone, 1-hour', 'ppb', 2000, 'Counts only from 125 ppb up.', true),
    so2day: reading(
      'Sulfur dioxide, 24-hour',
      'ppb',
      20000,
      'Used for scores above 200, from 305 ppb up.',
      true,
    ),
  },
  outputs: {
    aqi: f.integer({ label: 'Air quality index' }),
    category: f.text({ label: 'Category' }),
    color: f.text({ label: 'Color' }),
    main: f.text({ label: 'Main pollutant' }),
    meaning: f.text({ label: 'What it means' }),
    note: f.optional(f.text({ label: 'Note' })),
    scores: f.table({
      label: 'By pollutant',
      columns: {
        pollutant: f.text({ label: 'Pollutant' }),
        level: f.text({ label: 'Concentration used' }),
        aqi: f.integer({ label: 'AQI' }),
        category: f.text({ label: 'Category' }),
      },
    }),
  },
  compute: (i) => {
    const rows: { pollutant: string; level: string; aqi: number; category: string }[] = [];
    const notes: string[] = [];
    const add = (s: Scale, c: number, aqi: number, name = s.name) =>
      rows.push({
        pollutant: name,
        level: `${(c / s.per).toFixed(s.per === 10 ? 1 : 0)} ${s.unit}`,
        aqi,
        category: band(aqi)[0],
      });
    for (const k of ['pm25', 'pm10', 'ozone8', 'ozone1', 'co', 'no2'] as const) {
      const v = i[k];
      if (v === null) continue;
      const s = SCALES[k];
      const c = trunc(v, s.per);
      if (k === 'ozone1' && c < 125) {
        notes.push('1-hour ozone below 125 ppb has no score.');
        continue;
      }
      if (k === 'ozone8' && c > 200) {
        notes.push(
          '8-hour ozone above 200 ppb is scored as 300; add the 1-hour value for a higher score.',
        );
        add(s, c, 300);
        continue;
      }
      add(s, c, index(s, c));
    }
    const S = SCALES.so2;
    const day = i.so2day === null ? null : trunc(i.so2day, 1);
    if (day !== null && day >= 305) add(S, day, index(S, day), 'Sulfur dioxide (24-hour)');
    else if (i.so2 !== null) {
      const c = trunc(i.so2, 1);
      if (c >= 305) {
        if (day === null)
          notes.push('Sulfur dioxide is held at 200 until a 24-hour value is given.');
        add(S, c, 200);
      } else add(S, c, index(S, c));
    } else if (day !== null)
      notes.push('24-hour sulfur dioxide below 305 ppb has no score; use the 1-hour value.');
    check(
      rows.length > 0,
      notes[0] ?? 'Enter at least one pollutant concentration.',
      notes[0] ? undefined : 'pm25',
    );
    rows.sort((a, b) => b.aqi - a.aqi);
    const top = rows[0];
    const [category, color, meaning] = band(top.aqi);
    return {
      aqi: top.aqi,
      category,
      color,
      main: top.pollutant,
      meaning,
      note: notes.length ? notes.join(' ') : null,
      scores: rows,
    };
  },
  examples: [
    {
      title: 'EPA example with three pollutants',
      inputs: { ozone8: 78, pm25: 35.9, co: 8.4 },
      outputs: {
        aqi: 126,
        main: 'Ozone (8-hour)',
        scores: [{ aqi: 126 }, { aqi: 102 }, { aqi: 90 }],
      },
    },
    {
      title: 'Both ozone averages',
      inputs: { ozone8: 78, ozone1: 164 },
      outputs: { aqi: 150, main: 'Ozone (1-hour)' },
    },
    { title: 'Clean day', inputs: { pm25: 4.5, pm10: 27 }, outputs: { aqi: 25, category: 'Good' } },
    {
      title: 'Wildfire smoke',
      inputs: { pm25: 150.4 },
      outputs: { aqi: 226, category: 'Very unhealthy' },
    },
    { title: 'Beyond the scale', inputs: { pm25: 425.3 }, outputs: { aqi: 699 } },
    { title: 'High sulfur dioxide', inputs: { so2: 400, so2day: 305 }, outputs: { aqi: 201 } },
    {
      title: 'Traffic pollution',
      inputs: { no2: 100, co: 2.2 },
      outputs: { aqi: 100, category: 'Moderate' },
    },
  ],
  refusals: [{ inputs: {}, message: 'at least one' }],
});
