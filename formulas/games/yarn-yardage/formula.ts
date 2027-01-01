import { check, defineFormula, f } from 'formulast';

const M_PER_YD = 0.9144;
const len = { unit: 'yd', follows: { unit: { m: { unit: 'm' } } } };
const swatch = { patternLength: null };

export default defineFormula({
  title: 'Yarn yardage',
  summary:
    'Estimates how much yarn and how many skeins a project needs, from a pattern or a weighed swatch.',
  about:
    'When substituting yarn in a pattern, enter the length the pattern calls for and the length in one skein of your yarn. For your own design, knit or crochet a swatch, weigh it, and enter its size and weight along with the total area of the finished fabric. The estimate scales the swatch up by area. Add a margin of about 10% for swatching, tails, and differences in tension, and buy all skeins from one dye lot.',
  tags: [
    'yarn',
    'yardage',
    'skeins',
    'knitting',
    'crochet',
    'yarn substitution',
    'swatch',
    'how much yarn do i need',
  ],
  equation:
    'length needed = pattern length, or swatch weight × (project area ÷ swatch area) × (skein length ÷ skein weight)\nwith margin = length needed × (1 + margin)\nskeins = ceil(with margin ÷ skein length)',
  inputs: {
    unit: f.choice({ label: 'Length unit', default: 'yd', options: { yd: 'Yards', m: 'Meters' } }),
    skeinLength: f.number({ label: 'Length per skein', ...len, min: 1, max: 100000 }),
    patternLength: f.optional(
      f.number({
        label: 'Length the pattern calls for',
        ...len,
        min: 1,
        max: 1e6,
        help: 'Leave blank to estimate from a swatch.',
      }),
    ),
    skeinWeight: f.optional(f.number({ label: 'Weight per skein', unit: 'g', min: 1, max: 10000 })),
    swatchWeight: f.optional(
      f.number({ label: 'Swatch weight', when: swatch, unit: 'g', min: 0.1, max: 10000 }),
    ),
    swatchArea: f.optional(
      f.number({
        label: 'Swatch area',
        when: swatch,
        min: 0.1,
        max: 1e6,
        help: 'Width × height, in any unit. A 4 × 4 in swatch is 16.',
      }),
    ),
    projectArea: f.optional(
      f.number({
        label: 'Total project area',
        when: swatch,
        min: 0.1,
        max: 1e8,
        help: 'In the same unit as the swatch area.',
      }),
    ),
    margin: f.percent({ label: 'Extra margin', min: 0, max: 100, default: 10 }),
    price: f.optional(f.money({ label: 'Price per skein', min: 0, max: 10000, advanced: true })),
  },
  outputs: {
    skeins: f.integer({ label: 'Skeins to buy' }),
    yards: f.number({
      label: 'Length needed with margin',
      unit: 'yd',
      decimals: 0,
      follows: { unit: { m: { label: 'In yards' } } },
    }),
    meters: f.number({
      label: 'In meters',
      unit: 'm',
      decimals: 0,
      follows: { unit: { m: { label: 'Length needed with margin' } } },
    }),
    grams: f.optional(f.number({ label: 'Weight needed', unit: 'g', decimals: 0 })),
    leftover: f.number({ label: 'Left over after the margin', ...len, decimals: 0 }),
    cost: f.optional(f.money({ label: 'Total cost' })),
  },
  compute: ({
    unit,
    skeinLength,
    patternLength,
    skeinWeight,
    swatchWeight,
    swatchArea,
    projectArea,
    margin,
    price,
  }) => {
    let base = patternLength;
    if (base === null) {
      check(
        skeinWeight !== null &&
          swatchWeight !== null &&
          swatchArea !== null &&
          projectArea !== null,
        'Enter the pattern length, or fill in the skein weight and all three swatch and project fields.',
        'patternLength',
      );
      base = ((swatchWeight * projectArea) / swatchArea) * (skeinLength / skeinWeight);
    }
    const needed = base * (1 + margin / 100);
    const skeins = Math.ceil(needed / skeinLength - 1e-9);
    const meters = unit === 'm' ? needed : needed * M_PER_YD;
    return {
      skeins,
      yards: meters / M_PER_YD,
      meters,
      grams: skeinWeight === null ? null : (needed / skeinLength) * skeinWeight,
      leftover: Math.max(0, skeins * skeinLength - needed),
      cost: price === null ? null : skeins * price,
    };
  },
  examples: [
    {
      title: 'Substituting yarn for a sweater',
      inputs: { skeinLength: 220, patternLength: 1200, skeinWeight: 100, price: 12 },
      outputs: { skeins: 6, yards: 1320, meters: 1207.008, grams: 600, leftover: 0, cost: 72 },
    },
    {
      title: 'Blanket from a weighed swatch',
      inputs: {
        skeinLength: 200,
        skeinWeight: 100,
        swatchWeight: 8,
        swatchArea: 16,
        projectArea: 2000,
      },
      outputs: { skeins: 11, yards: 2200, grams: 1100 },
    },
    {
      title: 'Hat in meters',
      inputs: { unit: 'm', skeinLength: 200, patternLength: 150 },
      outputs: { skeins: 1, leftover: 35, yards: 180.446 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { skeinLength: 200 }, message: 'pattern length' }],
});
