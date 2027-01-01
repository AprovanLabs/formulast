import { check, clamp, defineFormula, degrees, f } from 'formulast';
import {
  clock,
  compass,
  julian,
  latitude,
  longitude,
  readClock,
  span,
  utcOffset,
} from '../_shared/common';
import {
  bearing,
  centuries,
  cosD,
  gmst,
  horizontal,
  MEEUS,
  refraction,
  sinD,
} from '../_shared/sky';
import { wrap } from '../_shared/sun';

// J2000 right ascension (h) and declination (°).
const STARS = {
  vega: ['Vega', 18.6156, 38.7837],
  sirius: ['Sirius', 6.7525, -16.7161],
  polaris: ['Polaris', 2.5303, 89.2641],
  betelgeuse: ['Betelgeuse', 5.9195, 7.4071],
  arcturus: ['Arcturus', 14.261, 19.1824],
  capella: ['Capella', 5.2782, 45.998],
  antares: ['Antares', 16.4901, -26.432],
  canopus: ['Canopus', 6.3992, -52.6957],
  acrux: ['Acrux', 12.4433, -63.0991],
  m31: ['Andromeda Galaxy (M31)', 0.7123, 41.269],
  m42: ['Orion Nebula (M42)', 5.5881, -5.3911],
  m45: ['Pleiades (M45)', 3.79, 24.117],
  sgrA: ['Galactic center', 17.7611, -29.0078],
} as const;
const options = {
  ...Object.fromEntries(Object.entries(STARS).map(([k, v]) => [k, v[0]])),
  custom: 'Enter coordinates',
} as Record<keyof typeof STARS | 'custom', string>;

/** Reads "18.6", "18:36:56", or "18h 36m 56s" as a decimal value. */
function sexagesimal(text: string | null, field: string, what: string) {
  const t = (text ?? '').trim().replace(/[−–]/g, '-');
  check(t, `Enter the ${what}.`, field);
  const m =
    /^([+-])?\s*(\d+(?:\.\d+)?)\s*(?:[:hd°º'′m\s]\s*(\d+(?:\.\d+)?)\s*)?(?:[:'′m\s]\s*(\d+(?:\.\d+)?)\s*)?[hd°º'′m"″s]*$/.exec(
      t,
    );
  check(
    m,
    `Enter the ${what} as a decimal or in parts, such as ${field === 'ra' ? '18 36 56' : '-16 42 58'}.`,
    field,
  );
  const [a, b, c] = [Number(m[2]), Number(m[3] ?? 0), Number(m[4] ?? 0)];
  check(b < 60 && c < 60, 'Minutes and seconds must be below 60.', field);
  const v = (a + b / 60 + c / 3600) * (m[1] === '-' ? -1 : 1);
  if (field === 'ra') check(v >= 0 && v < 24, 'Right ascension runs from 0 up to 24 hours.', field);
  else check(Math.abs(v) <= 90, 'Declination runs from −90° to +90°.', field);
  return v;
}

/** Precesses J2000 coordinates to the date (Meeus 21.2 and 21.4). */
function precess(ra: number, dec: number, t: number) {
  const zeta = (t * (2306.2181 + t * (0.30188 + 0.017998 * t))) / 3600;
  const z = (t * (2306.2181 + t * (1.09468 + 0.018203 * t))) / 3600;
  const th = (t * (2004.3109 - t * (0.42665 + 0.041833 * t))) / 3600;
  const A = cosD(dec) * sinD(ra + zeta);
  const B = cosD(th) * cosD(dec) * cosD(ra + zeta) - sinD(th) * sinD(dec);
  const C = sinD(th) * cosD(dec) * cosD(ra + zeta) + cosD(th) * sinD(dec);
  return { ra: wrap(degrees(Math.atan2(A, B)) + z), dec: degrees(Math.asin(clamp(C, -1, 1))) };
}

const RATE = 360.98564736629 / 1440; // degrees of hour angle per minute

