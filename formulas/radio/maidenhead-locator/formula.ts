import { defineFormula, degrees, f, radians, refuse } from 'formulast';
import { need } from '../_shared/rf';

const BASE = [18, 10, 24, 10];
// Work in whole cells of the finest (8-character) grid to avoid rounding at edges.
const CELLS = 18 * 10 * 24 * 10;
const R = 6371;
const enc = { mode: 'encode' };
const dec = { mode: 'decode' };

function encode(lat: number, lon: number, pairs: number) {
  let x = Math.min(CELLS - 1, Math.floor(((lon + 180) / 360) * CELLS + 1e-9));
  let y = Math.min(CELLS - 1, Math.floor(((lat + 90) / 180) * CELLS + 1e-9));
  let size = CELLS;
  let s = '';
  for (let p = 0; p < pairs; p++) {
    size /= BASE[p];
    const [a, b] = [Math.floor(x / size), Math.floor(y / size)];
    x -= a * size;
    y -= b * size;
    const zero = p === 0 ? 65 : p === 2 ? 97 : 48;
    s += String.fromCharCode(zero + a, zero + b);
  }
  return s;
}

function decode(text: string, field: string) {
  const s = text.trim().toUpperCase();
  if (!/^[A-R]{2}([0-9]{2}([A-X]{2}([0-9]{2})?)?)?$/.test(s))
    return refuse('Enter a locator of 2, 4, 6, or 8 characters, such as FN31pr.', field);
  let [w, h, lon, lat] = [360, 180, -180, -90];
  for (let p = 0; p * 2 < s.length; p++) {
    w /= BASE[p];
    h /= BASE[p];
    const zero = p % 2 ? 48 : 65;
    lon += (s.charCodeAt(p * 2) - zero) * w;
    lat += (s.charCodeAt(p * 2 + 1) - zero) * h;
  }
  return {
    grid: s.slice(0, 4) + s.slice(4, 6).toLowerCase() + s.slice(6),
    w,
    h,
    lon: lon + w / 2,
    lat: lat + h / 2,
  };
}

export default defineFormula({
  title: 'Maidenhead locator',
  summary:
    'Converts between Maidenhead grid squares and coordinates, with distance and bearing to another square.',
  about:
    'Amateur radio operators trade locations as Maidenhead locators. The first pair of characters names a field 20° wide and 10° tall, the next a square of 2° by 1°, the next a subsquare of 5′ by 2.5′, and the last an extended square one tenth that size. Decoded coordinates are the center of the square. Distance and bearing follow the short great-circle path on a spherical Earth.',
  tags: [
    'grid square',
    'grid locator',
    'qth locator',
    'maidenhead',
    'ham radio',
    'what is my grid square',
    'grid square distance',
  ],
  sources: [{ title: 'ARRL, Grid Locator', url: 'https://www.arrl.org/grid-locator' }],
  inputs: {
    mode: f.choice({
      label: 'Convert',
      default: 'encode',
      options: { encode: 'Coordinates to locator', decode: 'Locator to coordinates' },
    }),
    lat: f.optional(
      f.number({
        label: 'Latitude',
        unit: '°',
        min: -90,
        max: 90,
        when: enc,
        help: 'South is negative.',
      }),
    ),
    lon: f.optional(
      f.number({
        label: 'Longitude',
        unit: '°',
        min: -180,
        max: 180,
        when: enc,
        help: 'West is negative.',
      }),
    ),
    length: f.choice({
      label: 'Precision',
      default: 'six',
      when: enc,
      options: { four: '4 characters', six: '6 characters', eight: '8 characters' },
    }),
    locator: f.optional(f.text({ label: 'Locator', maxLength: 12, when: dec })),
    other: f.optional(
      f.text({
        label: 'Other station’s locator',
        maxLength: 12,
        help: 'For distance and bearing.',
      }),
    ),
  },
  outputs: {
    grid: f.text({ label: 'Locator' }),
    centerLat: f.number({ label: 'Center latitude', unit: '°', decimals: 4 }),
    centerLon: f.number({ label: 'Center longitude', unit: '°', decimals: 4 }),
    distance: f.optional(f.number({ label: 'Distance', unit: 'km', decimals: 0 })),
    miles: f.optional(f.number({ label: 'Distance in miles', unit: 'mi', decimals: 0 })),
    bearing: f.optional(f.number({ label: 'Short-path bearing', unit: '°', decimals: 0 })),
    longPath: f.optional(f.number({ label: 'Long-path bearing', unit: '°', decimals: 0 })),
    height: f.number({ label: 'Square height', unit: 'km', decimals: 2 }),
    width: f.number({ label: 'Square width', unit: 'km', decimals: 2 }),
  },
  headline: { mode: { decode: 'centerLat' } },
  compute: (i) => {
    let g: ReturnType<typeof decode>;
    let from: { lat: number; lon: number };
    if (i.mode === 'encode') {
      from = { lat: need(i.lat, 'lat', 'the latitude'), lon: need(i.lon, 'lon', 'the longitude') };
      g = decode(encode(from.lat, from.lon, { four: 2, six: 3, eight: 4 }[i.length]), 'lat');
    } else {
      g = decode(need(i.locator, 'locator', 'a locator'), 'locator');
      from = g;
    }
    let distance: number | null = null;
    let bearing: number | null = null;
    if (i.other?.trim()) {
      const o = decode(i.other, 'other');
      const [p1, p2, dl] = [radians(from.lat), radians(o.lat), radians(o.lon - from.lon)];
      const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
      distance = 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
      if (distance > 1e-6) {
        const y = Math.sin(dl) * Math.cos(p2);
        const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
        bearing = (degrees(Math.atan2(y, x)) + 360) % 360;
      }
    }
    const kmDeg = (Math.PI * R) / 180;
    return {
      grid: g.grid,
      centerLat: g.lat,
      centerLon: g.lon,
      distance,
      miles: distance === null ? null : distance / 1.609344,
      bearing,
      longPath: bearing === null ? null : (bearing + 180) % 360,
      height: g.h * kmDeg,
      width: g.w * kmDeg * Math.cos(radians(g.lat)),
    };
  },
  examples: [
    {
      title: 'W1AW in Newington to Munich',
      inputs: { lat: 41.714775, lon: -72.72726, other: 'JN58td' },
      outputs: { grid: 'FN31pr', distance: 6338.001825, bearing: 52.34800645 },
    },
    {
      title: 'Center of IO91wm',
      inputs: { mode: 'decode', locator: 'IO91WM' },
      outputs: { grid: 'IO91wm', centerLat: 51.520833333, centerLon: -0.125 },
    },
    {
      title: 'Sydney, four characters',
      inputs: { lat: -33.8688, lon: 151.2093, length: 'four' },
      outputs: { grid: 'QF56', centerLat: -33.5, centerLon: 151 },
    },
    {
      title: 'Eight characters',
      inputs: { lat: 41.714775, lon: -72.72726, length: 'eight' },
      outputs: { grid: 'FN31pr21' },
    },
    { title: 'On a grid corner', inputs: { lat: 0, lon: 0 }, outputs: { grid: 'JJ00aa' } },
  ],
  refusals: [{ inputs: { mode: 'decode', locator: 'ZZ99' }, message: 'locator' }],
});
