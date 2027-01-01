import { defineFormula, f } from 'formulast';
import { modulusOf, optional, STRUCTURAL_CAUTION, solidInputs } from '../_shared/common';

const K = { pinned: 1, fixedFree: 2, fixedPinned: 0.7, fixed: 0.5 };

export default defineFormula({
  title: 'Column buckling',
  summary: 'Estimates the critical buckling load of a column with the Euler and Johnson formulas.',
  about:
    'Slender columns bow sideways under compression before the material crushes. Euler’s formula covers long columns. For shorter ones, where that would overshoot, give a yield strength and Johnson’s parabola takes over. Use the smallest second moment of area of the section. Both formulas assume a straight column loaded on its axis, so real columns fail earlier; apply a generous safety factor.',
  tags: [
    'buckling',
    'euler',
    'critical load',
    'column',
    'strut',
    'slenderness ratio',
    'johnson parabola',
    'structural',
    'when will my column buckle',
  ],
  equation:
    'slenderness λ = K·L ÷ r, r = √(I/A)\nEuler: Pcr = π²EI ÷ (KL)²\nJohnson, when λ < √(2π²E/σy): σcr = σy − (σy·λ/2π)² ÷ E',
  sources: [
    { title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, section 4-12 to 4-14' },
  ],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    length: f.number({ label: 'Length', unit: 'm', min: 0.01, max: 200, step: 0.1 }),
    ends: f.choice({
      label: 'End conditions',
      default: 'pinned',
      options: {
        pinned: 'Pinned both ends (K = 1)',
        fixedFree: 'Fixed and free (K = 2)',
        fixedPinned: 'Fixed and pinned (K = 0.7)',
        fixed: 'Fixed both ends (K = 0.5)',
      },
    }),
    inertia: f.number({ label: 'Least second moment of area I', unit: 'cm⁴', min: 1e-4, max: 1e9 }),
    area: f.number({ label: 'Cross-section area', unit: 'cm²', min: 0.001, max: 1e7 }),
    ...solidInputs,
    yieldStrength: optional(
      'Yield strength',
      'MPa',
      0.1,
      1e4,
      'Recommended. Enables Johnson’s formula for stocky columns.',
    ),
    safety: f.number({
      label: 'Safety factor',
      min: 1,
      max: 20,
      step: 0.5,
      default: 2,
      advanced: true,
    }),
  },
  outputs: {
    critical: f.number({ label: 'Critical buckling load', unit: 'kN' }),
    allowable: f.number({ label: 'Allowable load', unit: 'kN' }),
    stress: f.number({ label: 'Critical stress', unit: 'MPa', decimals: 1 }),
    slenderness: f.number({ label: 'Slenderness ratio', decimals: 1 }),
    transition: f.optional(f.number({ label: 'Euler applies above slenderness', decimals: 1 })),
    method: f.text({ label: 'Method used' }),
  },
  compute: ({ length, ends, inertia, area, material, modulus, yieldStrength: sy, safety }) => {
    const e = modulusOf(material, modulus) * 1000;
    const a = area * 100;
    const r = Math.sqrt((inertia * 1e4) / a);
    const slenderness = (K[ends] * length * 1000) / r;
    const transition = sy === null ? null : Math.sqrt((2 * Math.PI ** 2 * e) / sy);
    const short = sy !== null && slenderness < transition!;
    const stress = short
      ? sy! - (sy! * slenderness) ** 2 / (4 * Math.PI ** 2 * e)
      : (Math.PI ** 2 * e) / slenderness ** 2;
    const critical = (stress * a) / 1000;
    return {
      critical,
      allowable: critical / safety,
      stress,
      slenderness,
      transition,
      method: short ? 'Johnson parabola' : sy === null ? 'Euler (yield not checked)' : 'Euler',
    };
  },
  examples: [
    {
      title: 'Steel rod, 40 mm × 2 m',
      inputs: { length: 2, inertia: 12.5663706, area: 12.5663706, yieldStrength: 250 },
      outputs: { critical: 62.0125534, slenderness: 200, method: 'Euler' },
    },
    {
      title: 'Short aluminum strut',
      inputs: {
        length: 0.5,
        inertia: 1,
        area: 1,
        material: 'custom',
        modulus: 73.1,
        yieldStrength: 324,
      },
      outputs: {
        transition: 66.7,
        slenderness: 50,
        stress: 233.060426,
        method: 'Johnson parabola',
      },
      tolerance: 0.05,
    },
    {
      title: 'Flagpole, fixed base',
      inputs: { length: 3, ends: 'fixedFree', inertia: 50, area: 8 },
      outputs: { critical: 27.4155678, allowable: 13.7077839 },
    },
  ],
});
