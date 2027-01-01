import { check, defineFormula, degrees, f, radians } from 'formulast';
import { maybe, need, num, only, out } from '../_shared/fields';
import { dms, inFeet, lengthUnit, quadrant, readDirection, wrap } from '../_shared/survey';

const coord = (label: string) => num(label, 'm', -1e8, 1e8, { follows: inFeet });
const res = (label: string) => out(label, 'm', { decimals: 3, follows: inFeet });

export default defineFormula({
  title: 'Bearing and distance',
  summary:
    'Finds the bearing and distance between two grid points, or a new point from a bearing and distance.',
  about:
    'The two basic calculations of coordinate geometry on a flat survey grid. The inverse gives direction and distance between known points; the forward, or traverse, calculation locates a new point. Azimuths run clockwise from grid north. Type directions in decimal degrees or degrees, minutes, and seconds, as an azimuth such as 215 30 00 or a quadrant bearing such as S 35°30′ W. Results are on the grid plane and ignore convergence between grid and true north.',
  tags: [
    'bearing and distance',
    'inverse',
    'cogo',
    'azimuth',
    'quadrant bearing',
    'northing easting',
    'surveying',
    'traverse',
    'convert azimuth to bearing',
  ],
  equation:
    'ΔN = N₂ − N₁, ΔE = E₂ − E₁\ndistance = √(ΔN² + ΔE²)\nazimuth = atan2(ΔE, ΔN)\nN₂ = N₁ + d cos(az), E₂ = E₁ + d sin(az)',
  sources: [{ title: 'Ghilani and Wolf, Elementary Surveying, chapter on traverses' }],
  inputs: {
    unit: lengthUnit,
    mode: f.choice({
      label: 'Calculation',
      options: {
        inverse: 'Inverse: direction between two points',
        forward: 'Forward: new point from direction',
      },
      default: 'inverse',
    }),
    n1: coord('Start northing'),
    e1: coord('Start easting'),
    n2: only({ mode: 'inverse' }, 'End northing', 'm', -1e8, 1e8, { follows: inFeet }),
    e2: only({ mode: 'inverse' }, 'End easting', 'm', -1e8, 1e8, { follows: inFeet }),
    direction: f.optional(
      f.text({
        label: 'Azimuth or bearing',
        maxLength: 40,
        when: { mode: 'forward' },
        help: 'Such as 123.75, 123°45′00″, or S 56 15 00 E.',
      }),
    ),
    distance: only({ mode: 'forward' }, 'Horizontal distance', 'm', 0.001, 1e7, {
      follows: inFeet,
    }),
  },
  headline: { mode: { forward: 'endN' } },
  outputs: {
    bearing: f.text({ label: 'Quadrant bearing' }),
    azimuth: f.text({ label: 'Azimuth' }),
    length: res('Horizontal distance'),
    endN: maybe('End northing', 'm', { decimals: 3, follows: inFeet }),
    endE: maybe('End easting', 'm', { decimals: 3, follows: inFeet }),
    decimal: out('Azimuth in decimal degrees', '°', { decimals: 5 }),
    back: f.text({ label: 'Back azimuth' }),
    backBearing: f.text({ label: 'Back bearing' }),
    latitude: res('Latitude (ΔN)'),
    departure: res('Departure (ΔE)'),
  },
  compute: ({ mode, n1, e1, n2, e2, direction, distance }) => {
    let dn: number;
    let de: number;
    let d: number;
    let az: number;
    const fwd = mode === 'forward';
    if (fwd) {
      az = readDirection(need(direction, 'direction', 'a direction'), 'direction');
      d = need(distance, 'distance', 'the distance');
      dn = d * Math.cos(radians(az));
      de = d * Math.sin(radians(az));
      if (Math.abs(dn) < 1e-12 * d) dn = 0;
      if (Math.abs(de) < 1e-12 * d) de = 0;
    } else {
      dn = need(n2, 'n2', 'the end northing') - n1;
      de = need(e2, 'e2', 'the end easting') - e1;
      d = Math.hypot(dn, de);
      check(d > 0, 'The two points are the same. Enter a different end point.', 'n2');
      az = wrap(degrees(Math.atan2(de, dn)));
    }
    return {
      bearing: quadrant(az),
      azimuth: dms(az),
      length: d,
      endN: fwd ? n1 + dn : null,
      endE: fwd ? e1 + de : null,
      decimal: az,
      back: dms(wrap(az + 180)),
      backBearing: quadrant(az + 180),
      latitude: dn,
      departure: de,
    };
  },
  examples: [
    {
      title: 'Inverse between two control points',
      inputs: { n1: 5000, e1: 2000, n2: 5180.5, e2: 1875.25 },
      outputs: {
        length: 219.414704,
        decimal: 325.350264,
        bearing: 'N 34°38′59″ W',
        azimuth: '325°21′01″',
      },
    },
    {
      title: 'Forward from a quadrant bearing',
      inputs: {
        unit: 'ft',
        mode: 'forward',
        n1: 10000,
        e1: 10000,
        direction: 'S 35°30′00″ W',
        distance: 250,
      },
      outputs: { endN: 9796.47112, endE: 9854.82426, decimal: 215.5, back: '35°30′00″' },
    },
    {
      title: 'Forward from an azimuth',
      inputs: { mode: 'forward', n1: 0, e1: 0, direction: '120 15 36', distance: 100 },
      outputs: { endN: -50.3924737, endE: 86.3747567, bearing: 'S 59°44′24″ E' },
    },
    {
      title: 'Due east',
      inputs: { n1: 100, e1: 100, n2: 100, e2: 160 },
      outputs: { length: 60, decimal: 90, bearing: 'N 90°00′00″ E' },
    },
  ],
  refusals: [
    {
      inputs: { mode: 'forward', n1: 0, e1: 0, direction: 'N 95 E', distance: 10 },
      message: '0° to 90°',
    },
    { inputs: { n1: 1, e1: 1, n2: 1, e2: 1 }, message: 'same' },
  ],
});
