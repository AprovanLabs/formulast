import { check, defineFormula, f } from 'formulast';
import { L_PER_CUFT, qty, unitSystem, up } from '../_shared/units';

export default defineFormula({
  title: 'Raised bed soil',
  summary:
    'Works out the soil volume for raised beds and how many bags or how much bulk soil to buy.',
  about:
    'Measure the inside of the bed and the depth you want to fill. Loose soil settles after watering, so the default adds 10% extra. The result is given in liters, cubic feet, and cubic yards, which makes it easy to compare bagged and bulk prices. For a homemade blend, split the total by the shares in your recipe, for example 60% topsoil and 40% compost.',
  tags: [
    'raised bed',
    'soil volume',
    'garden bed',
    'cubic yards',
    'topsoil',
    'potting mix',
    'planter',
    'compost',
    'how much soil do i need',
  ],
  equation:
    'volume = length × width × depth\nround bed = π × (diameter ÷ 2)² × depth\nsoil to buy = volume × beds × (1 + extra)\nbags = ceil(soil to buy ÷ bag size)',
  inputs: {
    units: unitSystem('cm, liters', 'ft, in, ft³'),
    shape: f.choice({
      label: 'Shape',
      default: 'rect',
      options: { rect: 'Rectangular', round: 'Round' },
    }),
    length: f.number({
      label: 'Length or diameter',
      min: 0.5,
      max: 5000,
      help: 'Centimeters or feet.',
    }),
    width: f.optional(
      f.number({
        label: 'Width',
        min: 0.5,
        max: 5000,
        help: 'Centimeters or feet. Not needed for round beds.',
      }),
    ),
    depth: f.number({ label: 'Fill depth', min: 1, max: 300, help: 'Centimeters or inches.' }),
    beds: f.integer({ label: 'Number of beds', min: 1, max: 500, default: 1 }),
    bagSize: f.optional(
      f.number({ label: 'Bag size', min: 0.1, max: 5000, help: 'Liters or cubic feet.' }),
    ),
    bagPrice: f.optional(f.money({ label: 'Price per bag', min: 0, max: 10000 })),
    extra: f.percent({
      label: 'Extra for settling',
      min: 0,
      max: 100,
      default: 10,
      advanced: true,
    }),
    compostShare: f.optional(
      f.percent({ label: 'Compost share of the mix', min: 0, max: 100, advanced: true }),
    ),
  },
  outputs: {
    toBuy: f.text({ label: 'Soil to buy' }),
    bags: f.optional(f.integer({ label: 'Bags needed' })),
    cost: f.optional(f.money({ label: 'Cost of bags' })),
    liters: f.number({ label: 'Liters', unit: 'L', decimals: 0 }),
    cubicMeters: f.number({ label: 'Cubic meters', unit: 'm³', decimals: 2 }),
    cubicFeet: f.number({ label: 'Cubic feet', unit: 'ft³', decimals: 1 }),
    cubicYards: f.number({ label: 'Cubic yards', unit: 'yd³', decimals: 2 }),
    compost: f.optional(f.text({ label: 'Compost in the mix' })),
    otherSoil: f.optional(f.text({ label: 'Other soil in the mix' })),
  },
  compute: ({
    units,
    shape,
    length,
    width,
    depth,
    beds,
    bagSize,
    bagPrice,
    extra,
    compostShare,
  }) => {
    check(shape === 'round' || width !== null, 'Enter the width of the bed.', 'width');
    const area = shape === 'round' ? Math.PI * (length / 2) ** 2 : length * width!;
    const metric = units === 'metric';
    const amount =
      (metric ? (area * depth) / 1000 : (area * depth) / 12) * beds * (1 + extra / 100);
    const liters = metric ? amount : amount * L_PER_CUFT;
    const show = (v: number) => (metric ? qty(v, 'L', 0) : qty(v, 'ft³', 1));
    const bags = bagSize === null ? null : up(amount / bagSize);
    const c = compostShare === null ? null : (amount * compostShare) / 100;
    return {
      toBuy: show(amount),
      bags,
      cost: bags !== null && bagPrice !== null ? bags * bagPrice : null,
      liters,
      cubicMeters: liters / 1000,
      cubicFeet: liters / L_PER_CUFT,
      cubicYards: liters / L_PER_CUFT / 27,
      compost: c === null ? null : show(c),
      otherSoil: c === null ? null : show(amount - c),
    };
  },
  examples: [
    {
      title: '240 × 120 cm bed',
      inputs: { length: 240, width: 120, depth: 30, bagSize: 50, bagPrice: 8 },
      outputs: { toBuy: '950 L', liters: 950.4, bags: 20, cost: 160, cubicFeet: 33.563 },
      tolerance: 0.001,
    },
    {
      title: '8 × 4 ft bed',
      inputs: { units: 'imperial', length: 8, width: 4, depth: 11, bagSize: 1.5 },
      outputs: { toBuy: '32.3 ft³', bags: 22, liters: 913.69, cubicYards: 1.195 },
      tolerance: 0.001,
    },
    {
      title: 'Two round planters',
      inputs: { shape: 'round', length: 100, depth: 40, beds: 2, extra: 0, compostShare: 40 },
      outputs: { liters: 628.319, compost: '251 L', otherSoil: '377 L' },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { length: 200, depth: 30 }, message: 'width' }],
});
