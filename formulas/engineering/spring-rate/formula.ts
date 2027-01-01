import { check, defineFormula, f } from 'formulast';
import { optional } from '../_shared/common';

export default defineFormula({
  title: 'What is the spring rate of my coil spring?',
  summary: 'Finds the stiffness of a helical compression spring and the stress under load.',
  about:
    'A helical spring’s rate climbs with the fourth power of wire diameter and falls with coil diameter and the number of active coils. Springs with closed and ground ends have about two fewer active coils than total coils. Shear modulus is near 79.3 GPa for carbon spring steel and 69 GPa for stainless. A spring index between 4 and 12 is easiest to make. Stress uses the Bergsträsser correction for coil curvature.',
  tags: [
    'spring rate',
    'spring constant',
    'compression spring',
    'coil spring',
    'helical spring',
    'stiffness',
    'wahl factor',
  ],
  equation: 'k = G·d⁴ ÷ (8·D³·n)\nC = D ÷ d, K = (4C + 2) ÷ (4C − 3)\nτ = K × 8FD ÷ (πd³)',
  sources: [{ title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, chapter 10' }],
  inputs: {
    wire: f.number({ label: 'Wire diameter', unit: 'mm', min: 0.05, max: 200, step: 0.1 }),
    outside: f.number({ label: 'Outside coil diameter', unit: 'mm', min: 0.2, max: 5000 }),
    coils: f.number({ label: 'Active coils', min: 1, max: 1000, step: 0.5 }),
    modulus: f.number({ label: 'Shear modulus', unit: 'GPa', min: 1, max: 300, default: 79.3 }),
    load: optional('Working load', 'N', 0, 1e8),
  },
  outputs: {
    rate: f.number({ label: 'Spring rate', unit: 'N/mm' }),
    rateImperial: f.number({ label: 'Spring rate in lbf/in', unit: 'lbf/in' }),
    mean: f.number({ label: 'Mean coil diameter', unit: 'mm' }),
    index: f.number({ label: 'Spring index', decimals: 2 }),
    correction: f.number({ label: 'Stress correction factor', decimals: 3 }),
    travel: f.optional(f.number({ label: 'Deflection under load', unit: 'mm', decimals: 2 })),
    stress: f.optional(f.number({ label: 'Shear stress under load', unit: 'MPa', decimals: 0 })),
  },
  compute: ({ wire: d, outside, coils, modulus, load }) => {
    const mean = outside - d;
    const index = mean / d;
    check(
      index >= 2,
      'The coil is too tight for this wire. Increase the outside diameter.',
      'outside',
    );
    const rate = (modulus * 1000 * d ** 4) / (8 * mean ** 3 * coils);
    const correction = (4 * index + 2) / (4 * index - 3);
    return {
      rate,
      rateImperial: (rate * 25.4) / 4.4482216152605,
      mean,
      index,
      correction,
      travel: load === null ? null : load / rate,
      stress: load === null ? null : (correction * 8 * load * mean) / (Math.PI * d ** 3),
    };
  },
  examples: [
    {
      title: 'Steel spring under 100 N',
      inputs: { wire: 2, outside: 18, coils: 8, load: 100 },
      // torsion of the straightened wire
      outputs: {
        rate: 4.84008789,
        index: 8,
        correction: 1.17241379,
        stress: 597.105442,
      },
    },
    {
      title: 'Soft music-wire spring',
      inputs: { wire: 2.5, outside: 31, coils: 13, modulus: 81 },
      outputs: { rate: 1.314, index: 11.4, correction: 1.117 },
      tolerance: 0.001,
    },
    {
      title: 'Wide, short spring',
      inputs: { wire: 3.5, outside: 50.6, coils: 3.5 },
      outputs: { rate: 4.067, correction: 1.098 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { wire: 5, outside: 10, coils: 5 }, message: 'too tight' }],
});
