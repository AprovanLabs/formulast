import { defineFormula, f } from 'formulast';
import { ceil, measure, metricLabel, result, SQFT_PER_ACRE, units } from '../_shared/common';

export default defineFormula({
  title: 'Field seeding rate',
  summary:
    'Finds the seeds per acre and bags to buy for a target stand, allowing for germination, purity, and field loss.',
  about:
    'Divides the stand you want by the share of seed expected to become plants. Germination and purity come from the seed tag. Field survival covers seedlings lost to crusting, cold soil, or pests after they sprout; leave it at 100% if your target already allows for that. Bags to buy are rounded up, while costs count only the seed actually planted. Give a row spacing to see how far apart seeds fall in the row.',
  tags: [
    'seeding rate',
    'planting rate',
    'plant population',
    'pure live seed',
    'seed cost',
    'how much seed do i need',
    'corn',
    'crops',
  ],
  equation:
    'seeding rate = target stand ÷ (germination × purity × survival)\nbags = seeding rate × area ÷ seeds per bag\nin-row spacing = area ÷ (row spacing × seeding rate)',
  sources: [
    {
      title: 'University of Kentucky: Control Seed Costs to Manage Profits',
      url: 'https://engr.uky.edu/sites/default/files/Seed%20Cost%20Calculator_0.pdf',
    },
  ],
  inputs: {
    units: units(),
    stand: measure('plants/acre', 'plants/ha', { label: 'Target stand', min: 100, max: 1e8 }),
    area: measure('acres', 'ha', { label: 'Area to plant', min: 0.1, max: 1e6 }),
    germination: f.percent({ label: 'Germination', min: 10, max: 100, default: 95 }),
    purity: f.percent({ label: 'Purity', min: 10, max: 100, default: 99, advanced: true }),
    survival: f.percent({
      label: 'Field survival',
      min: 10,
      max: 100,
      default: 100,
      help: 'Share of sprouted seeds that make it to the final stand.',
    }),
    bagSeeds: f.number({
      label: 'Seeds per bag',
      min: 100,
      max: 1e8,
      default: 80000,
      help: 'Commonly 80,000 for corn and 140,000 for soybeans.',
    }),
    bagWeight: measure(
      'lb',
      'kg',
      { label: 'Bag weight', min: 0.1, max: 5000, default: 50 },
      { default: 22.7 },
    ),
    price: f.optional(f.money({ label: 'Price per bag', min: 0, max: 100000 })),
    spacing: f.optional(
      measure('in', 'cm', {
        label: 'Row spacing',
        min: 3,
        max: 120,
        help: 'Optional. Gives the spacing between seeds in the row.',
      }),
    ),
  },
  outputs: {
    rate: result('Seeding rate', 'seeds/acre', 'seeds/ha', 0),
    bags: f.integer({ label: 'Bags to buy' }),
    exactBags: f.number({ label: 'Bags used', decimals: 2 }),
    weight: result('Seed weight per area', 'lb/acre', 'kg/ha', 1),
    totalWeight: result('Total seed weight', 'lb', 'kg', 0),
    gap: f.optional(result('Spacing between seeds in the row', 'in', 'cm', 2)),
    costPerArea: f.optional(
      f.money({ label: 'Seed cost per acre', follows: metricLabel('Seed cost per hectare') }),
    ),
    totalCost: f.optional(f.money({ label: 'Total seed cost' })),
  },
  compute: (i) => {
    const rate = i.stand / ((i.germination / 100) * (i.purity / 100) * (i.survival / 100));
    const perArea = rate / i.bagSeeds;
    const exactBags = perArea * i.area;
    // Square inches per acre, or square centimeters per hectare.
    const plot = i.units === 'us' ? SQFT_PER_ACRE * 144 : 1e8;
    const rowLength = plot / (i.spacing ?? 1);
    return {
      rate,
      bags: ceil(exactBags),
      exactBags,
      weight: perArea * i.bagWeight,
      totalWeight: exactBags * i.bagWeight,
      gap: i.spacing === null ? null : rowLength / rate,
      costPerArea: i.price === null ? null : perArea * i.price,
      totalCost: i.price === null ? null : exactBags * i.price,
    };
  },
  examples: [
    {
      title: 'Corn on 250 acres',
      inputs: { stand: 26000, area: 250, bagWeight: 39.8, price: 125, spacing: 30 },
      outputs: { rate: 27645, weight: 13.8, costPerArea: 43.2, bags: 87 },
      tolerance: 0.5,
    },
    {
      title: 'Lower germination lot',
      inputs: {
        stand: 26000,
        area: 250,
        germination: 85,
        bagWeight: 41.23,
        price: 150,
        spacing: 30,
      },
      outputs: {
        rate: 30897.20737,
        weight: 15.92364825,
        bags: 97,
        exactBags: 96.55377302,
        totalWeight: 3980.912062,
        costPerArea: 57.93226381,
        totalCost: 14483.06595,
        gap: 6.767213538,
      },
    },
    {
      title: 'Soybeans with field loss',
      inputs: {
        stand: 120000,
        area: 100,
        germination: 90,
        purity: 100,
        survival: 90,
        bagSeeds: 140000,
        spacing: 15,
      },
      outputs: {
        rate: 148148.1481,
        weight: 52.91005291,
        bags: 106,
        exactBags: 105.8201058,
        totalWeight: 5291.005291,
        gap: 2.822688,
      },
    },
    {
      title: 'Metric maize field',
      inputs: {
        units: 'metric',
        stand: 80000,
        area: 40,
        germination: 95,
        purity: 100,
        bagWeight: 20,
        spacing: 75,
      },
      outputs: {
        rate: 84210.52632,
        weight: 21.05263158,
        bags: 43,
        exactBags: 42.10526316,
        totalWeight: 842.1052632,
        gap: 15.83333333,
      },
    },
    {
      title: 'Metric spacing with every seed growing',
      inputs: {
        units: 'metric',
        stand: 80000,
        area: 10,
        germination: 100,
        purity: 100,
        spacing: 75,
      },
      outputs: { rate: 80000, gap: 16.66666667 },
    },
  ],
});
