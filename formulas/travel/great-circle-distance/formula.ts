import { defineFormula, degrees, f, radians } from 'formulast';

const POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];
const wrap = (d: number) => ((d % 360) + 360) % 360;
const lat = (label: string) => f.number({ label, unit: '°', min: -90, max: 90, step: 0.1 });
const lon = (label: string) => f.number({ label, unit: '°', min: -180, max: 180, step: 0.1 });

function bearing(p1: number, l1: number, p2: number, l2: number) {
  const y = Math.sin(l2 - l1) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return wrap(degrees(Math.atan2(y, x)));
}

export default defineFormula({
  title: 'Great-circle distance',
  summary:
    'Finds the shortest distance over the globe between two coordinates, with bearings and midpoint.',
  about:
    'The great-circle distance is the “as the crow flies” route between two places. Enter decimal degrees, negative for south and west. The heading along this route changes as you travel, so the starting and finishing bearings usually differ. Earth is treated as a sphere of mean radius 6,371 km, which is within about 0.5% of the true ellipsoidal distance.',
  tags: [
    'great circle',
    'haversine',
    'distance between coordinates',
    'as the crow flies',
    'flight distance',
    'bearing',
    'latitude longitude',
    'gps',
    'how far apart are two places',
  ],
  equation:
    'a = sin²(Δφ/2) + cos φ₁ cos φ₂ sin²(Δλ/2)\nd = 2R · atan2(√a, √(1 − a))\nθ = atan2(sin Δλ cos φ₂, cos φ₁ sin φ₂ − sin φ₁ cos φ₂ cos Δλ)',
  sources: [
    {
      title:
        'Movable Type Scripts, Calculate distance, bearing and more between latitude/longitude points',
      url: 'https://www.movable-type.co.uk/scripts/latlong.html',
    },
    { title: 'Moritz, Geodetic Reference System 1980 (mean Earth radius R₁ = 6371.0088 km)' },
  ],
  inputs: {
    fromLat: lat('Start latitude'),
    fromLon: lon('Start longitude'),
    toLat: lat('End latitude'),
    toLon: lon('End longitude'),
    radius: f.number({
      label: 'Earth radius',
      unit: 'km',
      min: 1,
      max: 1e9,
      default: 6371.0088,
      advanced: true,
    }),
  },
  outputs: {
    km: f.number({ label: 'Distance', unit: 'km', decimals: 1 }),
    miles: f.number({ label: 'In miles', unit: 'mi', decimals: 1 }),
    nauticalMiles: f.number({ label: 'In nautical miles', unit: 'nmi', decimals: 1 }),
    initialBearing: f.number({ label: 'Initial bearing', unit: '°', decimals: 1 }),
    heading: f.text({ label: 'Compass heading' }),
    finalBearing: f.number({ label: 'Final bearing', unit: '°', decimals: 1 }),
    midLat: f.number({ label: 'Midpoint latitude', unit: '°', decimals: 4 }),
    midLon: f.number({ label: 'Midpoint longitude', unit: '°', decimals: 4 }),
  },
  compute: ({ fromLat, fromLon, toLat, toLon, radius }) => {
    const [p1, l1, p2, l2] = [fromLat, fromLon, toLat, toLon].map(radians);
    const a = Math.min(
      1,
      Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2,
    );
    const angle = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const km = radius * angle;
    const same = angle < 1e-12;
    const initialBearing = same ? 0 : bearing(p1, l1, p2, l2);
    const bx = Math.cos(p2) * Math.cos(l2 - l1);
    const by = Math.cos(p2) * Math.sin(l2 - l1);
    const midLat = degrees(
      Math.atan2(Math.sin(p1) + Math.sin(p2), Math.hypot(Math.cos(p1) + bx, by)),
    );
    const midLon = wrap(degrees(l1 + Math.atan2(by, Math.cos(p1) + bx)) + 180) - 180;
    return {
      km,
      miles: km / 1.609344,
      nauticalMiles: km / 1.852,
      initialBearing,
      heading: same ? 'Same point' : POINTS[Math.round(initialBearing / 22.5) % 16],
      finalBearing: same ? 0 : wrap(bearing(p2, l2, p1, l1) + 180),
      midLat,
      midLon,
    };
  },
  examples: [
    {
      title: 'New York JFK to London Heathrow',
      inputs: { fromLat: 40.6413, fromLon: -73.7781, toLat: 51.47, toLon: -0.4543 },
      outputs: {
        km: 5540.019,
        initialBearing: 51.3525,
        finalBearing: 107.9432,
        midLat: 52.2167,
        midLon: -41.3027,
        heading: 'NE',
      },
      tolerance: 0.001,
    },
    {
      title: 'Land’s End to John o’ Groats',
      inputs: {
        fromLat: 50.066389,
        fromLon: -5.714722,
        toLat: 58.643889,
        toLon: -3.07,
        radius: 6371,
      },
      outputs: { km: 968.85, initialBearing: 9.12 },
      tolerance: 0.01,
    },
    {
      title: 'Along the same parallel',
      inputs: { fromLat: 35, fromLon: 45, toLat: 35, toLon: 135 },
      outputs: {
        km: 7871.78,
        initialBearing: 60.162,
        finalBearing: 119.838,
        midLat: 44.719,
        midLon: 90,
      },
      tolerance: 0.001,
    },
    {
      title: 'The same point',
      inputs: { fromLat: 10, fromLon: 20, toLat: 10, toLon: 20 },
      outputs: { km: 0, heading: 'Same point' },
    },
  ],
});
