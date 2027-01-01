import {
  check,
  DAY,
  dayNumber,
  defineFormula,
  f,
  formatNumber,
  HOUR,
  MONTHS,
  parseDate,
  radians,
  timeSeconds,
  writeDay,
  writeTime,
} from 'formulast';
import { compass } from 'formulast/lib/geo';
import { offsetAt, TZ_SOURCE, TZ_YEARS } from 'formulast/lib/zones';
import { azimuthOf, blocker, elevationOf, type Scene, type State, scan, sky, total } from './model';

const K = 1 / 0.3048;
const ft = (x: number) => Number((x * K).toPrecision(3));
/** A length in meters or feet. Shading depends only on proportions. */
const len = (
  label: string,
  min: number,
  max: number,
  d?: number,
  more: { help?: string; when?: Record<string, string>; advanced?: boolean } = {},
) =>
  f.number({
    label,
    unit: 'm',
    min,
    max,
    default: d,
    ...more,
    follows: {
      units: {
        us: {
          unit: 'ft',
          min: Number((min * K).toPrecision(6)),
          max: Number((max * K).toPrecision(6)),
          ...(d === undefined ? {} : { default: ft(d) }),
        },
      },
    },
  });
const wall = { obstacle: 'wall' };
const tree = { obstacle: 'tree' };
const minute = (s: number) => Math.round(s / 60) * 60;
const clock = (s: number) => writeTime(minute(s));
const exposure = (s: number) =>
  s >= 6 * HOUR
    ? 'Full sun'
    : s >= 4 * HOUR
      ? 'Part sun'
      : s >= 2 * HOUR
        ? 'Part shade'
        : 'Full shade';

