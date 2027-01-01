import { defineFormula, f } from 'formulast';

const GAL = 3.785411784;

export default defineFormula({
  title: 'Rainwater harvesting',
  summary: 'Estimates the water a roof yields from a given rainfall, after typical losses.',
  about:
    'One millimeter of rain on one square meter is one liter, and one inch on one square foot is about 0.62 gallons. Use the roof’s footprint seen from above, since pitch doesn’t change how much rain lands on it. Splashing, evaporation, and first-flush diverters waste some; installers commonly assume 75 to 90 percent is captured. Add a tank size to see how full it gets.',
  tags: [
    'rainwater harvesting',
    'rain barrel',
    'rain catchment',
    'cistern',
    'roof runoff',
    'rainfall',
    'water collection',
    'how much rain can i collect',
  ],
  equation:
    'liters = area (m²) × rainfall (mm) × efficiency\ngallons ≈ area (ft²) × rainfall (in) × 0.623 × efficiency',
  sources: [
    {
      title:
        'Texas Water Development Board, The Texas Manual on Rainwater Harvesting, 3rd ed. (2005)',
      url: 'https://www.twdb.texas.gov/publications/brochures/conservation/doc/RainwaterHarvestingManual_3rdedition.pdf',
    },
  ],
  caution:
    'Roof runoff needs proper treatment before anyone drinks it. Check local rules on collection.',
  headline: { units: { us: 'gallons' } },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (m², mm, liters)', us: 'US (ft², inches, gallons)' },
    }),
    area: f.number({
      label: 'Roof footprint area',
      unit: 'm²',
      follows: { units: { us: { unit: 'ft²' } } },
      min: 0.1,
      max: 1e8,
    }),
    rainfall: f.number({
      label: 'Rainfall',
      unit: 'mm',
      follows: { units: { us: { unit: 'in' } } },
      min: 0,
      max: 20000,
    }),
    efficiency: f.percent({ label: 'Collection efficiency', min: 1, max: 100, default: 85 }),
    tank: f.optional(
      f.number({
        label: 'Tank capacity',
        unit: 'L',
        follows: { units: { us: { unit: 'gal' } } },
        min: 0.1,
        max: 1e10,
      }),
    ),
  },
  outputs: {
    liters: f.number({ label: 'Water collected', unit: 'L', decimals: 0 }),
    gallons: f.number({ label: 'Water collected', unit: 'gal', decimals: 0 }),
    cubic: f.number({ label: 'In cubic meters', unit: 'm³', decimals: 2 }),
    lostL: f.number({ label: 'Lost to runoff and splash', unit: 'L', decimals: 0 }),
    lostGal: f.number({ label: 'Lost to runoff and splash', unit: 'gal', decimals: 0 }),
    filled: f.optional(f.percent({ label: 'Tank filled', decimals: 0 })),
    overflowL: f.optional(f.number({ label: 'Overflow', unit: 'L', decimals: 0 })),
    overflowGal: f.optional(f.number({ label: 'Overflow', unit: 'gal', decimals: 0 })),
  },
  compute: ({ units, area, rainfall, efficiency, tank }) => {
    const us = units === 'us';
    const gross = us ? area * 0.09290304 * rainfall * 25.4 : area * rainfall;
    const liters = (gross * efficiency) / 100;
    const cap = tank === null ? null : us ? tank * GAL : tank;
    const over = cap === null ? null : Math.max(0, liters - cap);
    return {
      liters,
      gallons: liters / GAL,
      cubic: liters / 1000,
      lostL: gross - liters,
      lostGal: (gross - liters) / GAL,
      filled: cap === null ? null : Math.min(100, (100 * liters) / cap),
      overflowL: over,
      overflowGal: over === null ? null : over / GAL,
    };
  },
  examples: [
    {
      title: 'House roof in a 20 mm shower',
      inputs: { area: 120, rainfall: 20, efficiency: 85, tank: 1500 },
      outputs: { liters: 2040, lostL: 360, filled: 100, overflowL: 540 },
    },
    {
      title: 'One inch on 1,000 ft²',
      inputs: { units: 'us', area: 1000, rainfall: 1, efficiency: 100 },
      outputs: { gallons: 623.4 },
      tolerance: 0.1,
    },
    {
      title: 'Shed roof and a rain barrel',
      inputs: { units: 'us', area: 100, rainfall: 0.5, efficiency: 80, tank: 55 },
      outputs: { gallons: 24.94, filled: 45.34 },
      tolerance: 0.01,
    },
  ],
});
