import { defineFormula, f } from 'formulast';
import { C, db, lin, need } from '../_shared/rf';

const len = { unit: 'm', follows: { units: { ft: { unit: 'ft' } } } };

export default defineFormula({
  title: 'Dish antenna gain',
  summary:
    'Estimates the gain and beamwidth of a parabolic dish, or the diameter needed for a target gain.',
  about:
    'A dish’s gain depends on how many wavelengths wide it is and how well the feed lights it. Typical dishes reach 55 to 70 percent aperture efficiency. The half-power beamwidth uses the common approximation of 70 × wavelength ÷ diameter in degrees. The estimate suits dishes at least a few wavelengths across. Surface errors and feed blockage lower real gain, especially at high frequencies.',
  tags: [
    'parabolic antenna',
    'dish gain',
    'beamwidth',
    'aperture efficiency',
    'satellite dish',
    'antenna gain',
    'what size dish do i need',
  ],
  equation: 'G = η (πD ÷ λ)²\nG (dBi) = 10 log₁₀ G\nbeamwidth ≈ 70 λ ÷ D degrees',
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'gain',
      options: { gain: 'Gain from diameter', size: 'Diameter for a gain' },
    }),
    units: f.choice({ label: 'Diameter unit', default: 'm', options: { m: 'Meters', ft: 'Feet' } }),
    freq: f.number({ label: 'Frequency', unit: 'GHz', min: 0.1, max: 300 }),
    diameter: f.optional(
      f.number({ label: 'Diameter', ...len, min: 0.05, max: 2000, when: { find: 'gain' } }),
    ),
    target: f.optional(
      f.number({ label: 'Target gain', unit: 'dBi', min: 5, max: 100, when: { find: 'size' } }),
    ),
    efficiency: f.percent({ label: 'Aperture efficiency', min: 10, max: 100, default: 60 }),
  },
  outputs: {
    gain: f.number({ label: 'Gain', unit: 'dBi', decimals: 1 }),
    size: f.number({ label: 'Diameter', ...len, decimals: 2 }),
    beam: f.number({ label: 'Half-power beamwidth', unit: '°', decimals: 2 }),
    wavelength: f.number({ label: 'Wavelength', unit: 'cm', decimals: 2 }),
    widths: f.number({ label: 'Diameter in wavelengths', decimals: 1 }),
    area: f.number({
      label: 'Effective aperture',
      unit: 'm²',
      decimals: 2,
      follows: { units: { ft: { unit: 'ft²' } } },
    }),
    ideal: f.number({ label: 'Gain at 100% efficiency', unit: 'dBi', decimals: 1 }),
  },
  headline: { find: { size: 'size' } },
  compute: (i) => {
    const u = i.units === 'ft' ? 0.3048 : 1;
    const lam = C / (i.freq * 1e9);
    const eta = i.efficiency / 100;
    const d =
      i.find === 'gain'
        ? need(i.diameter, 'diameter', 'the diameter') * u
        : (Math.sqrt(lin(need(i.target, 'target', 'the target gain')) / eta) * lam) / Math.PI;
    const g = ((Math.PI * d) / lam) ** 2;
    return {
      gain: db(eta * g),
      size: d / u,
      beam: (70 * lam) / d,
      wavelength: lam * 100,
      widths: d / lam,
      area: (eta * Math.PI * d * d) / 4 / (u * u),
      ideal: db(g),
    };
  },
  examples: [
    {
      title: '1.2 m dish at 10 GHz',
      inputs: { freq: 10, diameter: 1.2 },
      outputs: { gain: 39.77172082, beam: 1.748789338 },
    },
    {
      title: '10 ft dish on 1296 MHz',
      inputs: { units: 'ft', freq: 1.296, diameter: 10, efficiency: 55 },
      outputs: { gain: 29.74260957, area: 43.19689899 },
    },
    {
      title: 'Size for 30 dBi at 5.8 GHz',
      inputs: { find: 'size', freq: 5.8, target: 30 },
      outputs: { gain: 30, size: 0.6716874153 },
    },
  ],
});
