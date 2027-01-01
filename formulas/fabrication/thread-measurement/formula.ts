import { check, defineFormula, f } from 'formulast';
import { length, lengthOut } from '../_shared/shop';
import { H, pitchOf, threadInputs } from '../_shared/thread';

export default defineFormula({
  title: 'Thread measurement',
  summary: 'Works out the pitch diameter and three-wire measurement of an external 60° thread.',
  about:
    'Place three equal wires in the thread grooves, two on one side and one opposite, and measure across them with a micrometer. The result uses the basic pitch diameter unless you enter a target from your thread class, such as the maximum or minimum for 2A or 6g; class limits are not built in. Enter a micrometer reading to get the pitch diameter you actually cut. Wires from 0.505 to 1.010 × pitch are usable, and the best size touches the flanks on the pitch line. The method covers straight, single-start 60° threads (ISO metric and Unified). It leaves out the small correction for lead angle and for wire compression, which matter for gauge work and steep helices.',
  tags: [
    'three wire method',
    '3 wire measurement',
    'pitch diameter',
    'measurement over wires',
    'best wire size',
    'thread wires',
    'how to measure pitch diameter',
  ],
  equation:
    'E (basic) = D − 0.649519 × P\nW (best) = 0.57735 × P\nM = E + 3W − 0.866025 × P\nE = M − 3W + 0.866025 × P\nD1 (basic minor) = D − 1.082532 × P',
  sources: [
    {
      title: 'Walden Gage: Three-Wire Pitch Diameter Calculator, formulas used',
      url: 'https://waldengage.com/tools/pitch-diameter-calculator/',
    },
    {
      title: 'Lathe Math: Three-Wire Thread Measurement Calculator (usable wire range)',
      url: 'https://lathemath.com/calculators/threading/thread-wire-calculator',
    },
    {
      title: 'ISO metric screw thread, Wikipedia',
      url: 'https://en.wikipedia.org/wiki/ISO_metric_screw_thread',
    },
  ],
  inputs: {
    ...threadInputs,
    wire: f.optional(
      length('Wire diameter', 0.1, 25, { help: 'Leave empty to use the best wire size.' }),
    ),
    target: f.optional(
      length('Target pitch diameter', 0.5, 300, {
        help: 'From your thread class limits. Leave empty for the basic pitch diameter.',
      }),
    ),
    reading: f.optional(
      length('Measured over wires', 0.5, 350, {
        help: 'Your micrometer reading, to find the actual pitch diameter.',
      }),
    ),
  },
  outputs: {
    overWires: lengthOut('Measurement over wires', 4),
    pitchDiameter: lengthOut('Pitch diameter', 4),
    measured: f.optional(lengthOut('Measured pitch diameter', 4)),
    deviation: f.optional(lengthOut('Measured minus target', 4)),
    bestWire: lengthOut('Best wire size', 4),
    minWire: lengthOut('Smallest usable wire', 4),
    maxWire: lengthOut('Largest usable wire', 4),
    constant: lengthOut('Wire constant (M − E)', 4),
    minor: lengthOut('Basic minor diameter', 3),
  },
  compute: ({ units, diameter: d, pitch, wire, target, reading }) => {
    const p = pitchOf(units, d, pitch);
    const bestWire = p / Math.sqrt(3);
    const minWire = 0.505 * p;
    const maxWire = 1.01 * p;
    const w = wire ?? bestWire;
    check(
      w >= minWire * 0.999 && w <= maxWire * 1.001,
      'Use a wire between 0.505 and 1.010 times the pitch.',
      'wire',
    );
    const basic = d - 0.75 * H * p;
    const e = target ?? basic;
    check(Math.abs(e - basic) <= p, 'That pitch diameter doesn’t fit this thread.', 'target');
    const constant = 3 * w - H * p;
    const measured = reading === null ? null : reading - constant;
    if (measured !== null)
      check(
        Math.abs(measured - basic) <= p,
        'That reading doesn’t fit this thread and wire.',
        'reading',
      );
    return {
      overWires: e + constant,
      pitchDiameter: e,
      measured,
      deviation: measured === null ? null : measured - e,
      bestWire,
      minWire,
      maxWire,
      constant,
      minor: d - 1.25 * H * p,
    };
  },
  examples: [
    {
      title: 'M10 × 1.5, best wires',
      inputs: { diameter: 10, pitch: 1.5 },
      outputs: {
        overWires: 10.32475953,
        pitchDiameter: 9.025721421,
        bestWire: 0.8660254038,
        minor: 8.376202368,
      },
    },
    {
      title: '1/4-20, best wires',
      inputs: { units: 'us', diameter: 0.25, pitch: 20 },
      outputs: {
        overWires: 0.2608253175,
        pitchDiameter: 0.2175240474,
        bestWire: 0.02886751346,
        minor: 0.1958734123,
      },
    },
    {
      title: '1/2-13 at a 2A maximum',
      inputs: { units: 'us', diameter: 0.5, pitch: 13, target: 0.4485 },
      outputs: {
        overWires: 0.5151173388,
        pitchDiameter: 0.4485,
        bestWire: 0.04441155917,
        minor: 0.4167283266,
      },
    },
    {
      title: 'Checking an M12 × 1.75 reading',
      inputs: { diameter: 12, pitch: 1.75, wire: 1, target: 10.8, reading: 12.27 },
      outputs: {
        overWires: 12.28445554,
        pitchDiameter: 10.8,
        bestWire: 1.010362971,
        minor: 10.10556943,
        measured: 10.78554446,
        deviation: -0.01445554338,
      },
    },
  ],
  refusals: [{ inputs: { diameter: 10, pitch: 1.5, wire: 2 }, message: '0.505' }],
});
