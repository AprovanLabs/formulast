import { check, defineFormula, degrees, f } from 'formulast';
import {
  angleOut,
  maybeOut,
  need,
  sized,
  sizedOut,
  tape,
  tapeOut,
  unitsInput,
} from '../_shared/shop-units';

const SLOPES = { r5: 5, r6: 6, r7: 7, r8: 8 };

export default defineFormula({
  title: 'Dovetail layout',
  summary:
    'Lays out evenly spaced pins and tails for a through dovetail joint and gives the slope angle.',
  about:
    'The joint starts and ends with a half pin and spaces equal tails between them. Pin widths are measured at their narrow end, which is the end of the tail board. Each sloped side moves over by the tail length divided by the slope ratio, so a 1:8 slope on a 3/4 in tail shifts 3/32 in. Tradition favors 1:6 for softwood and 1:8 for hardwood. Positions are measured from one edge of the board. For half-blind dovetails, enter the depth of the sockets as the tail length.',
  tags: [
    'dovetail layout',
    'dovetail',
    'dovetail angle',
    'dovetail spacing',
    'through dovetail',
    'joinery',
    'pins and tails',
    'how to space dovetails',
  ],
  equation:
    'angle = arctan(1 ÷ r) for a 1:r slope\nshift = tail length ÷ r\ntail width at end = (W − 2 × half pin − (n − 1) × pin) ÷ n\ntail width at baseline = tail width at end − 2 × shift',
  sources: [
    {
      title: 'Alphonse Mattia, Hand Dovetails, Fine Woodworking',
      url: 'https://www.finewoodworking.com/fwnpdffree/011002028.pdf',
    },
    {
      title: 'Axminster Tools, The through dovetail joint: how to mark out the tails',
      url: 'https://www.axminstertools.com/ie/ideas-advice/through-dovetail-joint-mark-out/',
    },
  ],
  inputs: {
    units: unitsInput(),
    width: sized('Board width', [1, 60], [25, 1500]),
    tails: f.integer({ label: 'Number of tails', min: 1, max: 40, default: 4 }),
    depth: sized('Tail length', [0.2, 3, 0.75], [5, 75, 19], {
      help: 'From the end of the tail board to the baseline, usually the thickness of the pin board.',
    }),
    slope: f.choice({
      label: 'Slope',
      options: {
        r8: '1:8 (hardwood)',
        r7: '1:7',
        r6: '1:6 (softwood)',
        r5: '1:5',
        custom: 'Custom ratio',
      },
      default: 'r8',
    }),
    customSlope: f.optional(
      f.number({
        label: 'Run per 1 of rise',
        min: 3,
        max: 20,
        when: { slope: 'custom' },
        help: 'Enter 10 for a 1:10 slope.',
      }),
    ),
    pin: sized('Pin width at narrow end', [0.03, 6, 0.25], [1, 150, 6]),
    halfPin: sized('Half pin width at narrow end', [0.06, 6, 0.375], [1.5, 150, 10], {
      help: 'At each edge of the board.',
    }),
  },
  outputs: {
    tailWidth: sizedOut('Tail width at the end'),
    tailFraction: tapeOut('Tail width'),
    neck: sizedOut('Tail width at the baseline'),
    angle: angleOut('Slope angle', 'Measured from square.'),
    shift: sizedOut('Shift of each sloped side'),
    pinBase: maybeOut('Pin width at the baseline'),
    spacing: maybeOut('Tail center to tail center'),
    layout: f.table({
      label: 'Tail positions from one edge',
      columns: {
        tail: f.integer({ label: 'Tail' }),
        start: sizedOut('End, left'),
        stop: sizedOut('End, right'),
        neckStart: sizedOut('Base, left'),
        neckStop: sizedOut('Base, right'),
      },
    }),
  },
  compute: ({ units, width, tails, depth, slope, customSlope, pin, halfPin }) => {
    const r = slope === 'custom' ? need(customSlope, 'customSlope', 'slope ratio') : SLOPES[slope];
    const shift = depth / r;
    const tailWidth = (width - 2 * halfPin - (tails - 1) * pin) / tails;
    const neck = tailWidth - 2 * shift;
    check(
      neck > 1e-9,
      'The tails come to a point or don’t fit. Use fewer tails, narrower pins, or a gentler slope.',
      'tails',
    );
    const spacing = tailWidth + pin;
    return {
      tailWidth,
      tailFraction: tape(units, tailWidth),
      neck,
      angle: degrees(Math.atan(1 / r)),
      shift,
      pinBase: tails > 1 ? pin + 2 * shift : null,
      spacing: tails > 1 ? spacing : null,
      layout: Array.from({ length: tails }, (_, j) => {
        const start = halfPin + j * spacing;
        const stop = start + tailWidth;
        return { tail: j + 1, start, stop, neckStart: start + shift, neckStop: stop - shift };
      }),
    };
  },
  examples: [
    {
      title: 'Four tails on a 6 in drawer side',
      inputs: { width: 6 },
      outputs: {
        tailWidth: 1.125,
        neck: 0.9375,
        angle: 7.125016,
        shift: 0.09375,
        layout: [
          { start: 0.375, stop: 1.5, neckStart: 0.46875, neckStop: 1.40625 },
          { start: 1.75, stop: 2.875, neckStart: 1.84375, neckStop: 2.78125 },
          { start: 3.125, stop: 4.25, neckStart: 3.21875, neckStop: 4.15625 },
          { start: 4.5, stop: 5.625, neckStart: 4.59375, neckStop: 5.53125 },
        ],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Softwood chest side at 1:6',
      inputs: { width: 10, tails: 5, slope: 'r6', pin: 0.375, halfPin: 0.5 },
      outputs: {
        tailWidth: 1.5,
        neck: 1.25,
        angle: 9.462322,
        shift: 0.125,
        layout: [
          { start: 0.5, stop: 2, neckStart: 0.625, neckStop: 1.875 },
          { start: 2.375, stop: 3.875, neckStart: 2.5, neckStop: 3.75 },
          { start: 4.25, stop: 5.75, neckStart: 4.375, neckStop: 5.625 },
          { start: 6.125, stop: 7.625, neckStart: 6.25, neckStop: 7.5 },
          { start: 8, stop: 9.5, neckStart: 8.125, neckStop: 9.375 },
        ],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Metric box side',
      inputs: { units: 'metric', width: 120, tails: 3, depth: 16, slope: 'r7' },
      outputs: {
        tailWidth: 29.333333,
        neck: 24.761905,
        angle: 8.130102,
        shift: 2.285714,
        layout: [
          { start: 10, stop: 39.333333, neckStart: 12.285714, neckStop: 37.047619 },
          { start: 45.333333, stop: 74.666667, neckStart: 47.619048, neckStop: 72.380952 },
          { start: 80.666667, stop: 110, neckStart: 82.952381, neckStop: 107.714286 },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: 'Single tail with a custom slope',
      inputs: { width: 2, tails: 1, depth: 0.5, slope: 'custom', customSlope: 10, halfPin: 0.25 },
      outputs: {
        tailWidth: 1.5,
        neck: 1.4,
        angle: 5.710593,
        shift: 0.05,
        layout: [{ start: 0.25, stop: 1.75, neckStart: 0.3, neckStop: 1.7 }],
        spacing: null,
      },
      tolerance: 1e-5,
    },
  ],
  refusals: [
    { inputs: { width: 3, tails: 10 }, message: 'fewer tails' },
    { inputs: { width: 6, slope: 'custom' }, message: 'slope ratio' },
  ],
});
