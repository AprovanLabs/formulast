import { check, defineFormula, degrees, f, radians } from 'formulast';
import { STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, need, num, only, opt, out } from '../_shared/fields';

export default defineFormula({
  title: 'Shaft torsion',
  summary: 'Finds shear stress and twist in a round shaft, or the diameter a torque needs.',
  about:
    'Elastic torsion theory for a straight round shaft, solid or hollow, carrying one torque along its length. Shear stress peaks at the outer surface. When sizing, the diameter is the larger of what the allowable stress and the allowable twist require, and a hollow shaft keeps the bore ratio you give. Shear modulus is about 79 GPa for steel and 26 GPa for aluminum. Bending, fatigue, and stress concentrations at keyways and shoulders are left out.',
  tags: [
    'torsion',
    'shaft',
    'shear stress',
    'angle of twist',
    'polar moment of inertia',
    'shaft diameter',
    'torque',
    'structural',
    'what size shaft do i need',
  ],
  equation:
    'J = π(D⁴ − d⁴) ÷ 32\nτ = T × (D/2) ÷ J\nθ = T × L ÷ (G × J)\nD for stress = ∛(16T ÷ (πτ(1 − k⁴)))\nD for twist = (32TL ÷ (πGθ(1 − k⁴)))^¼, with k = d ÷ D',
  sources: [{ title: 'Gere and Goodno, Mechanics of Materials, chapter on torsion' }],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    goal: f.choice({
      label: 'Find',
      options: { check: 'Stress and twist of a known shaft', size: 'Diameter needed' },
      default: 'check',
    }),
    torque: num('Torque', 'N·m', 0.001, 1e9),
    length: num('Length under torsion', 'm', 0.001, 1000),
    outer: only({ goal: 'check' }, 'Outside diameter', 'mm', 0.1, 1e4),
    inner: num('Bore diameter', 'mm', 0, 1e4, {
      default: 0,
      when: { goal: 'check' },
      help: 'Leave at 0 for a solid shaft.',
    }),
    allowable: only({ goal: 'size' }, 'Allowable shear stress', 'MPa', 0.01, 5000),
    maxTwist: opt('Allowable twist', '°', 0.001, 360, {
      when: { goal: 'size' },
      help: 'Optional limit on twist over the whole length.',
    }),
    ratio: num('Bore to outside diameter ratio', '', 0, 0.95, {
      default: 0,
      step: 0.05,
      when: { goal: 'size' },
      help: 'Leave at 0 for a solid shaft.',
    }),
    modulus: num('Shear modulus', 'GPa', 0.01, 500, { default: 79.3 }),
  },
  outputs: {
    required: maybe('Minimum outside diameter', 'mm', { decimals: 2 }),
    bore: maybe('Bore at that diameter', 'mm', { decimals: 2 }),
    governs: f.optional(f.text({ label: 'Governed by' })),
    stress: out('Maximum shear stress', 'MPa'),
    twist: out('Angle of twist', '°'),
    perMeter: out('Twist per meter', '°/m'),
    polar: out('Polar moment of inertia J', 'cm⁴'),
    stiffness: out('Torsional stiffness', 'N·m/rad'),
  },
  compute: ({ goal, torque, length, outer, inner, allowable, maxTwist, ratio, modulus }) => {
    const t = torque * 1000; // N·mm
    const l = length * 1000;
    const g = modulus * 1000; // MPa
    let d: number;
    let k: number;
    let governs: string | null = null;
    if (goal === 'size') {
      k = ratio;
      const share = 1 - k ** 4;
      const byStress = Math.cbrt(
        (16 * t) / (Math.PI * need(allowable, 'allowable', 'the allowable shear stress') * share),
      );
      const byTwist =
        maxTwist === null ? 0 : ((32 * t * l) / (Math.PI * g * radians(maxTwist) * share)) ** 0.25;
      d = Math.max(byStress, byTwist);
      governs = byTwist > byStress ? 'Allowable twist' : 'Allowable stress';
    } else {
      d = need(outer, 'outer', 'the outside diameter');
      check(inner < d, 'The bore must be smaller than the outside diameter.', 'inner');
      k = inner / d;
    }
    const j = (Math.PI * d ** 4 * (1 - k ** 4)) / 32;
    const twist = degrees((t * l) / (g * j));
    return {
      required: goal === 'size' ? d : null,
      bore: goal === 'size' && k > 0 ? d * k : null,
      governs,
      stress: (t * d) / 2 / j,
      twist,
      perMeter: twist / length,
      polar: j / 1e4,
      stiffness: (g * j) / l / 1000,
    };
  },
  examples: [
    {
      title: 'Solid 40 mm steel shaft',
      inputs: { torque: 500, length: 1.5, outer: 40 },
      outputs: { stress: 39.7887358, twist: 2.15610968, polar: 25.1327412 },
    },
    {
      title: 'Hollow aluminum tube',
      inputs: { torque: 200, length: 2, outer: 50, inner: 40, modulus: 26 },
      outputs: { stress: 13.8020547, twist: 2.43322918 },
    },
    {
      title: 'Diameter for 60 MPa',
      inputs: { goal: 'size', torque: 1000, length: 1, allowable: 60 },
      outputs: { required: 43.948051, stress: 60, governs: 'Allowable stress' },
    },
    {
      title: 'Hollow shaft limited by twist',
      inputs: { goal: 'size', torque: 1000, length: 3, allowable: 80, maxTwist: 1, ratio: 0.6 },
      outputs: { required: 70.9680677, bore: 42.5808406, twist: 1, governs: 'Allowable twist' },
    },
  ],
  refusals: [{ inputs: { torque: 100, length: 1, outer: 20, inner: 25 }, message: 'bore' }],
});
