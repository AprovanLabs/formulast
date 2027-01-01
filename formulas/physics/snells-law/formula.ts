import { defineFormula, degrees, f, radians } from 'formulast';

export default defineFormula({
  title: 'Snell’s law',
  summary:
    'Finds the angle of refraction, the critical angle, and how much light reflects at a boundary.',
  about:
    'Snell’s law gives the angle at which light continues after crossing between materials with different refractive indices. Angles are measured from the line perpendicular to the surface. Going into a less dense material beyond the critical angle, all the light reflects. The reflected share uses the Fresnel equations for unpolarized light on a smooth, clear surface. Typical indices: air 1.00, water 1.33, window glass 1.52, diamond 2.42.',
  tags: [
    'snells law',
    'snell',
    'refraction',
    'refractive index',
    'critical angle',
    'total internal reflection',
    'optics',
    'brewster angle',
    'how much does light bend',
  ],
  equation: 'n₁·sin θ₁ = n₂·sin θ₂\nθ critical = arcsin(n₂ ÷ n₁)\nθ Brewster = arctan(n₂ ÷ n₁)',
  inputs: {
    n1: f.number({ label: 'Index light starts in', min: 1, max: 5, step: 0.01, default: 1 }),
    n2: f.number({ label: 'Index light enters', min: 1, max: 5, step: 0.01 }),
    angle: f.number({ label: 'Angle of incidence', unit: '°', min: 0, max: 89.9 }),
  },
  outputs: {
    refracted: f.optional(f.number({ label: 'Angle of refraction', unit: '°', decimals: 2 })),
    outcome: f.text({ label: 'What happens' }),
    reflected: f.percent({ label: 'Light reflected', decimals: 1 }),
    critical: f.optional(f.number({ label: 'Critical angle', unit: '°', decimals: 2 })),
    brewster: f.number({ label: 'Brewster’s angle', unit: '°', decimals: 2 }),
    speed: f.number({ label: 'Speed of light in second material', unit: 'km/s', decimals: 0 }),
  },
  compute: ({ n1, n2, angle }) => {
    const t = radians(angle);
    const s2 = (n1 / n2) * Math.sin(t);
    const critical = n1 > n2 ? degrees(Math.asin(n2 / n1)) : null;
    const rest = {
      critical,
      brewster: degrees(Math.atan(n2 / n1)),
      speed: 299792.458 / n2,
    };
    if (s2 >= 1)
      return { refracted: null, outcome: 'Total internal reflection', reflected: 100, ...rest };
    const c1 = Math.cos(t);
    const c2 = Math.sqrt(1 - s2 * s2);
    const rs = ((n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2)) ** 2;
    const rp = ((n2 * c1 - n1 * c2) / (n2 * c1 + n1 * c2)) ** 2;
    return {
      refracted: degrees(Math.asin(s2)),
      outcome:
        n1 === n2 || angle === 0
          ? 'Passes straight through'
          : n2 > n1
            ? 'Bends toward the normal'
            : 'Bends away from the normal',
      reflected: 50 * (rs + rp),
      ...rest,
    };
  },
  examples: [
    {
      title: 'Air into water',
      inputs: { n1: 1, n2: 1.333, angle: 45 },
      outputs: { refracted: 32.0367, reflected: 2.78984, brewster: 53.1232, critical: null },
      tolerance: 0.0001,
    },
    {
      title: 'Glass into air',
      inputs: { n1: 1.5, n2: 1, angle: 30 },
      outputs: { refracted: 48.5904, reflected: 5.51902, critical: 41.8103 },
      tolerance: 0.0001,
    },
    {
      title: 'Trapped inside glass',
      inputs: { n1: 1.5, n2: 1, angle: 60 },
      outputs: { refracted: null, reflected: 100, outcome: 'Total internal reflection' },
    },
    {
      title: 'Straight onto glass',
      inputs: { n2: 1.5, angle: 0 },
      outputs: { refracted: 0, reflected: 4 },
    },
  ],
});
