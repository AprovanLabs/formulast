import { check, f } from 'formulast';

// Mass in 10^24 kg and volumetric mean radius in km, from the NASA planetary fact sheets.
export const BODIES = {
  earth: { name: 'Earth', mass: 5.9722, radius: 6371 },
  moon: { name: 'Moon', mass: 0.07346, radius: 1737.4 },
  mars: { name: 'Mars', mass: 0.64169, radius: 3389.5 },
  mercury: { name: 'Mercury', mass: 0.3301, radius: 2439.7 },
  venus: { name: 'Venus', mass: 4.8673, radius: 6051.8 },
  jupiter: { name: 'Jupiter', mass: 1898.13, radius: 69911 },
  saturn: { name: 'Saturn', mass: 568.32, radius: 58232 },
  uranus: { name: 'Uranus', mass: 86.811, radius: 25362 },
  neptune: { name: 'Neptune', mass: 102.409, radius: 24622 },
  pluto: { name: 'Pluto', mass: 0.01303, radius: 1188 },
  sun: { name: 'Sun', mass: 1988400, radius: 695700 },
};

export type BodyKey = keyof typeof BODIES | 'custom';

export const NASA = {
  title: 'NASA Goddard Space Flight Center, Planetary Fact Sheets',
  url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/',
};

const options = Object.fromEntries([
  ...Object.entries(BODIES).map(([k, b]) => [k, b.name]),
  ['custom', 'Custom body'],
]) as Record<BodyKey, string>;

export const bodyInputs = () => ({
  body: f.choice<BodyKey>({ label: 'Body', options, default: 'earth' }),
  customMass: f.optional(
    f.number({
      label: 'Custom mass',
      unit: '×10²⁴ kg',
      min: 1e-12,
      max: 1e12,
      help: 'Used only for a custom body. Earth is about 5.97.',
      advanced: true,
    }),
  ),
  customRadius: f.optional(
    f.number({
      label: 'Custom radius',
      unit: 'km',
      min: 0.001,
      max: 1e10,
      help: 'Used only for a custom body.',
      advanced: true,
    }),
  ),
});

/** Mass in kg and radius in m. */
export function bodyOf(key: BodyKey, mass: number | null, radius: number | null) {
  if (key !== 'custom') {
    const b = BODIES[key];
    return { name: b.name, mass: b.mass * 1e24, radius: b.radius * 1000 };
  }
  check(mass !== null, 'Enter the mass of the custom body.', 'customMass');
  check(radius !== null, 'Enter the radius of the custom body.', 'customRadius');
  return { name: 'Custom body', mass: mass * 1e24, radius: radius * 1000 };
}
