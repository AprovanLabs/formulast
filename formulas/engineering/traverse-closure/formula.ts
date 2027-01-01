import { check, defineFormula, degrees, f, radians, sum } from 'formulast';
import { out } from '../_shared/fields';
import {
  dms,
  inFeet,
  lengthUnit,
  quadrant,
  readDirection,
  SURVEY_CAUTION,
  wrap,
} from '../_shared/survey';

const res = (label: string, decimals = 3) => out(label, 'm', { decimals, follows: inFeet });

export default defineFormula({
  title: 'Traverse closure',
  summary:
    'Computes coordinates, misclosure, and a compass-rule adjustment for a closed loop traverse.',
  about:
    'Enter each course of a loop in order, ending back at the starting point, with directions already balanced for angular error. The gap between the computed end and the start is the linear misclosure, and relative precision divides it by the perimeter. The compass (Bowditch) rule spreads the gap over the courses in proportion to their length, which suits work where angles and distances have similar precision. Area comes from the adjusted coordinates. A least-squares adjustment is the better choice for control networks.',
  tags: [
    'traverse',
    'traverse closure',
    'bowditch',
    'compass rule',
    'misclosure',
    'latitude and departure',
    'surveying',
    'cogo',
    'how to close a traverse',
  ],
  equation:
    'ΔN = L cos az, ΔE = L sin az\nmisclosure e = √((ΣΔN)² + (ΣΔE)²)\nprecision = 1 : ΣL ÷ e\ncorrection = −ΣΔ × L ÷ ΣL\narea = ½ |Σ (Eᵢ Nᵢ₊₁ − Eᵢ₊₁ Nᵢ)|',
  sources: [
    { title: 'Ghilani and Wolf, Elementary Surveying, chapter on traverse computations' },
    { title: 'TxDOT Survey Manual', url: 'https://www.txdot.gov/manuals/row/ess/index.html' },
  ],
  caution: SURVEY_CAUTION,
  inputs: {
    unit: lengthUnit,
    courses: f.table({
      label: 'Courses',
      min: 3,
      max: 100,
      help: 'Directions as azimuths (123 45 30) or quadrant bearings (N 45 30 E).',
      columns: {
        to: f.text({ label: 'To point', maxLength: 20, default: '' }),
        direction: f.text({ label: 'Direction', maxLength: 40 }),
        distance: f.number({ label: 'Distance', unit: 'm', min: 0.001, max: 1e6, follows: inFeet }),
      },
    }),
    n0: f.number({
      label: 'Start northing',
      unit: 'm',
      min: -1e8,
      max: 1e8,
      default: 1000,
      follows: inFeet,
    }),
    e0: f.number({
      label: 'Start easting',
      unit: 'm',
      min: -1e8,
      max: 1e8,
      default: 1000,
      follows: inFeet,
    }),
  },
  outputs: {
    precision: f.text({ label: 'Relative precision' }),
    misclosure: res('Linear misclosure', 4),
    errorN: res('Misclosure in northing', 4),
    errorE: res('Misclosure in easting', 4),
    errorDir: f.optional(f.text({ label: 'Direction of misclosure' })),
    perimeter: res('Perimeter'),
    area: out('Enclosed area', 'm²', { decimals: 2, follows: { unit: { ft: { unit: 'ft²' } } } }),
    large: out('Enclosed area in hectares', 'ha', {
      decimals: 4,
      follows: { unit: { ft: { unit: 'acres', label: 'Enclosed area in acres' } } },
    }),
    points: f.table({
      label: 'Adjusted courses',
      columns: {
        point: f.text({ label: 'To' }),
        bearing: f.text({ label: 'Bearing' }),
        lat: res('Latitude'),
        dep: res('Departure'),
        adjLat: res('Adj. latitude'),
        adjDep: res('Adj. departure'),
        north: res('Northing'),
        east: res('Easting'),
      },
    }),
  },
  compute: ({ unit, courses, n0, e0 }) => {
    const raw = courses.map((c) => {
      const az = readDirection(c.direction, 'courses');
      return {
        az,
        l: c.distance,
        lat: c.distance * Math.cos(radians(az)),
        dep: c.distance * Math.sin(radians(az)),
      };
    });
    const perimeter = sum(raw.map((r) => r.l));
    const clean = (v: number) => (Math.abs(v) < 1e-12 * perimeter ? 0 : v);
    const errorN = clean(sum(raw.map((r) => r.lat)));
    const errorE = clean(sum(raw.map((r) => r.dep)));
    const misclosure = Math.hypot(errorN, errorE);
    let n = 0;
    let e = 0;
    let twice = 0;
    const points = raw.map((r, i) => {
      const adjLat = r.lat - (errorN * r.l) / perimeter;
      const adjDep = r.dep - (errorE * r.l) / perimeter;
      const last = i === raw.length - 1;
      const [n2, e2] = last ? [0, 0] : [n + adjLat, e + adjDep];
      twice += e * n2 - e2 * n;
      n = n2;
      e = e2;
      return {
        point: courses[i].to.trim() || (last ? 'Start' : String(i + 2)),
        bearing: quadrant(r.az),
        lat: r.lat,
        dep: r.dep,
        adjLat,
        adjDep,
        north: n0 + n,
        east: e0 + e,
      };
    });
    check(
      misclosure < 0.5 * perimeter,
      'These courses don’t come back toward the start. Check the directions.',
      'courses',
    );
    const area = Math.abs(twice) / 2;
    return {
      precision: misclosure === 0 ? 'Exact closure' : `1 : ${Math.round(perimeter / misclosure)}`,
      misclosure,
      errorN,
      errorE,
      errorDir: misclosure === 0 ? null : dms(wrap(degrees(Math.atan2(errorE, errorN)))),
      perimeter,
      area,
      large: unit === 'ft' ? area / 43560 : area / 1e4,
      points,
    };
  },
  examples: [
    {
      title: 'Five-sided lot',
      inputs: {
        courses: [
          { to: 'B', direction: 'N 26 10 00 E', distance: 85.97 },
          { to: 'C', direction: 'S 75 25 00 E', distance: 182.6 },
          { to: 'D', direction: 'S 15 30 00 W', distance: 120.45 },
          { to: 'E', direction: 'N 82 05 00 W', distance: 140.2 },
          { to: 'A', direction: 'N 33 23 46 W', distance: 78.77 },
        ],
      },
      outputs: { misclosure: 0.28829877, area: 23785.868243, perimeter: 607.99 },
    },
    {
      title: 'One-acre square with a 0.1 ft gap',
      inputs: {
        unit: 'ft',
        courses: [
          { to: '2', direction: '0', distance: 208.81 },
          { to: '3', direction: '90', distance: 208.71 },
          { to: '4', direction: '180', distance: 208.71 },
          { to: '1', direction: '270', distance: 208.71 },
        ],
      },
      outputs: { misclosure: 0.1, precision: '1 : 8349', area: 43570.2984, large: 1.00023642 },
      tolerance: 0.001,
    },
    {
      title: 'Perfectly closed lot',
      inputs: {
        n0: 0,
        e0: 0,
        courses: [
          { direction: 'E', distance: 40 },
          { direction: 'N', distance: 30 },
          { direction: '270', distance: 40 },
          { direction: 'S', distance: 30 },
        ],
      },
      outputs: {
        area: 1200,
        precision: 'Exact closure',
        points: [
          { east: 40, north: 0 },
          { east: 40, north: 30 },
          { east: 0, north: 30 },
          { east: 0, north: 0 },
        ],
      },
      tolerance: 1e-6,
    },
  ],
});
