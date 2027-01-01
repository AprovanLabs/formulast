import { defineFormula, f } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

// Typical densities near room temperature in kg/m³.
const MATERIALS = {
  water: ['Water', 1000],
  ice: ['Ice', 917],
  air: ['Air at sea level', 1.225],
  aluminum: ['Aluminum', 2700],
  steel: ['Steel', 7850],
  copper: ['Copper', 8960],
  brass: ['Brass', 8500],
  lead: ['Lead', 11340],
  gold: ['Gold', 19300],
  silver: ['Silver', 10490],
  titanium: ['Titanium', 4510],
  concrete: ['Concrete', 2400],
  glass: ['Glass', 2500],
  oak: ['Oak', 750],
  pine: ['Pine', 500],
  ethanol: ['Ethanol', 789],
  oliveOil: ['Olive oil', 910],
  mercury: ['Mercury', 13534],
} as const;
type Material = keyof typeof MATERIALS | 'custom';

export default defineFormula({
  title: 'Density, mass, and volume',
  summary:
    'Finds density, mass, or volume from the other two, with typical densities for common materials.',
  about:
    'Density is mass divided by volume. Choose what to find and give the other two, or pick a material to use its typical density. Preset values are approximate: wood varies with moisture, alloys with composition, and gases with temperature and pressure. One liter equals 1,000 cubic centimeters, and 1,000 kg/m³ equals 1 g/cm³.',
  tags: [
    'density',
    'mass from volume',
    'volume from mass',
    'how heavy is',
    'specific gravity',
    'rho',
    'kg/m3',
    'g/cm3',
    'what is the density',
  ],
  equation: 'ρ = m ÷ V\nm = ρ·V\nV = m ÷ ρ',
  sources: [textbook(1, '14-1-fluids-density-and-pressure', 'Fluids, Density, and Pressure')],
  headline: { find: { density: 'rho', mass: 'm', volume: 'v' } },
  inputs: {
    find: f.choice({
      label: 'Find',
      options: { density: 'Density', mass: 'Mass', volume: 'Volume' },
      default: 'density',
    }),
    mass: asked('Mass', 'kg', 1e-12, 1e15, { find: ['density', 'volume'] }),
    volume: asked(
      'Volume',
      'L',
      1e-12,
      1e15,
      { find: ['density', 'mass'] },
      '1 L = 1,000 cm³; 1 m³ = 1,000 L.',
    ),
    material: f.choice<Material>({
      label: 'Material',
      default: 'custom',
      when: { find: ['mass', 'volume'] },
      options: {
        custom: 'Enter a density',
        ...Object.fromEntries(
          Object.entries(MATERIALS).map(([k, [n, d]]) => [k, `${n} (${d} kg/m³)`]),
        ),
      } as Record<Material, string>,
    }),
    density: asked('Density', 'kg/m³', 1e-6, 1e12, {
      find: ['mass', 'volume'],
      material: 'custom',
    }),
  },
  outputs: {
    rho: f.number({ label: 'Density', unit: 'kg/m³' }),
    m: f.number({ label: 'Mass', unit: 'kg' }),
    v: f.number({ label: 'Volume', unit: 'L' }),
    gcc: f.number({ label: 'Density in g/cm³', unit: 'g/cm³' }),
    lbft3: f.number({ label: 'Density in lb/ft³', unit: 'lb/ft³' }),
    specific: f.number({ label: 'Specific gravity (water = 1)' }),
    cubic: f.number({ label: 'Volume in cubic meters', unit: 'm³' }),
  },
  compute: ({ find, mass, volume, material, density }) => {
    const m0 = find === 'mass' ? null : need(mass, 'mass', 'the mass');
    const v0 = find === 'volume' ? null : need(volume, 'volume', 'the volume') / 1000;
    const r0 =
      find === 'density'
        ? null
        : material === 'custom'
          ? need(density, 'density', 'a density or pick a material')
          : MATERIALS[material][1];
    const rho = r0 ?? m0! / v0!;
    const m = m0 ?? rho * v0!;
    const v = v0 ?? m / rho;
    return {
      rho,
      m,
      v: v * 1000,
      gcc: rho / 1000,
      lbft3: rho / 16.018463374,
      specific: rho / 1000,
      cubic: v,
    };
  },
  examples: [
    {
      title: 'Density of a metal block',
      inputs: { mass: 0.54, volume: 0.2 },
      outputs: { rho: 2700, gcc: 2.7, lbft3: 168.555494 },
    },
    {
      title: 'Mass of a steel plate',
      inputs: { find: 'mass', volume: 10, material: 'steel' },
      outputs: { m: 78.5, cubic: 0.01 },
    },
    {
      title: 'Volume of a kilogram of gold',
      inputs: { find: 'volume', mass: 1, material: 'gold' },
      outputs: { v: 0.0518134715 },
    },
    {
      title: 'Custom density',
      inputs: { find: 'mass', volume: 200, density: 600 },
      outputs: { m: 120, specific: 0.6 },
    },
  ],
  refusals: [{ inputs: { find: 'mass', volume: 5 }, message: 'pick a material' }],
});
