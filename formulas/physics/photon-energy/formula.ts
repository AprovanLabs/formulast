import { check, defineFormula, f } from 'formulast';
import { C, CODATA, EV, H, NA } from '../_shared/common';

const BANDS: [number, string][] = [
  [1e-11, 'Gamma rays'],
  [1e-8, 'X-rays'],
  [3.8e-7, 'Ultraviolet'],
  [4.5e-7, 'Visible violet'],
  [4.95e-7, 'Visible blue'],
  [5.7e-7, 'Visible green'],
  [5.9e-7, 'Visible yellow'],
  [6.2e-7, 'Visible orange'],
  [7.5e-7, 'Visible red'],
  [1e-3, 'Infrared'],
  [1, 'Microwaves'],
];

export default defineFormula({
  title: 'Photon energy',
  summary:
    'Converts between the wavelength, frequency, and energy of a photon and names its part of the spectrum.',
  about:
    'A photon’s energy is proportional to its frequency, so shorter wavelengths carry more energy per photon. Give any one of wavelength, frequency, or energy. The energy per mole of photons is useful in photochemistry. Add a beam power to count photons per second. Boundaries between bands of the spectrum are approximate conventions.',
  tags: [
    'photon energy',
    'planck',
    'electron volt',
    'wavelength',
    'electromagnetic spectrum',
    'light',
    'quantum',
    'how much energy in a photon',
  ],
  equation: 'E = h·f = h·c ÷ λ\nh = 6.62607015 × 10⁻³⁴ J·s\n1 eV = 1.602176634 × 10⁻¹⁹ J',
  sources: [CODATA],
  headline: { given: { ev: 'wavelength', kev: 'wavelength' } },
  inputs: {
    given: f.choice({
      label: 'Given as',
      default: 'nm',
      options: {
        nm: 'Wavelength in nm',
        um: 'Wavelength in µm',
        m: 'Wavelength in m',
        thz: 'Frequency in THz',
        ghz: 'Frequency in GHz',
        hz: 'Frequency in Hz',
        ev: 'Energy in eV',
        kev: 'Energy in keV',
      },
    }),
    value: f.number({
      label: 'Wavelength',
      unit: 'nm',
      min: 1e-12,
      max: 1e30,
      follows: {
        given: {
          um: { unit: 'µm' },
          m: { unit: 'm' },
          thz: { label: 'Frequency', unit: 'THz' },
          ghz: { label: 'Frequency', unit: 'GHz' },
          hz: { label: 'Frequency', unit: 'Hz' },
          ev: { label: 'Energy', unit: 'eV' },
          kev: { label: 'Energy', unit: 'keV' },
        },
      },
    }),
    power: f.optional(f.number({ label: 'Beam power', unit: 'mW', min: 1e-9, max: 1e12 })),
  },
  outputs: {
    ev: f.number({ label: 'Photon energy', unit: 'eV' }),
    joules: f.number({ label: 'Energy in joules', unit: 'J' }),
    perMole: f.number({ label: 'Energy per mole of photons', unit: 'kJ/mol' }),
    wavelength: f.number({ label: 'Wavelength', unit: 'nm' }),
    frequency: f.number({ label: 'Frequency', unit: 'THz' }),
    band: f.text({ label: 'Part of the spectrum' }),
    rate: f.optional(f.number({ label: 'Photons per second', unit: '1/s' })),
  },
  compute: ({ value, given, power }) => {
    const E = {
      nm: () => (H * C) / (value * 1e-9),
      um: () => (H * C) / (value * 1e-6),
      m: () => (H * C) / value,
      thz: () => H * value * 1e12,
      ghz: () => H * value * 1e9,
      hz: () => H * value,
      ev: () => value * EV,
      kev: () => value * EV * 1000,
    }[given]();
    const l = (H * C) / E;
    check(
      l > 1e-20 && l < 1e12,
      'That is far outside the usual electromagnetic spectrum. Check the value and unit.',
      'value',
    );
    return {
      ev: E / EV,
      joules: E,
      perMole: (E * NA) / 1000,
      wavelength: l * 1e9,
      frequency: E / H / 1e12,
      band: BANDS.find(([top]) => l < top)?.[1] ?? 'Radio waves',
      rate: power === null ? null : power / 1000 / E,
    };
  },
  examples: [
    {
      title: 'Green laser pointer',
      inputs: { value: 500, given: 'nm', power: 5 },
      outputs: { ev: 2.47968, perMole: 239.253, frequency: 599.585, band: 'Visible green' },
      tolerance: 0.001,
    },
    {
      title: 'A 2 eV photon',
      inputs: { value: 2, given: 'ev' },
      outputs: { wavelength: 619.921, band: 'Visible orange' },
      tolerance: 0.001,
    },
    {
      title: 'Microwave oven',
      inputs: { value: 2.45, given: 'ghz' },
      outputs: { ev: 1.01324e-5, perMole: 0.000977627, band: 'Microwaves' },
      tolerance: 1e-9,
    },
    {
      title: 'X-ray photon',
      inputs: { value: 10, given: 'kev' },
      outputs: { wavelength: 0.123984, band: 'X-rays' },
      tolerance: 0.000001,
    },
  ],
});
