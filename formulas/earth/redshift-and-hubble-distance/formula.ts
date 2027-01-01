import { check, defineFormula, f } from 'formulast';
import { asked, astronomy, C_KMS, LY_PER_PC, need } from '../_shared/astro';

const GYR_PER_MPC_KMS = 977.792221680789; // 1 Mpc / (km/s) in Gyr

export default defineFormula({
  title: 'Redshift and Hubble distance',
  summary: 'Finds redshift, recession speed, and an approximate distance for a galaxy.',
  about:
    'Start from a pair of spectral wavelengths, a redshift, a speed, or a distance. The simple Hubble distance is speed divided by the Hubble constant and suits nearby galaxies, roughly up to z = 0.1. For farther ones, use the comoving distance and lookback time, which assume a flat universe with matter and dark energy. Within about 10 Mpc, local motions can outweigh cosmic expansion. Measurements of the Hubble constant range from about 67 to 73.',
  tags: [
    'redshift',
    'hubble distance',
    'hubbles law',
    'recession velocity',
    'cosmological redshift',
    'lookback time',
    'comoving distance',
    'doppler shift',
    'how far is a galaxy',
  ],
  equation:
    'z = (λ observed − λ rest) ÷ λ rest\nv = c·z (Hubble)   v/c = ((1+z)² − 1) ÷ ((1+z)² + 1) (Doppler)\nd = v ÷ H₀\nD_C = (c ÷ H₀)·∫ dz′ ÷ √(Ωm(1+z′)³ + 1 − Ωm)',
  sources: [
    astronomy('26-5-the-expanding-universe', 'The Expanding Universe'),
    {
      title: 'Hogg (1999), Distance measures in cosmology',
      url: 'https://arxiv.org/abs/astro-ph/9905116',
    },
  ],
  headline: { given: { z: 'speed', speed: 'hubble', distance: 'speed' } },
  inputs: {
    given: f.choice({
      label: 'Known value',
      default: 'wavelength',
      options: {
        wavelength: 'Wavelengths',
        z: 'Redshift z',
        speed: 'Recession speed',
        distance: 'Distance',
      },
    }),
    rest: f.number({
      label: 'Rest wavelength',
      unit: 'nm',
      min: 0.001,
      max: 1e9,
      default: 656.28,
      when: { given: 'wavelength' },
      help: 'Hydrogen-alpha 656.28, Lyman-alpha 121.57.',
    }),
    observed: asked('Observed wavelength', 'nm', 0.001, 1e9, { given: 'wavelength' }),
    z: asked('Redshift z', undefined, -0.9, 20, { given: 'z' }),
    velocity: asked('Recession speed', 'km/s', -100000, 6e6, { given: 'speed' }, 'Treated as c·z.'),
    distance: asked('Hubble distance', 'Mpc', 0.001, 1e5, { given: 'distance' }),
    h0: f.number({ label: 'Hubble constant', unit: 'km/s/Mpc', min: 10, max: 1000, default: 70 }),
    omega: f.number({
      label: 'Matter density Ωm',
      min: 0.05,
      max: 1,
      default: 0.3,
      advanced: true,
    }),
  },
  outputs: {
    redshift: f.number({ label: 'Redshift z' }),
    speed: f.number({ label: 'Recession speed (c·z)', unit: 'km/s', decimals: 0 }),
    hubble: f.optional(f.number({ label: 'Hubble distance', unit: 'Mpc' })),
    hubbleLy: f.optional(f.number({ label: 'Hubble distance in light-years', unit: 'million ly' })),
    doppler: f.number({ label: 'Relativistic Doppler speed', unit: 'km/s', decimals: 0 }),
    comoving: f.optional(f.number({ label: 'Comoving distance', unit: 'Mpc' })),
    lookback: f.optional(f.number({ label: 'Lookback time', unit: 'billion years', decimals: 3 })),
    luminosity: f.optional(f.number({ label: 'Luminosity distance', unit: 'Mpc' })),
    note: f.text({ label: 'Note' }),
  },
  compute: (i) => {
    let z: number;
    if (i.given === 'wavelength')
      z = need(i.observed, 'observed', 'the observed wavelength') / i.rest - 1;
    else if (i.given === 'z') z = need(i.z, 'z', 'the redshift');
    else if (i.given === 'speed') z = need(i.velocity, 'velocity', 'the speed') / C_KMS;
    else z = (need(i.distance, 'distance', 'the distance') * i.h0) / C_KMS;
    check(z > -0.95 && z <= 25, 'That redshift is outside the supported range of −0.95 to 25.');
    const v = C_KMS * z;
    const s = (1 + z) ** 2;
    let comoving: number | null = null,
      lookback: number | null = null;
    if (z > 0) {
      // Simpson's rule over ln(1+z).
      const N = 400;
      const h = Math.log1p(z) / N;
      let dc = 0,
        tl = 0;
      for (let k = 0; k <= N; k++) {
        const a = Math.exp(k * h);
        const w = k === 0 || k === N ? 1 : k % 2 ? 4 : 2;
        const inv = 1 / Math.sqrt(i.omega * a ** 3 + 1 - i.omega);
        dc += w * a * inv;
        tl += w * inv;
      }
      comoving = ((C_KMS / i.h0) * dc * h) / 3;
      lookback = ((GYR_PER_MPC_KMS / i.h0) * tl * h) / 3;
    }
    const d = z > 0 ? v / i.h0 : null;
    return {
      redshift: z,
      speed: v,
      hubble: d,
      hubbleLy: d === null ? null : d * LY_PER_PC,
      doppler: (C_KMS * (s - 1)) / (s + 1),
      comoving,
      lookback,
      luminosity: comoving === null ? null : comoving * (1 + z),
      note:
        z <= 0
          ? 'Approaching: no Hubble distance applies'
          : d! < 10
            ? 'Very close: local motions make this distance unreliable'
            : z > 0.1
              ? 'Beyond z = 0.1, prefer the comoving distance'
              : 'Within the range where Hubble’s law works well',
    };
  },
  examples: [
    {
      title: 'Shifted hydrogen-alpha line',
      inputs: { observed: 670 },
      outputs: { redshift: 0.020905711, hubble: 89.5339211 },
    },
    {
      title: 'Galaxy at z = 1',
      inputs: { given: 'z', z: 1 },
      outputs: { comoving: 3303.82881, lookback: 7.715337, doppler: 179875.475 },
    },
    {
      title: 'Receding at 7000 km/s',
      inputs: { given: 'speed', velocity: 7000 },
      outputs: { hubble: 100 },
    },
    {
      title: 'Speed at 50 Mpc',
      inputs: { given: 'distance', distance: 50, h0: 73 },
      outputs: { speed: 3650 },
    },
    {
      title: 'Early galaxy at z = 10',
      inputs: { given: 'z', z: 10, h0: 67.4, omega: 0.315 },
      outputs: { comoving: 9633.73468, lookback: 13.3240271 },
    },
    {
      title: 'Andromeda approaching',
      inputs: { given: 'speed', velocity: -300 },
      outputs: { hubble: null, redshift: -0.00100069229 },
      tolerance: 1e-9,
    },
  ],
});