export default defineFormula({
  title: 'Star position',
  summary:
    'Finds the altitude, azimuth, and rise and set times of a star or sky coordinate, with local sidereal time.',
  about:
    'Pick a well-known object or enter catalog coordinates for epoch J2000. Altitude is the angle above the horizon and azimuth the bearing clockwise from true north. Local sidereal time is the right ascension crossing your meridian at that moment. Coordinates are corrected for precession and altitude for typical refraction. Proper motion, nutation, and aberration are left out, which shifts results by well under a tenth of a degree for most objects. Rise and set assume a flat horizon.',
  tags: [
    'star position',
    'sidereal time',
    'local sidereal time',
    'altitude azimuth',
    'ra dec to alt az',
    'right ascension declination',
    'star rise and set',
    'airmass',
    'where is a star',
  ],
  equation:
    'H = LST − α\nsin h = sin φ·sin δ + cos φ·cos δ·cos H\ncos H₀ = (sin −0.5667° − sin φ·sin δ) ÷ (cos φ·cos δ)',
  sources: [
    MEEUS,
    { title: 'Kasten and Young (1989), Revised optical air mass tables, Applied Optics 28, 4735' },
  ],
  inputs: {
    target: f.choice({ label: 'Object', default: 'vega', options }),
    ra: f.optional(
      f.text({
        label: 'Right ascension (hours)',
        maxLength: 24,
        when: { target: 'custom' },
        help: 'J2000, such as 5 35 17 or 5.588.',
      }),
    ),
    dec: f.optional(
      f.text({
        label: 'Declination (degrees)',
        maxLength: 24,
        when: { target: 'custom' },
        help: 'J2000, such as -5 23 28 or -5.39.',
      }),
    ),
    date: f.date({ label: 'Date' }),
    time: f.text({
      label: 'Local time',
      maxLength: 5,
      default: '22:00',
      help: '24-hour clock, such as 21:30.',
    }),
    latitude: latitude(),
    longitude: longitude(),
    utcOffset: utcOffset(),
  },
  outputs: {
    altitude: f.number({ label: 'Altitude above horizon', unit: '°', decimals: 1 }),
    azimuth: f.number({ label: 'Azimuth from north', unit: '°', decimals: 1 }),
    direction: f.text({ label: 'Direction' }),
    visibility: f.text({ label: 'Visibility' }),
    rise: f.optional(f.text({ label: 'Rises' })),
    transit: f.text({ label: 'Highest point (transit)' }),
    set: f.optional(f.text({ label: 'Sets' })),
    riseBearing: f.optional(f.text({ label: 'Rising direction' })),
    peak: f.number({ label: 'Height at transit', unit: '°', decimals: 1 }),
    up: f.text({ label: 'Time above the horizon' }),
    sidereal: f.text({ label: 'Local sidereal time' }),
    siderealHours: f.number({ label: 'Local sidereal time in hours', unit: 'h', decimals: 3 }),
    hourAngle: f.number({ label: 'Hour angle', unit: 'h', decimals: 2 }),
    airmass: f.optional(f.number({ label: 'Airmass', decimals: 2 })),
    riseMinutes: f.optional(
      f.number({ label: 'Rise in minutes after midnight', decimals: 0, help: 'For calculations.' }),
    ),
    path: f.table({
      label: 'Through the day',
      columns: {
        hour: f.number({ label: 'Hour', decimals: 1 }),
        altitude: f.number({ label: 'Altitude', unit: '°', decimals: 1 }),
        azimuth: f.number({ label: 'Azimuth', unit: '°', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'hour',
    y: ['altitude'],
    title: 'Height through the day',
  },
  compute: (i) => {
    const lat = i.latitude;
    const jd0 = julian(i.date) - i.utcOffset / 24;
    const now = readClock(i.time);
    const [ra0, dec0] =
      i.target === 'custom'
        ? [sexagesimal(i.ra, 'ra', 'right ascension'), sexagesimal(i.dec, 'dec', 'declination')]
        : [STARS[i.target][1], STARS[i.target][2]];
    const { ra, dec } = precess(ra0 * 15, dec0, centuries(jd0 + 0.5));
    const lst0 = gmst(jd0) + i.longitude;
    const H0 = lst0 - ra;
    const at = (m: number) => {
      const g = horizontal(H0 + RATE * m, dec, lat);
      return { geo: g.altitude, altitude: g.altitude + refraction(g.altitude), azimuth: g.azimuth };
    };
    const when = (h: number) => wrap(h - H0) / RATE;
    const x = (sinD(-0.5667) - sinD(lat) * sinD(dec)) / Math.max(1e-12, cosD(lat) * cosD(dec));
    const crosses = Math.abs(x) < 1;
    const half = crosses ? degrees(Math.acos(x)) : 0;
    const rise = crosses ? when(-half) : null;
    const set = crosses ? when(half) : null;
    const tr = when(0);
    const p = at(now);
    const lst = wrap(lst0 + RATE * now) / 15;
    const minutesUp = crosses ? (2 * half) / RATE : x <= -1 ? 1440 : 0;
    return {
      altitude: p.altitude,
      azimuth: p.azimuth,
      direction: compass(p.azimuth),
      visibility: !crosses
        ? x <= -1
          ? 'Always above the horizon here'
          : 'Never rises here'
        : p.geo > -0.5667
          ? 'Above the horizon'
          : 'Below the horizon',
      rise: rise === null ? null : clock(rise),
      transit: clock(tr),
      set: set === null ? null : clock(set),
      riseBearing: rise === null ? null : bearing(at(rise).azimuth),
      peak: at(tr).altitude,
      up: span(minutesUp),
      sidereal: clock(lst * 60),
      siderealHours: lst,
      hourAngle: (wrap(H0 + RATE * now + 180) - 180) / 15,
      airmass:
        p.altitude > 0
          ? 1 / (sinD(p.altitude) + 0.50572 * (p.altitude + 6.07995) ** -1.6364)
          : null,
      riseMinutes: rise,
      path: Array.from({ length: 49 }, (_, k) => {
        const q = at(k * 30);
        return { hour: k / 2, altitude: q.altitude, azimuth: q.azimuth };
      }),
    };
  },
  examples: [
    {
      title: 'Vega over Chicago in July',
      inputs: { date: '2027-07-15', latitude: 41.88, longitude: -87.63, utcOffset: -5 },
      outputs: { altitude: 68.2690726, azimuth: 88.6245868, riseMinutes: 884.362015 },
      tolerance: 1,
    },
    {
      title: 'Sirius from Sydney',
      inputs: {
        target: 'sirius',
        date: '2027-01-15',
        time: '23:00',
        latitude: -33.87,
        longitude: 151.21,
        utcOffset: 11,
      },
      outputs: { altitude: 67.8432718, azimuth: 43.2862829, siderealHours: 5.72845824 },
      tolerance: 0.1,
    },
    {
      title: 'Orion Nebula by coordinates',
      inputs: {
        target: 'custom',
        ra: '5 35 17',
        dec: '-5 23 28',
        date: '2027-01-10',
        time: '21:00',
        latitude: 51.48,
        longitude: 0,
      },
      outputs: { altitude: 30.8889636, azimuth: 157.811384 },
      tolerance: 0.1,
    },
    {
      title: 'Polaris from Chicago',
      inputs: {
        target: 'polaris',
        date: '2027-01-10',
        latitude: 41.88,
        longitude: -87.63,
        utcOffset: -6,
      },
      outputs: { visibility: 'Always above the horizon here', rise: null },
    },
    {
      title: 'The Southern Cross from London',
      inputs: { target: 'acrux', date: '2027-01-10', latitude: 51.5, longitude: -0.13 },
      outputs: { visibility: 'Never rises here', airmass: null },
    },
  ],
  refusals: [
    {
      inputs: {
        target: 'custom',
        ra: '25',
        dec: '10',
        date: '2027-01-10',
        latitude: 0,
        longitude: 0,
      },
      message: '24 hours',
    },
  ],
});
