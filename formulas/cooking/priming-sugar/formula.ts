import { check, defineFormula, f, round } from 'formulast';
import { G_PER_OZ, L_PER_GAL, toF, unitsField, us } from '../_shared/cooking-expansion';

// Share of each sugar's weight that ferments.
const FERMENTABLE = { corn: 0.91, table: 1, dme: 0.82 * 0.8 };

export default defineFormula({
  title: 'Priming sugar',
  summary: 'Works out how much sugar to add at bottling to carbonate homebrewed beer.',
  about:
    'Yeast in the bottle turns added sugar into carbon dioxide. Beer fresh from the fermenter already holds some, less the warmer it has been, so enter the highest temperature the beer reached during or after fermentation, even if you chilled it later. Most ales and lagers sit around 2.2–2.7 volumes of CO₂, and British ales nearer 1.5–2. The amounts follow Kai Troester’s method: half the fermentable weight becomes CO₂ and one volume is 2 g/L. Corn sugar is 91% fermentable and dry malt extract about 66%. Weigh the sugar for accuracy.',
  tags: [
    'priming sugar',
    'bottle conditioning',
    'carbonation',
    'corn sugar',
    'bottling',
    'homebrew',
    'beer',
    'co2 volumes',
    'how much priming sugar',
  ],
  equation:
    'residual CO₂ = 3.0378 − 0.050062 T + 0.00026555 T² (T in °F)\nsugar (g) = (target − residual) × 2 g/L × liters ÷ (0.5 × fermentable share)',
  sources: [
    {
      title: 'Kai Troester, Accurately Calculating Sugar Additions for Carbonation',
      url: 'https://braukaiser.com/wiki/index.php/Accurately_Calculating_Sugar_Additions_for_Carbonation',
    },
    {
      title: 'Brewer’s Friend, Beer Priming Sugar Calculator',
      url: 'https://www.brewersfriend.com/beer-priming-calculator/',
    },
  ],
  caution:
    'Prime only fully fermented beer. Too much sugar or unfinished fermentation can burst bottles, and ordinary bottles are not made for much above 3 volumes.',
  inputs: {
    units: unitsField('L, °C, g', 'gal, °F, oz'),
    volume: f.number({
      label: 'Beer to bottle',
      unit: 'L',
      min: 0.5,
      max: 1000,
      follows: us('gal', { min: 0.1, max: 250 }),
    }),
    temperature: f.number({
      label: 'Warmest beer temperature',
      unit: '°C',
      min: 0,
      max: 32,
      default: 20,
      follows: us('°F', { min: 32, max: 90, default: 68 }),
      help: 'The highest temperature reached during or after fermentation.',
    }),
    target: f.number({
      label: 'Target carbonation',
      unit: 'volumes CO₂',
      min: 1,
      max: 4.5,
      step: 0.1,
      default: 2.4,
    }),
    sugar: f.choice({
      label: 'Sugar',
      default: 'corn',
      options: { corn: 'Corn sugar (dextrose)', table: 'Table sugar', dme: 'Dry malt extract' },
    }),
  },
  outputs: {
    needed: f.number({
      label: 'Sugar to add',
      unit: 'g',
      decimals: 0,
      follows: us('oz', { decimals: 2 }),
    }),
    residual: f.number({ label: 'CO₂ already in the beer', unit: 'volumes', decimals: 2 }),
    added: f.number({ label: 'CO₂ to add', unit: 'volumes', decimals: 2 }),
    corn: f.number({
      label: 'As corn sugar',
      unit: 'g',
      decimals: 0,
      follows: us('oz', { decimals: 2 }),
    }),
    table: f.number({
      label: 'As table sugar',
      unit: 'g',
      decimals: 0,
      follows: us('oz', { decimals: 2 }),
    }),
    dme: f.number({
      label: 'As dry malt extract',
      unit: 'g',
      decimals: 0,
      follows: us('oz', { decimals: 2 }),
    }),
  },
  compute: ({ units, volume, temperature, target, sugar }) => {
    const imperial = units === 'us';
    const t = imperial ? temperature : toF(temperature);
    const liters = imperial ? volume * L_PER_GAL : volume;
    const residual = 3.0378 - 0.050062 * t + 0.00026555 * t * t;
    const added = target - residual;
    check(
      added > 0,
      `The beer already holds about ${round(residual, 2)} volumes of CO₂. Choose a higher target.`,
      'target',
    );
    const grams = (added * 2 * liters) / 0.5;
    const of = (k: keyof typeof FERMENTABLE) => grams / FERMENTABLE[k] / (imperial ? G_PER_OZ : 1);
    return {
      needed: of(sugar),
      residual,
      added,
      corn: of('corn'),
      table: of('table'),
      dme: of('dme'),
    };
  },
  examples: [
    {
      title: 'Typical ale batch',
      inputs: { volume: 19 },
      outputs: { needed: 128.491, residual: 0.8615, table: 116.927, dme: 178.242 },
      tolerance: 0.001,
    },
    {
      title: 'Five gallons at 2 volumes',
      inputs: { units: 'us', volume: 5, target: 2, sugar: 'table' },
      outputs: { needed: 3.0404, corn: 3.3411, dme: 4.6348, residual: 0.8615 },
      tolerance: 0.001,
    },
    {
      title: 'Cool fermentation with malt extract',
      inputs: { volume: 20, temperature: 12, target: 2.2, sugar: 'dme' },
      outputs: { needed: 132.025, residual: 1.1174 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { volume: 20, temperature: 2, target: 1 }, message: 'already holds' }],
});
