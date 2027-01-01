import { check, defineFormula, f } from 'formulast';
import { given, length, lengthOut, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Scallop height',
  summary: 'Finds the stepover for a target scallop height with a ball end mill, or the reverse.',
  about:
    'A ball end mill leaves a ridge, called a scallop or cusp, between neighboring passes. Give either the height you can accept or the stepover you plan to use. The geometry assumes parallel passes on a flat surface. On a slope, measure stepover along the surface: a fixed horizontal stepover stretches by 1 ÷ cos(slope). The result is a theoretical peak-to-valley height. It is much larger than average roughness Ra, and runout, deflection, and feed marks make real surfaces rougher. For small stepovers the height grows with the square of the stepover.',
  tags: [
    'cusp height',
    'stepover',
    'ball end mill',
    'ball nose',
    'surface finish',
    '3d milling',
    'cnc',
    'what stepover should i use',
  ],
  equation: 'h = R − √(R² − (s ÷ 2)²)\ns = 2 × √(h × (2R − h))\nh ≈ s² ÷ (8R) for small stepovers',
  sources: [
    {
      title: 'MFG Calcs: Scallop (Cusp) Height Formula',
      url: 'https://www.mfgcalcs.com/formulas/scallop-height-formula',
    },
  ],
  inputs: {
    units: unitsField(),
    diameter: length('Ball diameter', 0.1, 200),
    target: f.optional(
      length('Target scallop height', 0.0001, 50, { help: 'Fill in this or the stepover.' }),
    ),
    stepover: f.optional(length('Stepover', 0.001, 200)),
  },
  solve: { inputs: ['target', 'stepover'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Solved' }),
    step: lengthOut('Stepover', 4),
    height: lengthOut('Scallop height', 5),
    share: f.percent({ label: 'Stepover as share of diameter', decimals: 1 }),
  },
  compute: ({ diameter, target, stepover }) => {
    given(1, [target, stepover], 'Give either a target height or a stepover.');
    const r = diameter / 2;
    let s: number;
    let h: number;
    if (target !== null) {
      check(target <= r, 'The height can’t exceed the ball radius.', 'target');
      h = target;
      s = 2 * Math.sqrt(h * (2 * r - h));
    } else {
      s = stepover!;
      check(s <= diameter, 'The stepover can’t exceed the ball diameter.', 'stepover');
      const q = (s / 2) ** 2;
      h = q / (r + Math.sqrt(Math.max(0, r * r - q)));
    }
    return {
      lead: target !== null ? 'step' : 'height',
      step: s,
      height: h,
      share: (100 * s) / diameter,
    };
  },
  examples: [
    {
      title: '10 mm ball, 5 µm scallop',
      inputs: { diameter: 10, target: 0.005 },
      outputs: { step: 0.4471017781, lead: 'step' },
    },
    {
      title: '6 mm ball at 0.5 mm stepover',
      inputs: { diameter: 6, stepover: 0.5 },
      outputs: { height: 0.01043481422, share: 8.333333333 },
    },
    {
      title: 'Half-inch ball at 0.010 in stepover',
      inputs: { units: 'us', diameter: 0.5, stepover: 0.01 },
      outputs: { height: 5.0005001e-5 },
      tolerance: 1e-8,
    },
    {
      title: 'Quarter-inch ball, 0.0002 in scallop',
      inputs: { units: 'us', diameter: 0.25, target: 0.0002 },
      outputs: { step: 0.01413647764 },
      tolerance: 1e-7,
    },
  ],
  refusals: [{ inputs: { diameter: 6, stepover: 7 }, message: 'exceed' }],
});