export default defineFormula({
  title: 'Shade study',
  summary: 'Works out the hours of direct sun on a spot near a wall or tree, by day and by month.',
  about:
    'Place a spot, such as a garden bed or patio, beside one wall or tree. The sun’s path follows The Astronomical Almanac’s low-precision formulas with standard refraction. Sun counts while the sun’s center is above the horizon, so a day runs a few minutes shorter than published sunrise to sunset. A wall is a thin upright rectangle and a tree crown is a solid ellipsoid without a trunk. Ground is level and skies are clear. Each month is sampled on the 21st, and the hourly map averages two-hour blocks on long days. Times use the clock offset at local noon, or mean solar time without a time zone. Exposure is full sun from 6 h, part sun from 4 h, part shade from 2 h, and full shade below that. Directions are from true north.',
  tags: [
    'shade',
    'sun hours',
    'shadow study',
    'sunlight',
    'garden sun',
    'full sun',
    'shadow calculator',
    'how many hours of sun',
    'is my garden full sun',
  ],
  equation:
    'sin α = sin φ·sin δ + cos φ·cos δ·cos H\nshadow length = height ÷ tan α\nsun hours = time the sun is up and the ray from the spot misses the obstacle',
  sources: [
    {
      title: 'U.S. Naval Observatory, Approximate Solar Coordinates (The Astronomical Almanac)',
      url: 'https://aa.usno.navy.mil/faq/sun_approx',
    },
    { title: 'Meeus, Astronomical Algorithms, 2nd ed., ch. 16 (Sæmundsson refraction)' },
    TZ_SOURCE,
  ],
  layout: 'canvas',
  inputs: {
    latitude: f.number({
      label: 'Latitude',
      unit: '°',
      min: -89,
      max: 89,
      help: 'North is positive, south negative.',
    }),
    longitude: f.number({
      label: 'Longitude',
      unit: '°',
      min: -180,
      max: 180,
      help: 'East is positive, west negative.',
    }),
    date: f.date({ label: 'Date' }),
    zone: f.optional(
      f.zone({ label: 'Time zone', help: 'Blank gives mean solar time for that longitude.' }),
    ),
    obstacle: f.choice({
      label: 'Obstacle',
      options: { wall: 'Wall or fence', tree: 'Tree' },
      default: 'wall',
    }),
    height: len('Obstacle height', 0.1, 300),
    length: len('Wall length', 0.1, 1000, 10, { when: wall }),
    bearing: f.number({
      label: 'Direction the wall runs',
      unit: '°',
      min: 0,
      max: 360,
      default: 90,
      when: wall,
      help: 'Compass bearing along the wall: 0 runs north–south, 90 east–west.',
    }),
    width: len('Crown width', 0.1, 100, 6, { when: tree }),
    clear: len('Clearance under crown', 0, 100, 2, {
      when: tree,
      help: 'Height of the lowest branches.',
    }),
    east: len('Spot east of obstacle', -1000, 1000, 0, {
      help: 'From its center. Negative is west.',
    }),
    north: len('Spot north of obstacle', -1000, 1000, 3, {
      help: 'From its center. Negative is south.',
    }),
    time: f.time({ label: 'Time shown in the diagram', default: '14:00' }),
    units: f.choice({
      label: 'Units',
      options: { metric: 'Meters', us: 'Feet' },
      default: 'metric',
    }),
    above: len('Spot height above ground', 0, 300, 0, {
      advanced: true,
      help: 'For a raised bed, balcony, or window.',
    }),
    lowest: f.number({
      label: 'Lowest sun that counts',
      unit: '°',
      min: 0,
      max: 60,
      default: 0,
      advanced: true,
      help: 'Raise this to ignore weak low sun or a distant skyline.',
    }),
  },
  outputs: {
    sun: f.duration({ label: 'Direct sun' }),
    exposure: f.text({ label: 'Exposure' }),
    shade: f.duration({ label: 'Blocked by the obstacle' }),
    open: f.duration({ label: 'Sun without the obstacle' }),
    first: f.optional(f.time({ label: 'First sun' })),
    last: f.optional(f.time({ label: 'Last sun' })),
    yearly: f.duration({ label: 'Average daily sun over the year' }),
    place: f.text({ label: 'Spot position' }),
    now: f.text({ label: 'At the time shown' }),
    elevation: f.hidden(f.number({ label: 'Sun elevation at the time shown', unit: '°' })),
    azimuth: f.hidden(f.number({ label: 'Sun azimuth at the time shown', unit: '°' })),
    offset: f.hidden(f.number({ label: 'Clock offset from UTC', unit: 's' })),
    shadow: f.optional(
      f.number({
        label: 'Shadow length on the ground at the time shown',
        unit: 'm',
        decimals: 1,
        follows: { units: { us: { unit: 'ft' } } },
      }),
    ),
    spans: f.table({
      label: 'Sun and shade through the day',
      columns: {
        state: f.text({ label: 'Light' }),
        start: f.time({ label: 'From' }),
        end: f.time({ label: 'To' }),
        length: f.duration({ label: 'Length' }),
      },
    }),
    months: f.table({
      label: 'Sun hours by month',
      columns: {
        month: f.text({ label: 'Month' }),
        sun: f.number({ label: 'Direct sun', unit: 'h', decimals: 1 }),
        shade: f.number({ label: 'Blocked', unit: 'h', decimals: 1 }),
      },
    }),
    hourly: f.grid({
      label: 'Minutes of sun by hour',
      labels: true,
      of: f.number({ label: 'Sun', unit: 'min', decimals: 0 }),
    }),
  },
  chart: [
    {
      type: 'bar',
      table: 'months',
      title: 'Hours of sun on the 21st of each month',
      x: 'month',
      y: ['sun', 'shade'],
      stacked: true,
    },
    {
      type: 'heatmap',
      table: 'hourly',
      title: 'Minutes of sun per hour, by starting hour',
      range: [0, 60],
    },
  ],
  compute: (i) => {
    const { year } = parseDate(i.date);
    check(
      year >= TZ_YEARS[0] && year <= TZ_YEARS[1],
      `Choose a date from ${TZ_YEARS[0]} to ${TZ_YEARS[1]}.`,
      'date',
    );
    const isTree = i.obstacle === 'tree';
    check(
      !isTree || i.clear < i.height,
      'The clearance under the crown must be less than the tree’s height.',
      'clear',
    );
    const scene: Scene = {
      kind: i.obstacle,
      east: i.east,
      north: i.north,
      above: i.above,
      height: i.height,
      width: isTree ? i.width : i.length,
      bearing: i.bearing,
      clear: isTree ? i.clear : 0,
    };
    const blocked = blocker(scene);
    const floor = Math.sin(radians(i.lowest));
    const day = (date: string) => {
      const d0 = dayNumber(date) * DAY;
      const guess = i.longitude * 240;
      const off = i.zone === null ? guess : offsetAt(i.zone, d0 + DAY / 2 - guess, 'zone');
      const start = d0 - off;
      const at = sky(i.latitude, i.longitude, start + DAY / 2);
      const state = (t: number): State => {
        const r = at(start + t);
        return r[2] <= floor ? 0 : blocked(r) ? 1 : 2;
      };
      return { off, at: (t: number) => at(start + t), state };
    };

    const today = day(i.date);
    const spans = scan(today.state, 0, DAY, 120, 7);
    const lit = spans.filter((s) => s.state === 2);
    const sun = total(spans, 2);
    const shade = total(spans, 1);

    const hours: number[][] = [];
    let yearSum = 0;
    const months = MONTHS.map((name, m) => {
      const d = day(writeDay({ year, month: m + 1, day: 21 }));
      const ss = scan(d.state, 0, DAY, 600, 5);
      const row = new Array<number>(24).fill(0);
      for (const s of ss) {
        if (s.state !== 2) continue;
        for (let h = Math.floor(s.from / HOUR); h < 24 && h * HOUR < s.to; h++)
          row[h] += (Math.min(s.to, (h + 1) * HOUR) - Math.max(s.from, h * HOUR)) / 60;
      }
      hours.push(row);
      const got = total(ss, 2);
      yearSum += got;
      return {
        month: name.slice(0, 3),
        sun: got / HOUR,
        shade: total(ss, 1) / HOUR,
      };
    });
    const used = [...Array(24).keys()].filter((h) => hours.some((r) => r[h] >= 0.5));
    // Two-hour blocks keep long days readable.
    const wide = used.length && used[used.length - 1] - used[0] >= 12 ? 2 : 1;
    const cols: number[] = [];
    if (used.length)
      for (let h = used[0] - (used[0] % wide); h <= used[used.length - 1]; h += wide) cols.push(h);

    const unit = i.units === 'us' ? 'ft' : 'm';
    const dist = Math.hypot(i.east, i.north);
    const t = timeSeconds(i.time);
    const ray = today.at(t);
    const el = elevationOf(ray);
    const az = azimuthOf(ray);
    const st = today.state(t);
    const where = `sun ${Math.round(el)}° up in the ${compass(az)}`;

    const shown = spans
      .filter((s) => s.state !== 0 && minute(s.to) > minute(s.from))
      .slice(0, 100)
      .map((s) => ({
        state: s.state === 2 ? 'Sun' : 'Shade',
        start: clock(s.from),
        end: clock(s.to),
        length: minute(s.to) - minute(s.from),
      }));
    const end = (s: number) => (minute(s) >= DAY ? '23:59' : clock(s));

    return {
      sun: minute(sun),
      exposure: exposure(minute(sun)),
      shade: minute(shade),
      open: minute(sun + shade),
      first: lit.length ? end(lit[0].from) : null,
      last: lit.length ? end(lit[lit.length - 1].to) : null,
      offset: today.off,
      yearly: minute(yearSum / 12),
      place:
        dist < 1e-9
          ? `At the center of the ${i.obstacle}`
          : `${formatNumber(dist, { decimals: 1 })} ${unit} ${compass((Math.atan2(i.east, i.north) * 180) / Math.PI)} of the ${i.obstacle}’s center`,
      now:
        st === 0
          ? el > 0
            ? `Below your lowest sun angle, ${where}`
            : 'The sun is down'
          : `${st === 2 ? 'In sun' : 'In shade'}, ${where}`,
      elevation: el,
      azimuth: az,
      shadow: el > 0.5 ? i.height / Math.tan(radians(el)) : null,
      spans: shown,
      months,
      hourly: cols.length
        ? {
            columns: cols.map(String),
            labels: months.map((m) => m.month),
            rows: hours.map((r) =>
              cols.map((h) => Math.round(wide === 2 ? (r[h] + r[h + 1]) / 2 : r[h])),
            ),
          }
        : { columns: [], labels: [], rows: [] },
    };
  },
  checks: {
    'Sun and shade add up to the open sky': (o) => Math.abs(o.sun + o.shade - o.open) <= 60,
    'A day holds at most 24 hours': (o) =>
      o.open <= DAY && o.months.every((m) => m.sun + m.shade <= 24.001),
    'First sun exists exactly when there is sun': (o) => o.sun === 0 || o.first !== null,
  },
  probes: [
    { latitude: 70, longitude: 20, zone: 'Europe/Oslo', date: '2027-06-21' },
    { obstacle: 'wall', east: 0, north: 0.5, height: 50, length: 1000, latitude: 75 },
  ],
  examples: [
    {
      title: 'Garden bed beside a tree in Chicago',
      inputs: {
        latitude: 41.88,
        longitude: -87.63,
        date: '2027-06-21',
        zone: 'America/Chicago',
        obstacle: 'tree',
        height: 10,
        width: 7,
        clear: 2.5,
        east: 4,
        north: 4,
        time: '14:30',
      },
      outputs: { sun: 44960, shade: 9680, open: 54640, yearly: 35895, exposure: 'Full sun' },
      tolerance: 180,
    },
    {
      title: 'Behind a garden wall in London',
      inputs: {
        latitude: 51.5,
        longitude: -0.13,
        date: '2027-05-01',
        zone: 'Europe/London',
        obstacle: 'wall',
        height: 2.5,
        length: 10,
        bearing: 120,
        north: 2,
        time: '15:00',
      },
      outputs: { sun: 33800, shade: 19380, yearly: 20875 },
      tolerance: 180,
    },
    {
      title: 'Winter balcony in Sydney, in feet',
      inputs: {
        latitude: -33.87,
        longitude: 151.21,
        date: '2027-07-15',
        zone: 'Australia/Sydney',
        units: 'us',
        height: 20,
        length: 60,
        bearing: 60,
        east: 10,
        north: -16,
        above: 3,
        lowest: 10,
      },
      outputs: { sun: 11860, shade: 17320, exposure: 'Part shade' },
      tolerance: 180,
    },
    {
      title: 'Singapore in solar time',
      inputs: {
        latitude: 1.35,
        longitude: 103.82,
        date: '2027-05-10',
        obstacle: 'tree',
        height: 12,
        width: 8,
        clear: 0,
        east: -5,
        north: 1,
      },
      outputs: { sun: 30700, shade: 13000 },
      tolerance: 180,
    },
    {
      title: 'Midnight sun in Tromsø',
      inputs: {
        latitude: 69.65,
        longitude: 18.96,
        date: '2027-06-21',
        zone: 'Europe/Oslo',
        height: 3,
        north: -5,
      },
      outputs: { sun: 62660, open: 86400 },
      tolerance: 180,
    },
    {
      title: 'Polar night in Tromsø',
      inputs: {
        latitude: 69.65,
        longitude: 18.96,
        date: '2027-12-21',
        zone: 'Europe/Oslo',
        height: 3,
      },
      outputs: { sun: 0, first: null, shadow: null, exposure: 'Full shade' },
    },
  ],
  refusals: [
    {
      inputs: { latitude: 40, longitude: 0, date: '2040-01-01', height: 2 },
      message: '2025 to 2035',
    },
    {
      inputs: {
        latitude: 40,
        longitude: 0,
        date: '2027-06-01',
        obstacle: 'tree',
        height: 3,
        clear: 3,
      },
      message: 'clearance',
    },
  ],
});
