import { check, defineFormula, f, radians } from 'formulast';
import {
  angleOut,
  maybeOut,
  sized,
  sizedOut,
  tape,
  tapeOut,
  unitsInput,
} from '../_shared/shop-units';

export default defineFormula({
  title: 'Segmented ring',
  summary:
    'Finds the segment length, strip width, and miter angle for a segmented turning ring or polygon frame.',
  about:
    'Each segment is a trapezoid with both ends cut at half the angle it spans. For a turned ring, the outer flats sit on the outside circle and the inner corners on the inside circle, so the ring can be turned fully round; the allowance adds wood on both faces. For a polygon frame, the diameter is measured across the flats and the width is that of the strip itself. The strip length assumes you flip the strip between cuts so segments alternate. Small angle errors add up around the ring, so cut a test ring first.',
  tags: [
    'segmented ring',
    'segmented turning',
    'segment length',
    'miter angle',
    'polygon frame',
    'woodturning',
    'octagon frame',
    'how long to cut segments',
  ],
  equation:
    'θ = 180° ÷ n\nouter edge = 2Ro × tan θ\nturned ring: inner edge = 2Ri × sin θ, strip width = Ro − Ri × cos θ\nframe: inner edge = outer edge − 2w × tan θ\nstrip length = n(outer + inner)/2 + (outer − inner)/2 + (n + 1) × kerf ÷ cos θ',
  sources: [
    {
      title: 'The Tool Mill, Segmented rings and polygon frames',
      url: 'https://thetoolmill.com/guides/segmented-rings-and-polygon-frames.html',
    },
  ],
  inputs: {
    units: unitsInput(),
    shape: f.choice({
      label: 'Ring type',
      options: { turned: 'Turned round', frame: 'Left as a polygon' },
      default: 'turned',
    }),
    diameter: sized('Outside diameter', [1, 240], [25, 6000], {
      help: 'The finished circle for a turned ring, or across the flats for a polygon.',
    }),
    width: sized('Wall or strip width', [0.1, 60], [2, 1500], {
      help: 'Finished wall thickness for a turned ring, or the width of the strip for a polygon.',
    }),
    segments: f.integer({ label: 'Segments per ring', min: 4, max: 96, default: 12 }),
    allowance: sized('Turning allowance per face', [0, 2, 0.125], [0, 50, 3], {
      when: { shape: 'turned' },
      help: 'Extra wood on the outside and inside for truing the ring.',
    }),
    rings: f.integer({ label: 'Number of rings', min: 1, max: 100, default: 1 }),
    kerf: sized('Saw kerf', [0, 0.5, 0.125], [0, 12, 3], { advanced: true }),
  },
  outputs: {
    outerEdge: sizedOut('Outer edge of each segment', { help: 'Long point to long point.' }),
    outerFraction: tapeOut('Outer edge'),
    miter: angleOut('Miter angle at each end', 'Measured from a square cut.'),
    innerEdge: sizedOut('Inner edge of each segment'),
    stripWidth: sizedOut('Strip width to cut'),
    acrossCorners: sizedOut('Diameter across outer corners'),
    insideDiameter: maybeOut('Finished inside diameter'),
    included: angleOut('Angle each segment spans'),
    pieces: f.integer({ label: 'Segments to cut' }),
    stripLength: sizedOut('Strip length needed'),
  },
  compute: ({ units, shape, diameter, width, segments: n, allowance, rings, kerf }) => {
    const t = radians(180 / n);
    const turned = shape === 'turned';
    const extra = turned ? allowance : 0;
    const ro = diameter / 2 + extra;
    const ri = diameter / 2 - width - extra;
    check(
      ri > 1e-9,
      turned
        ? 'The wall and turning allowance must be less than half the diameter.'
        : 'The strip width must be less than half the diameter.',
      'width',
    );
    const outerEdge = 2 * ro * Math.tan(t);
    const stripWidth = turned ? ro - ri * Math.cos(t) : width;
    const innerEdge = outerEdge - 2 * stripWidth * Math.tan(t);
    const pieces = n * rings;
    return {
      outerEdge,
      outerFraction: tape(units, outerEdge),
      miter: 180 / n,
      innerEdge,
      stripWidth,
      acrossCorners: (2 * ro) / Math.cos(t),
      insideDiameter: turned ? diameter - 2 * width : null,
      included: 360 / n,
      pieces,
      stripLength:
        (pieces * (outerEdge + innerEdge)) / 2 +
        (outerEdge - innerEdge) / 2 +
        ((pieces + 1) * kerf) / Math.cos(t),
    };
  },
  examples: [
    {
      title: '12-segment bowl ring',
      inputs: { diameter: 10, width: 1 },
      outputs: {
        outerEdge: 2.746479,
        innerEdge: 2.005848,
        stripWidth: 1.382037,
        miter: 15,
        acrossCorners: 10.611581,
        pieces: 12,
        stripLength: 30.566601,
        insideDiameter: 8,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Octagonal frame, 24 in across flats',
      inputs: { shape: 'frame', diameter: 24, width: 1.5, segments: 8 },
      outputs: { outerEdge: 9.941, innerEdge: 8.698, miter: 22.5, insideDiameter: null },
      tolerance: 0.001,
    },
    {
      title: 'Three metric rings of 16',
      inputs: { units: 'metric', diameter: 250, width: 20, segments: 16, rings: 3 },
      outputs: {
        outerEdge: 50.921566,
        innerEdge: 39.798426,
        stripWidth: 27.959901,
        miter: 11.25,
        acrossCorners: 261.015337,
        pieces: 48,
        stripLength: 2332.721272,
      },
      tolerance: 0.001,
    },
    {
      title: 'Hexagonal planter frame',
      inputs: { shape: 'frame', diameter: 18, width: 3, segments: 6 },
      outputs: { outerEdge: 10.392, innerEdge: 6.928 },
      tolerance: 0.001,
    },
    {
      title: 'Metric hexagonal frame',
      inputs: { units: 'metric', shape: 'frame', diameter: 400, width: 50, segments: 6 },
      outputs: {
        outerEdge: 230.940108,
        innerEdge: 173.205081,
        stripWidth: 50,
        miter: 30,
        acrossCorners: 461.880215,
        pieces: 6,
        stripLength: 1265.55179,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { diameter: 6, width: 3 }, message: 'less than half' }],
});
