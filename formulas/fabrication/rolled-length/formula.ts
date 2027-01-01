import { check, defineFormula, f } from 'formulast';
import { given, length, lengthOut, M_PER_FT, measure, result, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Rolled length',
  summary:
    'Finds the length of material on a coil or roll, or the diameter a given length builds to.',
  about:
    'Use this for coils of strip, sheet, film, or paper wound in a single flat spiral. Give the outside diameter to find the length, or the length to find the outside diameter. The core diameter is where the winding starts. The result treats the wound layers as a solid ring with no gaps, so it is sensitive to thickness: measure several layers together and divide, and include any liner or interleaving. Loosely wound or compressible material throws the estimate off. Wire and cable wound side by side on a spool are not covered.',
  tags: [
    'coil length',
    'roll length',
    'strip length',
    'roll diameter',
    'coil calculator',
    'number of wraps',
    'how much is left on a roll',
  ],
  equation: 'L = π × (D² − d²) ÷ (4t)\nD = √(d² + 4tL ÷ π)\nwraps = (D − d) ÷ (2t)',
  inputs: {
    units: unitsField('Metric (mm, m)', 'US (in, ft)'),
    core: length('Core diameter', 1, 10000),
    thickness: length('Material thickness', 0.005, 100),
    outer: f.optional(
      length('Outside diameter', 1, 20000, { help: 'Fill in this or the length.' }),
    ),
    length: f.optional(measure('Length on the roll', ['m', 'ft', M_PER_FT], 0.01, 1000000)),
  },
  solve: { inputs: ['outer', 'length'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Solved' }),
    wound: result('Length on the roll', 'm', 'ft', 2, 1),
    diameter: lengthOut('Outside diameter', 1),
    wraps: f.number({ label: 'Wraps', decimals: 1 }),
    buildup: lengthOut('Radial buildup', 1),
  },
  compute: ({ units, core, thickness: t, outer, length: l }) => {
    given(1, [outer, l], 'Give either an outside diameter or a length.');
    const per = units === 'us' ? 12 : 1000;
    let D: number;
    let L: number;
    if (outer !== null) {
      check(outer > core, 'The outside diameter must be larger than the core.', 'outer');
      D = outer;
      L = (Math.PI * (D * D - core * core)) / (4 * t) / per;
    } else {
      L = l!;
      D = Math.sqrt(core * core + (4 * t * L * per) / Math.PI);
    }
    return {
      lead: outer !== null ? 'wound' : 'diameter',
      wound: L,
      diameter: D,
      wraps: (D - core) / (2 * t),
      buildup: (D - core) / 2,
    };
  },
  examples: [
    {
      title: 'Steel coil, 1.5 mm strip',
      inputs: { core: 508, thickness: 1.5, outer: 1500 },
      outputs: { wound: 1042.975251, diameter: 1500, wraps: 330.6666667 },
    },
    {
      title: 'Coil in inches',
      inputs: { units: 'us', core: 20, thickness: 0.06, outer: 48 },
      outputs: { wound: 2076.94181, diameter: 48, wraps: 233.3333333 },
    },
    {
      title: 'Diameter for 500 m of film',
      inputs: { core: 100, thickness: 0.1, length: 500 },
      outputs: { wound: 500, diameter: 271.4074009, wraps: 857.0370043 },
    },
    {
      title: 'Diameter for 1,000 ft',
      inputs: { units: 'us', core: 3, thickness: 0.01, length: 1000 },
      outputs: { wound: 1000, diameter: 12.71962049, wraps: 485.9810244 },
    },
  ],
  refusals: [{ inputs: { core: 100, thickness: 1, outer: 90 }, message: 'larger than the core' }],
});
