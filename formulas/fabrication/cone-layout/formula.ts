import { check, defineFormula, degrees, f } from 'formulast';
import { length, lengthOut, result, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Cone layout',
  summary: 'Works out the flat pattern for rolling a right cone or a truncated cone from sheet.',
  about:
    'The flat pattern is a slice of a ring drawn from one center point. Use it for hoppers, concentric reducers, and funnels; set the small diameter to 0 for a pointed cone. Height is measured along the axis. With a plate thickness, the pattern follows the middle of the wall, shifting each diameter by thickness ÷ cos(half angle) at the same height. That assumes both edges are trimmed square to the axis. Split large patterns into equal pieces; every figure except total area is then for one piece. The blank size is the rectangle around one piece laid out symmetrically. No seam allowance, root gap, or stretch is included. Offset (eccentric) cones need a different layout.',
  tags: [
    'cone flat pattern',
    'frustum',
    'truncated cone',
    'reducer layout',
    'hopper',
    'funnel template',
    'sheet metal layout',
    'how to lay out a cone',
  ],
  equation:
    's = √(H² + ((D − d) ÷ 2)²)\nR = s × D ÷ (D − d),  r = R − s\nθ = 180° × (D − d) ÷ s\nD mean = D outside − t ÷ cos α = D inside + t ÷ cos α\nchord = 2R × sin(θ ÷ 2)',
  sources: [
    {
      title: 'RedBison: Cone Flat Pattern Calculator for Truncated Cones',
      url: 'https://redbison.dev/cone-flat-pattern-calculator',
    },
    { title: 'Frustum, Wikipedia', url: 'https://en.wikipedia.org/wiki/Frustum' },
  ],
  inputs: {
    units: unitsField(),
    large: length('Large diameter', 5, 50000),
    small: length('Small diameter', 0, 50000, { help: 'Enter 0 for a pointed cone.' }),
    height: length('Height', 1, 50000),
    thickness: length('Plate thickness', 0, 200, { default: 0, us: 0 }),
    measured: f.choice({
      label: 'Diameters measured',
      default: 'outside',
      options: { outside: 'Outside', inside: 'Inside', mean: 'At mid-thickness' },
    }),
    pieces: f.integer({ label: 'Number of pieces', min: 1, max: 24, default: 1 }),
  },
  outputs: {
    outer: lengthOut('Outer layout radius', 1),
    inner: lengthOut('Inner layout radius', 1),
    sweep: f.number({ label: 'Pattern angle', unit: '°', decimals: 2 }),
    slant: lengthOut('Slant length', 1),
    chord: lengthOut('Outer chord', 1),
    innerChord: f.optional(lengthOut('Inner chord', 1)),
    arc: lengthOut('Outer arc length', 1),
    blankWidth: lengthOut('Blank width', 1),
    blankHeight: lengthOut('Blank height', 1),
    halfAngle: f.number({ label: 'Half angle of cone', unit: '°', decimals: 2 }),
    area: result('Total pattern area', 'm²', 'ft²', 3, 2),
  },
  compute: ({ units, large, small, height, thickness, measured, pieces }) => {
    check(small < large, 'The small diameter must be less than the large one.', 'small');
    const run = (large - small) / 2;
    const s = Math.hypot(height, run);
    const sinA = run / s;
    check(sinA >= 0.01, 'This is nearly a cylinder. Lay it out as a rectangle instead.', 'small');
    const shift =
      measured === 'mean' ? 0 : ((measured === 'outside' ? -1 : 1) * thickness * s) / height;
    const D = large + shift;
    const d = small + shift;
    check(D > 0, 'The plate is too thick for this diameter.', 'thickness');
    check(
      d >= 0 && !(small === 0 && shift !== 0),
      'For a pointed cone with plate thickness, use mid-thickness diameters or a small opening.',
      'small',
    );
    const R = D / 2 / sinA;
    const r = d / 2 / sinA;
    const th = (2 * Math.PI * sinA) / pieces;
    const half = th / 2;
    const width = th >= Math.PI ? 2 * R : 2 * R * Math.sin(half);
    const depth = R - (th >= Math.PI ? R : r) * Math.cos(half);
    const area = Math.PI * sinA * (R * R - r * r);
    return {
      outer: R,
      inner: r,
      sweep: degrees(th),
      slant: s,
      chord: 2 * R * Math.sin(half),
      innerChord: r > 0 ? 2 * r * Math.sin(half) : null,
      arc: R * th,
      blankWidth: width,
      blankHeight: depth,
      halfAngle: degrees(Math.atan2(run, height)),
      area: units === 'us' ? area / 144 : area / 1e6,
    };
  },
  examples: [
    {
      title: 'Reducer from 1000 to 500 mm',
      inputs: { large: 1000, small: 500, height: 500 },
      outputs: {
        outer: 1118.033989,
        inner: 559.0169944,
        sweep: 160.9968944,
        slant: 559.0169944,
        chord: 2205.391647,
        arc: 3141.592654,
        blankWidth: 2205.391647,
        blankHeight: 1025.75463,
        halfAngle: 26.56505118,
        area: 1.317152762,
      },
    },
    {
      title: 'Pointed cone in inches',
      inputs: { units: 'us', large: 12, small: 0, height: 8 },
      outputs: {
        outer: 10,
        inner: 0,
        sweep: 216,
        slant: 10,
        chord: 19.02113033,
        arc: 37.69911184,
        blankWidth: 20.0,
        blankHeight: 13.09016994,
        halfAngle: 36.86989765,
        area: 1.308996939,
      },
    },
    {
      title: 'Shallow frustum over 180°',
      inputs: { large: 600, small: 300, height: 200 },
      outputs: {
        outer: 500,
        inner: 250,
        sweep: 216,
        slant: 250,
        chord: 951.0565163,
        arc: 1884.955592,
        blankWidth: 1000.0,
        blankHeight: 654.5084972,
        halfAngle: 36.86989765,
        area: 0.3534291735,
      },
    },
    {
      title: 'Plate hopper in two pieces',
      inputs: { large: 2000, small: 600, height: 1200, thickness: 10, pieces: 2 },
      outputs: {
        outer: 1973.14676,
        inner: 583.9023615,
        sweep: 90.69678459,
        slant: 1389.244399,
        chord: 2807.366814,
        arc: 3123.407487,
        blankWidth: 2807.366814,
        blankHeight: 1562.783622,
        halfAngle: 30.25643716,
        area: 5.623244715,
      },
    },
    {
      title: 'Inside diameters',
      inputs: { large: 400, small: 200, height: 300, thickness: 3, measured: 'inside' },
      outputs: {
        outer: 637.455532,
        inner: 321.227766,
        sweep: 113.8419958,
        slant: 316.227766,
        chord: 1068.271945,
        arc: 1266.57165,
        blankWidth: 1068.271945,
        blankHeight: 462.1310507,
        halfAngle: 18.43494882,
        area: 0.3011792406,
      },
    },
  ],
  refusals: [{ inputs: { large: 100, small: 100, height: 50 }, message: 'less than' }],
});
