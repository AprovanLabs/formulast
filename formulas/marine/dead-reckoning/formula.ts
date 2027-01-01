import { check, defineFormula, degrees, f, radians } from 'formulast';
import { clean, compass, duration, NAVIGATING, need } from '../_shared/sea';

/** Nautical miles per radian: one nautical mile per minute of arc. */
const R = 10800 / Math.PI;
const run = { find: 'position' };
const between = { find: 'course' };
const merc = (lat: number) => Math.asinh(Math.tan(lat));
const wrap = (d: number) => {
  const x = ((((d + 180) % 360) + 360) % 360) - 180;
  return clean(x);
};
function dm(v: number, pos: string, neg: string) {
  const tenths = Math.round(Math.abs(v) * 600);
  const d = Math.floor(tenths / 600);
  const m = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${d}° ${m}′ ${v < 0 && tenths > 0 ? neg : pos}`;
}
const lat = { unit: '°', min: -85, max: 85, help: 'Decimal degrees. South is negative.' };
const lon = { unit: '°', min: -180, max: 180, help: 'Decimal degrees. West is negative.' };

export default defineFormula({
  title: 'Dead reckoning',
  summary:
    'Finds your position after a run on a steady course, or the rhumb line course and distance between two points.',
  about:
    'Dead reckoning carries a known position forward by course, speed, and time. Both directions here follow a rhumb line, the constant true course that plots as a straight line on a Mercator chart. The Earth is treated as a sphere with one nautical mile per minute of latitude, so results can differ from an ellipsoidal chart plotter by a few tenths of a percent. Over ocean crossings a great circle is shorter. Current and leeway are left out.',
  tags: [
    'rhumb line',
    'dr position',
    'loxodrome',
    'course and distance',
    'mercator sailing',
    'navigation',
    'estimated position',
    'latitude longitude',
  ],
  equation:
    'Δψ = ln(tan(π/4 + φ₂/2) ÷ tan(π/4 + φ₁/2))\ncourse = atan2(Δλ, Δψ)\nq = Δφ ÷ Δψ (cos φ on an east–west course)\ndistance = R × √(Δφ² + q²Δλ²), R = 10800 ÷ π nmi',
  sources: [
    {
      title: 'Ed Williams, Aviation Formulary: Rhumb Line Navigation',
      url: 'https://www.edwilliams.org/avform147.htm',
    },
  ],
  caution: NAVIGATING,
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'position',
      options: { position: 'Position after a run', course: 'Course between two points' },
    }),
    lat: f.number({ label: 'Starting latitude', ...lat }),
    lon: f.number({ label: 'Starting longitude', ...lon }),
    course: f.optional(f.number({ label: 'True course', unit: '°', min: 0, max: 360, when: run })),
    speed: f.optional(
      f.number({
        label: 'Speed',
        unit: 'kt',
        min: 0.1,
        max: 100,
        help: 'Optional when finding a course.',
        follows: { find: { position: { help: 'Speed over the ground.' } } },
      }),
    ),
    hours: f.optional(f.number({ label: 'Time run', unit: 'h', min: 0.01, max: 1000, when: run })),
    toLat: f.optional(f.number({ label: 'Destination latitude', ...lat, when: between })),
    toLon: f.optional(f.number({ label: 'Destination longitude', ...lon, when: between })),
  },
  outputs: {
    position: f.optional(f.text({ label: 'Dead reckoning position' })),
    heading: f.optional(f.number({ label: 'Rhumb line course', unit: '°', decimals: 1 })),
    distance: f.number({ label: 'Distance', unit: 'nmi', decimals: 1 }),
    endLat: f.optional(f.number({ label: 'Latitude', unit: '°', decimals: 4 })),
    endLon: f.optional(f.number({ label: 'Longitude', unit: '°', decimals: 4 })),
    time: f.optional(f.text({ label: 'Time for the passage' })),
    reverse: f.optional(f.number({ label: 'Return course', unit: '°', decimals: 1 })),
    greatCircle: f.optional(f.number({ label: 'Great circle distance', unit: 'nmi', decimals: 1 })),
  },
  compute: (i) => {
    const p1 = radians(i.lat);
    if (i.find === 'position') {
      const tc = radians(need(i.course, 'course', 'the course'));
      const distance = need(i.speed, 'speed', 'the speed') * need(i.hours, 'hours', 'the time run');
      const d = distance / R;
      const dLat = clean(d * Math.cos(tc));
      const p2 = p1 + dLat;
      check(
        Math.abs(degrees(p2)) <= 85 + 1e-9,
        'That run goes beyond 85° latitude, where rhumb lines stop being useful.',
        'hours',
      );
      const q = dLat === 0 ? Math.cos(p1) : dLat / (merc(p2) - merc(p1));
      const endLat = degrees(p2);
      const endLon = wrap(i.lon + degrees((d * Math.sin(tc)) / q));
      return {
        position: `${dm(endLat, 'N', 'S')}, ${dm(endLon, 'E', 'W')}`,
        heading: null,
        distance,
        endLat,
        endLon,
        time: null,
        reverse: null,
        greatCircle: null,
      };
    }
    const p2 = radians(need(i.toLat, 'toLat', 'the destination latitude'));
    const dLon = radians(wrap(need(i.toLon, 'toLon', 'the destination longitude') - i.lon));
    const dLat = p2 - p1;
    check(Math.hypot(dLat, dLon) > 1e-10, 'The two points are the same.', 'toLat');
    const dPsi = merc(p2) - merc(p1);
    const q = Math.abs(dPsi) < 1e-11 ? Math.cos(p1) : dLat / dPsi;
    const distance = R * Math.hypot(dLat, q * dLon);
    const heading = compass(degrees(Math.atan2(dLon, dPsi)));
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
    return {
      position: null,
      heading,
      distance,
      endLat: null,
      endLon: null,
      time: i.speed === null ? null : duration((distance / i.speed) * 60),
      reverse: compass(heading + 180),
      greatCircle: 2 * R * Math.asin(Math.sqrt(Math.min(1, a))),
    };
  },
  examples: [
    {
      title: 'Overnight run',
      inputs: { lat: 41.5, lon: -70.5, course: 120, speed: 6.5, hours: 10 },
      outputs: { distance: 65, endLat: 40.95833333, endLon: -69.25252145 },
      tolerance: 0.00001,
    },
    {
      title: 'Due east across the date line',
      inputs: { lat: -60, lon: 179, course: 90, speed: 10, hours: 6 },
      outputs: { endLat: -60, endLon: -179, position: '60° 00.0′ S, 179° 00.0′ W' },
    },
    {
      title: 'Coastal passage',
      inputs: { find: 'course', lat: 50.75, lon: -1.3, toLat: 49.65, toLon: -1.62, speed: 6 },
      outputs: { heading: 190.5478292, distance: 67.13440775 },
    },
    {
      title: 'Formulary example: Los Angeles to New York',
      inputs: { find: 'course', lat: 33.95, lon: -118.4, toLat: 40.633333, toLon: -73.783333 },
      outputs: { heading: 79.32, distance: 2164.6 },
      tolerance: 0.06,
    },
  ],
  refusals: [
    { inputs: { find: 'course', lat: 10, lon: 10, toLat: 10, toLon: 10 }, message: 'same' },
  ],
});
