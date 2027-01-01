import { defineFormula, f } from 'formulast';
import { modulusOf, optional, PSI, STRUCTURAL_CAUTION, solidInputs } from '../_shared/common';

export default defineFormula({
  title: 'Stress and strain',
  summary: 'Finds axial stress, strain, and stretch in a bar, rod, or tie under load.',
  about:
    'Stress is force spread over the cross-section, and strain is the stretch as a fraction of length. While the material stays elastic, the two are linked by Young’s modulus. Add the yield strength to get a safety factor. The result assumes an even axial load. Slender parts in compression may buckle well before they yield.',
  tags: [
    'stress',
    'strain',
    'youngs modulus',
    'elastic modulus',
    'elongation',
    'hookes law',
    'safety factor',
    'structural',
    'tensile',
    'how much will this bar stretch',
  ],
  equation: 'σ = F ÷ A\nε = σ ÷ E\nΔL = F·L ÷ (A·E)\nsafety factor = σy ÷ σ',
  caution: STRUCTURAL_CAUTION,
  inputs: {
    force: f.number({ label: 'Axial force', unit: 'kN', min: 0.0001, max: 1e7 }),
    area: f.number({ label: 'Cross-section area', unit: 'mm²', min: 0.01, max: 1e9 }),
    length: f.number({ label: 'Original length', unit: 'mm', min: 0.1, max: 1e7 }),
    ...solidInputs,
    yieldStrength: optional(
      'Yield strength',
      'MPa',
      0.01,
      1e5,
      'Optional. About 250 MPa for mild steel.',
    ),
  },
  outputs: {
    stress: f.number({ label: 'Stress', unit: 'MPa', decimals: 2 }),
    ksi: f.number({ label: 'Stress in ksi', unit: 'ksi', decimals: 2 }),
    strain: f.number({ label: 'Strain', unit: 'µε', decimals: 1 }),
    elongation: f.number({ label: 'Change in length', unit: 'mm', decimals: 4 }),
    stiffness: f.number({ label: 'Axial stiffness', unit: 'kN/mm' }),
    safety: f.optional(f.number({ label: 'Safety factor against yield', decimals: 2 })),
  },
  compute: ({ force, area, length, material, modulus, yieldStrength }) => {
    const e = modulusOf(material, modulus) * 1000;
    const stress = (force * 1000) / area;
    const strain = stress / e;
    return {
      stress,
      ksi: (stress * 1e6) / PSI / 1000,
      strain: strain * 1e6,
      elongation: strain * length,
      stiffness: (e * area) / length / 1000,
      safety: yieldStrength === null ? null : yieldStrength / stress,
    };
  },
  examples: [
    {
      title: 'Steel tie rod',
      inputs: { force: 20, area: 200, length: 2000, yieldStrength: 250 },
      outputs: {
        stress: 100,
        strain: 500,
        elongation: 1,
        stiffness: 20,
        safety: 2.5,
        ksi: 14.5038,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Aluminum bar',
      inputs: { force: 6.9, area: 100, length: 500, material: 'aluminum' },
      outputs: { stress: 69, strain: 1000, elongation: 0.5, safety: null },
    },
    {
      title: 'Custom material',
      inputs: { force: 10, area: 100, length: 1000, material: 'custom', modulus: 50 },
      outputs: { stress: 100, strain: 2000, elongation: 2, stiffness: 5 },
    },
  ],
});
