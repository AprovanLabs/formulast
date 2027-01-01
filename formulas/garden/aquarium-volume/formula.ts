import { check, defineFormula, f } from 'formulast';
import { KG_PER_LB, L_PER_GAL, qty, unitOf, unitSystem } from '../_shared/units';

export default defineFormula({
  title: 'Aquarium volume',
  summary:
    'Finds the water volume and weight of an aquarium or pond, and the size of a water change.',
  about:
    'Measure the inside of the tank and the height of the water, which is usually a little below the rim. Gravel, rock, and wood take up space, so subtract an allowance, often 5–10%, to get the water actually in the tank. That net figure is the one to use for water changes and for sizing filters and heaters. The weight covers the water only; add the glass, substrate, and stand when checking a floor or cabinet.',
  tags: [
    'fish tank',
    'aquarium',
    'gallons',
    'liters',
    'water change',
    'pond',
    'tank volume',
    'fishkeeping',
    'how many gallons is my tank',
  ],
  equation:
    'rectangular = length × width × water height\ncylinder = π × (diameter ÷ 2)² × water height\ncorner (quarter circle) = π × radius² ÷ 4 × water height\nnet water = volume × (1 − displacement)\n1 US gallon = 231 in³, 1 L of fresh water ≈ 1 kg',
  inputs: {
    units: unitSystem('cm, liters', 'in, gallons'),
    shape: f.choice({
      label: 'Shape',
      default: 'rect',
      help: 'For a cylinder, length is the diameter. For a corner tank, it is the length along one wall.',
      options: { rect: 'Rectangular', cylinder: 'Cylinder', corner: 'Corner (quarter circle)' },
    }),
    length: f.number({
      label: 'Length',
      ...unitOf('cm', 'in'),
      min: 1,
      max: 5000,
    }),
    width: f.optional(
      f.number({
        label: 'Width (front to back)',
        ...unitOf('cm', 'in'),
        min: 1,
        max: 5000,
        when: { shape: 'rect' },
      }),
    ),
    height: f.number({ label: 'Water height', ...unitOf('cm', 'in'), min: 1, max: 1000 }),
    displacement: f.percent({
      label: 'Space taken by gravel and decor',
      min: 0,
      max: 90,
      default: 10,
    }),
    change: f.percent({ label: 'Water change', min: 0, max: 100, default: 25 }),
    salt: f.boolean({
      label: 'Salt water',
      default: false,
      advanced: true,
      help: 'Uses a density of 1.025 kg per liter.',
    }),
  },
  outputs: {
    liters: f.number({
      label: 'Water in the tank',
      follows: { units: { imperial: { label: 'Water in liters' } } },
      unit: 'L',
      decimals: 1,
    }),
    gallons: f.number({
      label: 'Water in US gallons',
      follows: { units: { imperial: { label: 'Water in the tank' } } },
      unit: 'gal',
      decimals: 1,
    }),
    imperialGallons: f.number({
      label: 'Water in imperial gallons',
      unit: 'imp gal',
      decimals: 1,
    }),
    gross: f.text({ label: 'Volume before displacement' }),
    changeAmount: f.text({ label: 'Water to change' }),
    weightKg: f.number({ label: 'Weight of water', unit: 'kg', decimals: 0 }),
    weightLb: f.number({ label: 'Weight of water in lb', unit: 'lb', decimals: 0 }),
  },
  headline: { units: { imperial: 'gallons' } },
  compute: ({ units, shape, length, width, height, displacement, change, salt }) => {
    check(shape !== 'rect' || width !== null, 'Enter the width of the tank.', 'width');
    const area =
      shape === 'rect'
        ? length * width!
        : shape === 'cylinder'
          ? Math.PI * (length / 2) ** 2
          : (Math.PI * length ** 2) / 4;
    const metric = units === 'metric';
    const gross = metric ? (area * height) / 1000 : ((area * height) / 231) * L_PER_GAL;
    const net = gross * (1 - displacement / 100);
    const show = (l: number) => (metric ? qty(l, 'L') : qty(l / L_PER_GAL, 'gal'));
    const kg = net * (salt ? 1.025 : 1);
    return {
      liters: net,
      gallons: net / L_PER_GAL,
      imperialGallons: net / 4.54609,
      gross: show(gross),
      changeAmount: show((net * change) / 100),
      weightKg: kg,
      weightLb: kg / KG_PER_LB,
    };
  },
  examples: [
    {
      title: '90 × 45 × 40 cm tank',
      inputs: { length: 90, width: 45, height: 40 },
      outputs: { gross: '162 L', liters: 145.8, changeAmount: '36.5 L', gallons: 38.516 },
      tolerance: 0.001,
    },
    {
      title: '36 × 18 × 16 in tank',
      inputs: { units: 'imperial', length: 36, width: 18, height: 16, displacement: 0 },
      outputs: { gallons: 44.883, liters: 169.901, weightLb: 374.568 },
      tolerance: 0.001,
    },
    {
      title: 'Cylindrical saltwater tank',
      inputs: { shape: 'cylinder', length: 40, height: 50, displacement: 0, salt: true },
      outputs: { liters: 62.832, weightKg: 64.403 },
      tolerance: 0.001,
    },
    {
      title: 'Corner tank',
      inputs: { shape: 'corner', length: 60, height: 50, displacement: 0 },
      outputs: { liters: 141.372 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { length: 60, height: 30 }, message: 'width' }],
});
