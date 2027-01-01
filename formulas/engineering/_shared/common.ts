import { check, type Follows, f, type When } from 'formulast';

export const G = 9.80665;
export const LBF_FT = 1.3558179483314; // N·m
export const HP = 745.69987158227; // W
export const PSI = 6894.757293168; // Pa

export const STRUCTURAL_CAUTION =
  'A first estimate for ideal conditions. Have a qualified engineer check anything that carries people or could cause harm if it fails.';

export const optional = (
  label: string,
  unit: string,
  min: number,
  max: number,
  help?: string,
  advanced?: boolean,
) => f.optional(f.number({ label, unit, min, max, help, advanced }));

/** An optional input shown only while `when` holds. */
export const only = (
  when: When,
  label: string,
  unit: string,
  min: number,
  max: number,
  extra: { help?: string; follows?: Follows<number> } = {},
) => f.optional(f.number({ label, unit, min, max, when, ...extra }));

export function exactly(count: number, values: (number | null)[], message: string) {
  check(values.filter((v) => v !== null).length === count, message);
}

/** Typical Young's modulus in GPa. */
const SOLIDS = {
  steel: ['Steel (200 GPa)', 200],
  stainless: ['Stainless steel (193 GPa)', 193],
  aluminum: ['Aluminum (69 GPa)', 69],
  titanium: ['Titanium (114 GPa)', 114],
  copper: ['Copper (117 GPa)', 117],
  brass: ['Brass (100 GPa)', 100],
  concrete: ['Concrete (30 GPa)', 30],
  timber: ['Softwood timber (11 GPa)', 11],
  custom: ['Custom', 0],
} as const;
export type Solid = keyof typeof SOLIDS;

export const solidInputs = {
  material: f.choice({
    label: 'Material',
    default: 'steel',
    options: Object.fromEntries(Object.entries(SOLIDS).map(([k, v]) => [k, v[0]])) as Record<
      Solid,
      string
    >,
  }),
  modulus: only({ material: 'custom' }, 'Custom Young’s modulus', 'GPa', 0.001, 2000),
};

export function modulusOf(material: Solid, custom: number | null): number {
  if (material !== 'custom') return SOLIDS[material][1];
  check(custom !== null, 'Enter a Young’s modulus for a custom material.', 'modulus');
  return custom;
}

/** Density in kg/m³ and dynamic viscosity in mPa·s. */
const FLUIDS = {
  water: ['Water at 20 °C', 998.2, 1.002],
  hotWater: ['Water at 60 °C', 983.2, 0.467],
  air: ['Air at 20 °C, sea level', 1.204, 0.0181],
  oil: ['Light oil, ISO VG 32 at 40 °C', 860, 27.5],
  custom: ['Custom', 0, 0],
} as const;
export type Fluid = keyof typeof FLUIDS;

export const fluidInputs = {
  fluid: f.choice({
    label: 'Fluid',
    default: 'water',
    options: Object.fromEntries(Object.entries(FLUIDS).map(([k, v]) => [k, v[0]])) as Record<
      Fluid,
      string
    >,
  }),
  density: only({ fluid: 'custom' }, 'Custom density', 'kg/m³', 0.01, 30000),
  viscosity: only({ fluid: 'custom' }, 'Custom dynamic viscosity', 'mPa·s', 0.001, 1e7, {
    help: '1 mPa·s = 1 cP.',
  }),
};

export function fluidOf(fluid: Fluid, density: number | null, viscosity: number | null) {
  if (fluid !== 'custom') return { rho: FLUIDS[fluid][1] as number, mu: FLUIDS[fluid][2] / 1000 };
  check(density !== null, 'Enter the density of the custom fluid.', 'density');
  check(viscosity !== null, 'Enter the viscosity of the custom fluid.', 'viscosity');
  return { rho: density, mu: viscosity / 1000 };
}

export const regime = (re: number) =>
  re < 2300 ? 'Laminar' : re <= 4000 ? 'Transitional' : 'Turbulent';
