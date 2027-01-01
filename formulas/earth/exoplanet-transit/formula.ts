import { defineFormula, degrees, f } from 'formulast';
import { AU_KM, astronomy, GM_SUN, IAU, R_EARTH_KM, R_JUP_KM, R_SUN_KM } from '../_shared/astro';

export default defineFormula({
  title: 'Exoplanet transit',
  summary:
    'Estimates a planet’s size from the dip in starlight as it passes and its orbital distance from its period.',
  about:
    'When a planet crosses in front of its star, the fraction of light blocked equals the ratio of their disk areas. The time between transits gives the orbital distance through Kepler’s third law. This assumes a circular orbit, an evenly bright star, and a planet that crosses fully inside the star’s disk. Limb darkening and grazing transits make real measurements more involved. Starlight received is relative to what Earth gets from the Sun.',
  tags: [
    'exoplanet transit',
    'transit depth',
    'transit method',
    'planet radius',
    'keplers third law',
    'transit duration',
    'exoplanet',
    'insolation',
  ],
  equation:
    'Rp = R★·√δ\na = ∛(G·M★·P² ÷ 4π²)\nT = (P ÷ π)·asin((R★ ÷ a)·√((1 + k)² − b²))\nS = L★ ÷ a² (au)',
  sources: [
    astronomy(
      '21-4-planets-beyond-the-solar-system-search-and-discovery',
      'Planets beyond the Solar System',
    ),
    { title: 'Winn (2010), Transits and Occultations', url: 'https://arxiv.org/abs/1001.2010' },
    IAU,
  ],
  inputs: {
    depth: f.percent({
      label: 'Transit depth',
      min: 0.00001,
      max: 50,
      help: 'Share of starlight blocked. 100 ppm is 0.01%.',
    }),
    period: f.number({ label: 'Orbital period', unit: 'days', min: 0.05, max: 1e6 }),
    starRadius: f.number({ label: 'Star radius', unit: 'R☉', min: 0.01, max: 1000, default: 1 }),
    starMass: f.number({ label: 'Star mass', unit: 'M☉', min: 0.05, max: 200, default: 1 }),
    starLight: f.optional(
      f.number({
        label: 'Star luminosity',
        unit: 'L☉',
        min: 1e-6,
        max: 1e7,
        help: 'Optional, for the starlight the planet receives.',
      }),
    ),
    impact: f.number({
      label: 'Impact parameter',
      min: 0,
      max: 1,
      default: 0,
      advanced: true,
      help: '0 crosses the center of the star, 1 grazes its edge.',
    }),
  },
  outputs: {
    earths: f.number({ label: 'Planet radius', unit: 'R⊕', decimals: 2 }),
    jupiters: f.number({ label: 'Planet radius in Jupiters', unit: 'R♃', decimals: 3 }),
    kind: f.text({ label: 'Size class' }),
    axis: f.number({ label: 'Orbital distance', unit: 'au' }),
    duration: f.number({ label: 'Transit duration', unit: 'h', decimals: 2 }),
    insolation: f.optional(f.number({ label: 'Starlight received vs. Earth', unit: '×' })),
    equilibrium: f.optional(
      f.number({
        label: 'Equilibrium temperature',
        unit: 'K',
        decimals: 0,
        help: 'Assumes an albedo of 0.3 and even heating.',
      }),
    ),
    chance: f.percent({ label: 'Chance of a transiting alignment', decimals: 2 }),
    inclination: f.number({ label: 'Orbital inclination', unit: '°', decimals: 2 }),
    km: f.number({ label: 'Planet radius in kilometers', unit: 'km', decimals: 0 }),
  },
  compute: (i) => {
    const k = Math.sqrt(i.depth / 100);
    const rs = i.starRadius * R_SUN_KM;
    const rp = rs * k;
    const P = i.period * 86400;
    const a = Math.cbrt((GM_SUN * i.starMass * P * P) / (4 * Math.PI ** 2)) / 1000;
    const au = a / AU_KM;
    const chord = Math.sqrt(Math.max(0, (1 + k) ** 2 - i.impact ** 2));
    const sinI = Math.sqrt(Math.max(1e-12, 1 - ((i.impact * rs) / a) ** 2));
    const S = i.starLight === null ? null : i.starLight / au ** 2;
    const re = rp / R_EARTH_KM;
    return {
      earths: re,
      jupiters: rp / R_JUP_KM,
      km: rp,
      kind:
        re < 1.25
          ? 'Earth-size or smaller'
          : re < 2
            ? 'Super-Earth size'
            : re < 6
              ? 'Neptune size'
              : re < 15
                ? 'Jupiter size'
                : 'Larger than Jupiter',
      axis: au,
      duration: (i.period * 24 * Math.asin(Math.min(1, (rs * chord) / (a * sinI)))) / Math.PI,
      insolation: S,
      equilibrium: S === null ? null : 278.3 * ((1 - 0.3) * S) ** 0.25,
      chance: Math.min(100, (100 * (rs + rp)) / a),
      inclination: degrees(Math.acos(Math.min(1, (i.impact * rs) / a))),
    };
  },
  examples: [
    {
      title: 'A hot Jupiter',
      inputs: { depth: 1.5, period: 3.5247, starRadius: 1.203, starMass: 1.148, starLight: 1.6 },
      outputs: {
        earths: 16.0709643,
        axis: 0.047460224,
        duration: 3.57328677,
        insolation: 710.330422,
      },
    },
    {
      title: 'Earth crossing the Sun',
      inputs: { depth: 0.0084, period: 365.25, starLight: 1 },
      outputs: { earths: 0.999701451, axis: 0.999987409, duration: 13.0953615 },
    },
    {
      title: 'Off-center transit of a red dwarf',
      inputs: { depth: 0.7, period: 6.1, starRadius: 0.1192, starMass: 0.0898, impact: 0.5 },
      outputs: { earths: 1.08781728, duration: 0.848936432 },
    },
  ],
});
