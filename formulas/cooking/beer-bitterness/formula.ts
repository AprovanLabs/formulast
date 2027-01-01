import { defineFormula, f, sum } from 'formulast';
import { G_PER_OZ, L_PER_GAL, unitsField, us } from '../_shared/cooking-expansion';

const tinseth = (sg: number, t: number) =>
  (1.65 * 0.000125 ** (sg - 1) * (1 - Math.exp(-0.04 * t))) / 4.15;
const rager = (sg: number, t: number) =>
  (18.11 + 13.86 * Math.tanh((t - 31.32) / 18.27)) / 100 / (1 + Math.max(0, (sg - 1.05) / 0.2));

export default defineFormula({
  title: 'Beer bitterness',
  summary: 'Estimates the bitterness of a beer in IBU from its hop additions.',
  about:
    'One International Bitterness Unit is about 1 mg of isomerized alpha acid per liter. Only part of the alpha acid in hops makes it into the beer: more with a longer boil and less in stronger wort. Tinseth’s model is the usual choice for homebrew. Rager’s older model reads higher for long boils and credits some bitterness even at flameout. Enter the volume of finished beer and the average gravity during the boil. Both models are estimates, and neither covers whirlpool or dry hopping. US weights and volumes are converted exactly, so results run about 0.4% above Rager’s rounded constant of 7462.',
  tags: [
    'ibu',
    'bitterness',
    'hops',
    'tinseth',
    'rager',
    'homebrew',
    'beer',
    'alpha acid',
    'how bitter is my beer',
  ],
  equation:
    'IBU = utilization × alpha acid × grams × 1000 ÷ liters\nTinseth = 1.65 × 0.000125^(SG − 1) × (1 − e^(−0.04 t)) ÷ 4.15\nRager = (18.11 + 13.86 tanh((t − 31.32) ÷ 18.27)) ÷ 100 ÷ (1 + max(0, (SG − 1.050) ÷ 0.2))',
  sources: [
    {
      title: 'Glenn Tinseth, Hop Utilization (archived)',
      url: 'https://web.archive.org/web/20210201192614/https://www.realbeer.com/hops/research.html',
    },
    { title: 'Jackie Rager (1990), Calculating Hop Bitterness in Beer, Zymurgy 13(4)' },
    {
      title: 'Homebrew Academy, IBU formulas and worked Rager example',
      url: 'https://homebrewacademy.com/ibu-calculator/',
    },
  ],
  inputs: {
    units: unitsField('L, g', 'gal, oz'),
    volume: f.number({
      label: 'Batch volume',
      unit: 'L',
      min: 1,
      max: 10000,
      follows: us('gal', { min: 0.25, max: 2500 }),
    }),
    gravity: f.number({
      label: 'Boil gravity',
      min: 1,
      max: 1.2,
      step: 0.001,
      default: 1.05,
      help: 'Average specific gravity of the wort during the boil.',
    }),
    hops: f.table({
      label: 'Hop additions',
      min: 1,
      max: 20,
      columns: {
        name: f.optional(f.text({ label: 'Hop', maxLength: 60 })),
        weight: f.number({
          label: 'Weight',
          unit: 'g',
          min: 0,
          max: 100000,
          follows: us('oz', { max: 3500 }),
        }),
        alpha: f.percent({ label: 'Alpha acid', min: 0, max: 100 }),
        minutes: f.number({ label: 'Boil time', unit: 'min', min: 0, max: 240 }),
      },
    }),
    method: f.choice({
      label: 'Model',
      default: 'tinseth',
      options: { tinseth: 'Tinseth', rager: 'Rager' },
    }),
    adjust: f.percent({
      label: 'Utilization adjustment',
      min: -50,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Scales both models. Some brewers add 10% for pellet hops.',
    }),
  },
  headline: { method: { tinseth: 'tinsethIbu', rager: 'ragerIbu' } },
  outputs: {
    tinsethIbu: f.number({ label: 'Bitterness (Tinseth)', unit: 'IBU', decimals: 1 }),
    ragerIbu: f.number({ label: 'Bitterness (Rager)', unit: 'IBU', decimals: 1 }),
    totalHops: f.number({
      label: 'Total hops',
      unit: 'g',
      decimals: 0,
      follows: us('oz', { decimals: 2 }),
    }),
    additions: f.table({
      label: 'By addition',
      columns: {
        name: f.text({ label: 'Hop' }),
        minutes: f.number({ label: 'Boil', unit: 'min' }),
        utilization: f.percent({ label: 'Utilization', decimals: 1 }),
        ibu: f.number({ label: 'IBU', decimals: 1 }),
      },
    }),
  },
  compute: ({ units, volume, gravity, hops, method, adjust }) => {
    const liters = units === 'us' ? volume * L_PER_GAL : volume;
    const k = 1 + adjust / 100;
    const rows = hops.map((h, i) => {
      const grams = units === 'us' ? h.weight * G_PER_OZ : h.weight;
      const acid = ((h.alpha / 100) * grams * 1000) / liters;
      const t = tinseth(gravity, h.minutes) * k;
      const r = rager(gravity, h.minutes) * k;
      const u = method === 'rager' ? r : t;
      return {
        t: t * acid,
        r: r * acid,
        row: {
          name: h.name?.trim() || `Addition ${i + 1}`,
          minutes: h.minutes,
          utilization: u * 100,
          ibu: u * acid,
        },
      };
    });
    return {
      tinsethIbu: sum(rows.map((x) => x.t)),
      ragerIbu: sum(rows.map((x) => x.r)),
      totalHops: sum(hops.map((h) => h.weight)),
      additions: rows.map((x) => x.row),
    };
  },
  examples: [
    {
      title: 'Pale ale with three additions',
      inputs: {
        volume: 20,
        hops: [
          { name: 'Magnum', weight: 30, alpha: 10, minutes: 60 },
          { name: 'Cascade', weight: 30, alpha: 6, minutes: 15 },
          { name: 'Cascade', weight: 40, alpha: 6, minutes: 5 },
        ],
      },
      outputs: {
        tinsethIbu: 50.419,
        ragerIbu: 60.5,
        totalHops: 100,
        additions: [{ utilization: 23.066, ibu: 34.6 }, { ibu: 10.301 }, { ibu: 5.518 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Published Rager example',
      inputs: {
        units: 'us',
        volume: 5,
        method: 'rager',
        hops: [
          { weight: 1.5, alpha: 6.4, minutes: 45 },
          { weight: 1, alpha: 5, minutes: 15 },
        ],
      },
      outputs: {
        ragerIbu: 44.846,
        tinsethIbu: 39.019,
        additions: [{ utilization: 26.903 }, { utilization: 8.228 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Strong wort',
      inputs: { volume: 20, gravity: 1.08, hops: [{ weight: 60, alpha: 12, minutes: 60 }] },
      outputs: { tinsethIbu: 63.415, ragerIbu: 96.478 },
      tolerance: 0.001,
    },
    {
      title: 'Pellets with 10% more utilization',
      inputs: { volume: 20, adjust: 10, hops: [{ weight: 30, alpha: 10, minutes: 60 }] },
      outputs: { tinsethIbu: 38.06 },
      tolerance: 0.001,
    },
  ],
});
