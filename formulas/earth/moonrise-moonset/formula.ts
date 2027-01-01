import { defineFormula, f } from 'formulast';
import { clock, julian, latitude, longitude, span, utcOffset } from '../_shared/common';
import { bearing, cosD, gmst, horizontal, MEEUS, refraction, sinD } from '../_shared/sky';
import { wrap } from '../_shared/sun';
import { moon } from './moon';

const signed = (d: number) => wrap(d + 180) - 180;

export default defineFormula({
  title: 'Moonrise and moonset',
  summary:
    'Finds when the moon rises, peaks, and sets on a given date and traces its path across the sky.',
  about:
    'Times mark when the moon’s upper edge meets a flat horizon at sea level, using Jean Meeus’s lunar theory. They usually fall within a minute or two of almanac tables. The moon rises about 50 minutes later each day, so roughly once a month a calendar day has no moonrise, and another has no moonset. Only events inside the chosen day are listed. Hills and elevation shift the times you see, and the moon may be up in daylight or too close to new moon to spot.',
  tags: [
    'moonrise',
    'moonset',
    'moon position',
    'when does the moon rise',
    'moon transit',
    'moon path',
    'moon azimuth',
    'moon',
    'what time is moonrise',
  ],
  equation:
    'h₀ = 0.7275·π − 0.5667°\nsin h = sin φ·sin δ + cos φ·cos δ·cos H\nH = sidereal time + λ − α',
  sources: [
    MEEUS,
    {
      title: 'U.S. Naval Observatory, Rise, Set, and Transit Definitions',
      url: 'https://aa.usno.navy.mil/faq/RST_defs',
    },
  ],
  inputs: {
    date: f.date({ label: 'Date' }),
    latitude: latitude(),
    longitude: longitude(),
    utcOffset: utcOffset(),
  },
  outputs: {
    times: f.text({ label: 'Moonrise and moonset' }),
    rise: f.optional(f.text({ label: 'Moonrise' })),
    transit: f.optional(f.text({ label: 'Highest point (transit)' })),
    set: f.optional(f.text({ label: 'Moonset' })),
    riseBearing: f.optional(f.text({ label: 'Moonrise direction' })),
    setBearing: f.optional(f.text({ label: 'Moonset direction' })),
    peak: f.optional(f.number({ label: 'Height at transit', unit: '°', decimals: 1 })),
    up: f.text({ label: 'Time above the horizon this day' }),
    distance: f.number({ label: 'Distance at midday', unit: 'km', decimals: 0 }),
    riseMinutes: f.optional(
      f.number({
        label: 'Moonrise in minutes after midnight',
        decimals: 0,
        help: 'For calculations.',
      }),
    ),
    transitMinutes: f.optional(
      f.number({
        label: 'Transit in minutes after midnight',
        decimals: 0,
        help: 'For calculations.',
      }),
    ),
    setMinutes: f.optional(
      f.number({
        label: 'Moonset in minutes after midnight',
        decimals: 0,
        help: 'For calculations.',
      }),
    ),
    path: f.table({
      label: 'Moon through the day',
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
    title: 'Moon height through the day',
  },
  compute: ({ date, latitude: lat, longitude: lon, utcOffset: off }) => {
    const jd0 = julian(date) - off / 24;
    // The moon moves smoothly, so interpolate between samples four hours apart.
    const grid = Array.from({ length: 7 }, (_, i) => moon(jd0 + i / 6));
    const at = (m: number) => {
      const x = Math.min(m / 240, 5.999999);
      const i = Math.floor(x);
      const u = x - i;
      const [a, b] = [grid[i], grid[i + 1]];
      const ra = a.ra + signed(b.ra - a.ra) * u;
      const dec = a.dec + (b.dec - a.dec) * u;
      const par = a.parallax + (b.parallax - a.parallax) * u;
      const H = signed(gmst(jd0 + m / 1440) + lon - ra);
      const g = horizontal(H, dec, lat);
      // Topocentric altitude, treating Earth as a sphere.
      const topo = g.altitude - (Math.asin(sinD(par) * cosD(g.altitude)) * 180) / Math.PI;
      return {
        H,
        above: g.altitude - (0.7275 * par - 0.5667),
        altitude: topo + refraction(topo),
        azimuth: g.azimuth,
      };
    };
    const refine = (a: number, b: number, fn: (m: number) => number) => {
      let fa = fn(a);
      let fb = fn(b);
      for (let i = 0; i < 8 && fb !== fa; i++) {
        const c = b - (fb * (b - a)) / (fb - fa);
        const fc = fn(c);
        [a, fa, b, fb] = [b, fb, c, fc];
        if (Math.abs(fc) < 1e-5) break;
      }
      return b;
    };
    const above = (m: number) => at(m).above;
    const hour = (m: number) => at(m).H;
    let rise: number | null = null;
    let set: number | null = null;
    let transit: number | null = null;
    let up = 0;
    let prev = at(0);
    let since = 0;
    const STEP = 20;
    for (let m = STEP; m <= 1440; m += STEP) {
      const cur = at(m);
      if (prev.above > 0 !== cur.above > 0) {
        const c = refine(m - STEP, m, above);
        if (cur.above > 0) {
          if (rise === null) rise = c;
          since = c;
        } else {
          if (set === null) set = c;
          up += c - since;
        }
      }
      if (transit === null && prev.H < 0 && cur.H >= 0) transit = refine(m - STEP, m, hour);
      prev = cur;
    }
    if (prev.above > 0) up += 1440 - since;
    const show = (m: number | null) => (m === null ? null : clock(m));
    const dir = (m: number | null) => (m === null ? null : bearing(at(m).azimuth));
    let times: string;
    if (rise !== null && set !== null)
      times =
        rise < set ? `${clock(rise)} – ${clock(set)}` : `Sets ${clock(set)}, rises ${clock(rise)}`;
    else if (rise !== null) times = `Rises ${clock(rise)}`;
    else if (set !== null) times = `Sets ${clock(set)}`;
    else times = up > 0 ? 'Moon up all day' : 'Moon down all day';
    return {
      times,
      rise: show(rise),
      transit: show(transit),
      set: show(set),
      riseBearing: dir(rise),
      setBearing: dir(set),
      peak: transit === null ? null : at(transit).altitude,
      up: span(up),
      distance: grid[3].distance,
      riseMinutes: rise,
      transitMinutes: transit,
      setMinutes: set,
      path: Array.from({ length: 49 }, (_, i) => {
        const p = at(i * 30);
        return { hour: i / 2, altitude: p.altitude, azimuth: p.azimuth };
      }),
    };
  },
  examples: [
    {
      title: 'Chicago, first quarter',
      inputs: { date: '2027-01-14', latitude: 41.88, longitude: -87.63, utcOffset: -6 },
      outputs: { times: '10:19 – 23:49', riseMinutes: 619, transitMinutes: 1018, setMinutes: 1429 },
      tolerance: 2,
    },
    {
      title: 'Sydney, new moon',
      inputs: { date: '2026-06-15', latitude: -33.87, longitude: 151.21, utcOffset: 10 },
      outputs: { riseMinutes: 423, transitMinutes: 712, setMinutes: 1000 },
      tolerance: 2,
    },
    {
      title: 'Greenwich, full moon',
      inputs: { date: '2026-03-03', latitude: 51.48, longitude: 0 },
      outputs: { setMinutes: 400, riseMinutes: 1080, transit: null },
      tolerance: 2,
    },
    {
      title: 'A day with no moonset',
      inputs: { date: '2027-01-15', latitude: 41.88, longitude: -87.63, utcOffset: -6 },
      outputs: { riseMinutes: 642, transitMinutes: 1064, set: null },
      tolerance: 2,
    },
    {
      title: 'Moon up all day in Svalbard',
      inputs: { date: '2026-12-24', latitude: 78.2, longitude: 15.6, utcOffset: 1 },
      outputs: { times: 'Moon up all day', up: '24 h 00 min' },
    },
  ],
});
