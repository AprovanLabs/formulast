import { check, defineFormula, f } from 'formulast';
import { COULOMB, NIST, QE, textbook } from '../_shared/mechanics';

const CHARGE = { uc: 1e-6, nc: 1e-9, pc: 1e-12, mc: 1e-3, c: 1, e: QE };
const LENGTH = { cm: 0.01, mm: 0.001, m: 1, um: 1e-6, nm: 1e-9 };
const byCharge = {
  chargeUnit: {
    nc: { unit: 'nC' },
    pc: { unit: 'pC' },
    mc: { unit: 'mC' },
    c: { unit: 'C' },
    e: { unit: 'e' },
  },
};

export default defineFormula({
  title: 'Coulomb’s law',
  summary:
    'Finds the electric force between two point charges, with the field, potential, and stored energy.',
  about:
    'Two charges push apart when their signs match and pull together when they differ. The force falls with the square of the distance. The field and potential shown are those the first charge creates where the second one sits. Charged spheres act like points at their centers as long as their charge stays evenly spread. A relative permittivity above 1 approximates an insulating medium filling all the space around them.',
  tags: [
    'coulombs law',
    'electric force',
    'electrostatic force',
    'electric field',
    'electric potential',
    'point charge',
    'electrostatics',
    'force between charges',
  ],
  equation:
    'F = k·q₁·q₂ ÷ (εᵣ·r²)\nE = k·q₁ ÷ (εᵣ·r²)\nV = k·q₁ ÷ (εᵣ·r)\nU = k·q₁·q₂ ÷ (εᵣ·r)\nk = 1 ÷ (4π·ε₀) ≈ 8.988 × 10⁹ N·m²/C²',
  sources: [textbook(2, '5-3-coulombs-law', 'Coulomb’s Law'), NIST],
  inputs: {
    chargeUnit: f.choice({
      label: 'Charge unit',
      default: 'uc',
      options: { uc: 'µC', nc: 'nC', pc: 'pC', mc: 'mC', c: 'C', e: 'Elementary charges (e)' },
    }),
    q1: f.number({ label: 'First charge', unit: 'µC', min: -1e20, max: 1e20, follows: byCharge }),
    q2: f.number({ label: 'Second charge', unit: 'µC', min: -1e20, max: 1e20, follows: byCharge }),
    lengthUnit: f.choice({
      label: 'Distance unit',
      default: 'cm',
      options: { cm: 'cm', mm: 'mm', m: 'm', um: 'µm', nm: 'nm' },
    }),
    distance: f.number({
      label: 'Distance between centers',
      unit: 'cm',
      min: 1e-6,
      max: 1e12,
      follows: {
        lengthUnit: {
          mm: { unit: 'mm' },
          m: { unit: 'm' },
          um: { unit: 'µm' },
          nm: { unit: 'nm' },
        },
      },
    }),
    permittivity: f.number({
      label: 'Relative permittivity',
      min: 1,
      max: 1e5,
      default: 1,
      advanced: true,
      help: '1 in vacuum or air, about 80 in water.',
    }),
  },
  outputs: {
    force: f.number({ label: 'Force', unit: 'N' }),
    kind: f.text({ label: 'Interaction' }),
    field: f.number({
      label: 'Field of the first charge at the second',
      unit: 'N/C',
      help: 'Negative means the field points toward the first charge.',
    }),
    potential: f.number({ label: 'Potential of the first charge there', unit: 'V' }),
    energy: f.number({ label: 'Electric potential energy', unit: 'J' }),
    midField: f.number({
      label: 'Net field midway between them',
      unit: 'N/C',
      help: 'Positive points from the first charge toward the second.',
    }),
    midPotential: f.number({ label: 'Potential midway between them', unit: 'V' }),
  },
  compute: ({ chargeUnit, q1, q2, lengthUnit, distance, permittivity }) => {
    const a = q1 * CHARGE[chargeUnit];
    const b = q2 * CHARGE[chargeUnit];
    check(Math.abs(a) <= 1e6 && Math.abs(b) <= 1e6, 'Keep each charge below a million coulombs.');
    const r = distance * LENGTH[lengthUnit];
    const k = COULOMB / permittivity;
    const signed = (k * a * b) / (r * r);
    return {
      force: Math.abs(signed),
      kind: signed > 0 ? 'Repulsion' : signed < 0 ? 'Attraction' : 'No force',
      field: (k * a) / (r * r),
      potential: (k * a) / r,
      energy: (k * a * b) / r,
      midField: (k * (a - b)) / (r / 2) ** 2,
      midPotential: (k * (a + b)) / (r / 2),
    };
  },
  examples: [
    {
      title: 'Two charged spheres 10 cm apart',
      inputs: { q1: 5, q2: -3, distance: 10 },
      outputs: {
        force: 13.4813277,
        kind: 'Attraction',
        field: 4493775.89,
        potential: 449377.589,
        energy: -1.34813277,
      },
    },
    {
      title: 'Proton and electron in hydrogen',
      inputs: { chargeUnit: 'e', q1: 1, q2: -1, lengthUnit: 'nm', distance: 0.0529 },
      outputs: { force: 8.24424423e-8 },
      tolerance: 1e-14,
    },
    {
      title: 'Like charges in nanocoulombs',
      inputs: { chargeUnit: 'nc', q1: 20, q2: 20, lengthUnit: 'm', distance: 0.5 },
      outputs: { kind: 'Repulsion', midField: 0, midPotential: 1438.00829 },
    },
    {
      title: 'Millimeter spacing in oil',
      inputs: {
        chargeUnit: 'pc',
        q1: 100,
        q2: 50,
        lengthUnit: 'mm',
        distance: 5,
        permittivity: 2.2,
      },
      outputs: { force: 8.17050162e-7 },
      tolerance: 1e-12,
    },
    {
      title: 'One coulomb each, a meter apart',
      inputs: { chargeUnit: 'c', q1: 1, q2: 1, lengthUnit: 'm', distance: 1 },
      outputs: { force: 8.98755179e9 },
    },
    {
      title: 'Millicoulombs',
      inputs: { chargeUnit: 'mc', q1: 1, q2: 2, lengthUnit: 'm', distance: 10 },
      outputs: { force: 179.751036 },
    },
    {
      title: 'Micrometer spacing',
      inputs: { chargeUnit: 'e', q1: 1000, q2: 1000, lengthUnit: 'um', distance: 2 },
      outputs: { potential: 0.719982273 },
    },
  ],
});
