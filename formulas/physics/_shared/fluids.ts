import { check, f } from 'formulast';

// Typical densities near room temperature, kg/m³.
const FLUIDS = {
  water: ['Fresh water', 1000],
  seawater: ['Seawater', 1025],
  oil: ['Vegetable oil', 920],
  gasoline: ['Gasoline', 740],
  ethanol: ['Ethanol', 789],
  glycerin: ['Glycerin', 1260],
  mercury: ['Mercury', 13534],
} as const;
type Fluid = keyof typeof FLUIDS | 'custom';

export const fluidInputs = () => ({
  fluid: f.choice<Fluid>({
    label: 'Fluid',
    default: 'water',
    options: Object.fromEntries([
      ...Object.entries(FLUIDS).map(([k, [n, d]]) => [k, `${n} (${d} kg/m³)`]),
      ['custom', 'Custom density'],
    ]) as Record<Fluid, string>,
  }),
  customDensity: f.optional(
    f.number({
      label: 'Custom fluid density',
      unit: 'kg/m³',
      min: 0.01,
      max: 30000,
      advanced: true,
      help: 'Used only when the fluid is set to custom.',
    }),
  ),
});

export function densityOf(fluid: Fluid, custom: number | null) {
  if (fluid !== 'custom') return FLUIDS[fluid][1] as number;
  check(custom !== null, 'Enter the density of the custom fluid.', 'customDensity');
  return custom;
}
