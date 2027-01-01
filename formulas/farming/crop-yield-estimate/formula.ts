import { defineFormula, f } from 'formulast';
import { KG_PER_LB, M2_PER_ACRE, need, SQFT_PER_ACRE } from '../_shared/common';

export default defineFormula({
  title: 'Crop yield estimate',
  summary:
    'Estimates corn or soybean yield before harvest from counts of ears, kernels, or pods in a sample of row.',
  about:
    'Scales up what you count in a small, measured length of row. For corn, count harvestable ears in a thousandth of an acre and average the kernels on several ears. For soybeans, count pods in a ten-thousandth of an acre. Seed weight is the big unknown: recent corn trials averaged about 76,000 kernels per bushel, and 65,000 to 85,000 covers most seasons, with 90,000 or more after stress. Corn estimates are often off by 20 bushels either way. Sample several spots and repeat closer to maturity for a better figure.',
  tags: [
    'yield estimate',
    'corn',
    'soybeans',
    'bushels per acre',
    'kernel count',
    'pod count',
    'how many bushels per acre',
    'crops',
  ],
  equation:
    'corn bu/acre = ears × 1000 × kernels per ear ÷ kernels per bushel\nsoybean bu/acre = pods × 10,000 × seeds per pod ÷ (seeds per lb × 60)\nrow length (ft) = sample area ÷ row spacing',
  sources: [
    {
      title: 'Purdue University: Estimating Corn Grain Yield Prior to Harvest',
      url: 'https://agry.purdue.edu/ext/corn/news/timeless/YldEstMethod.html',
    },
    {
      title: 'Purdue University: Estimating Soybean Yields, Simplified',
      url: 'https://ag.purdue.edu/news/department/agry/soybean-news/archive/estimating-soybean-yields.html',
    },
  ],
  inputs: {
    crop: f.choice({
      label: 'Crop',
      default: 'corn',
      options: { corn: 'Corn', soybeans: 'Soybeans' },
    }),
    spacing: f.number({ label: 'Row spacing', unit: 'in', min: 5, max: 60, default: 30 }),
    ears: f.optional(
      f.number({
        label: 'Ears in 1/1000 acre',
        min: 1,
        max: 80,
        when: { crop: 'corn' },
        help: 'Harvestable ears in the sample length. That is 17.4 ft of a 30 in row.',
      }),
    ),
    rows: f.optional(
      f.number({ label: 'Kernel rows per ear', min: 4, max: 30, when: { crop: 'corn' } }),
    ),
    perRow: f.optional(
      f.number({
        label: 'Kernels per row',
        min: 1,
        max: 70,
        when: { crop: 'corn' },
        help: 'Leave out aborted kernels at the tip.',
      }),
    ),
    perBushel: f.number({
      label: 'Kernels per bushel',
      min: 50000,
      max: 130000,
      default: 80000,
      step: 1000,
      when: { crop: 'corn' },
      help: 'Lower for heavy kernels after a good fill, higher after stress.',
    }),
    pods: f.optional(
      f.number({
        label: 'Pods in 1/10,000 acre',
        min: 1,
        max: 3000,
        when: { crop: 'soybeans' },
        help: 'All pods in the sample length. That is 21 in of a 30 in row.',
      }),
    ),
    perPod: f.number({
      label: 'Seeds per pod',
      min: 1,
      max: 4,
      default: 2.5,
      step: 0.1,
      when: { crop: 'soybeans' },
    }),
    perPound: f.number({
      label: 'Seeds per pound',
      min: 1500,
      max: 6000,
      default: 3000,
      step: 100,
      when: { crop: 'soybeans' },
      help: 'About 2,500 for large seed and 3,500 for small seed.',
    }),
    acres: f.optional(
      f.number({
        label: 'Field size',
        unit: 'acres',
        min: 0.1,
        max: 1e6,
        help: 'Optional. Gives the total for the field.',
      }),
    ),
  },
  outputs: {
    yield: f.number({ label: 'Estimated yield', unit: 'bu/acre', decimals: 1 }),
    metricYield: f.number({ label: 'Estimated yield in tonnes', unit: 't/ha', decimals: 2 }),
    total: f.optional(f.number({ label: 'Total for the field', unit: 'bu', decimals: 0 })),
    sample: f.number({ label: 'Length of one row to sample', unit: 'ft', decimals: 2 }),
    earsPerAcre: f.optional(f.number({ label: 'Ears per acre', decimals: 0 })),
    kernels: f.optional(f.number({ label: 'Kernels per ear', decimals: 0 })),
    seeds: f.number({ label: 'Seeds per acre', decimals: 0 }),
  },
  compute: (i) => {
    const corn = i.crop === 'corn';
    const parts = corn ? 1000 : 10000;
    let seeds: number;
    let y: number;
    let earsPerAcre: number | null = null;
    let kernels: number | null = null;
    if (corn) {
      earsPerAcre = need(i.ears, 'the number of ears', 'ears') * parts;
      kernels =
        need(i.rows, 'kernel rows per ear', 'rows') * need(i.perRow, 'kernels per row', 'perRow');
      seeds = earsPerAcre * kernels;
      y = seeds / i.perBushel;
    } else {
      seeds = need(i.pods, 'the number of pods', 'pods') * parts * i.perPod;
      y = seeds / (i.perPound * 60);
    }
    const tonnes = (y * (corn ? 56 : 60) * KG_PER_LB) / 1000;
    return {
      yield: y,
      metricYield: tonnes / (M2_PER_ACRE / 10000),
      total: i.acres === null ? null : y * i.acres,
      sample: SQFT_PER_ACRE / parts / (i.spacing / 12),
      earsPerAcre,
      kernels,
      seeds,
    };
  },
  examples: [
    {
      title: 'Corn in 30 inch rows',
      inputs: { ears: 32, rows: 16, perRow: 34, acres: 80 },
      outputs: {
        yield: 217.6,
        total: 17408,
        sample: 17.424,
        kernels: 544,
        metricYield: 13.65824385,
      },
    },
    {
      title: 'Corn with heavy kernels',
      inputs: { ears: 30, rows: 14, perRow: 36.5, perBushel: 65000 },
      outputs: { yield: 235.84615 },
    },
    {
      title: 'Soybeans in 15 inch rows',
      inputs: { crop: 'soybeans', spacing: 15, pods: 432 },
      outputs: { yield: 60, sample: 3.4848, metricYield: 4.035064162, kernels: null },
    },
    {
      title: 'Stressed soybeans with small seed',
      inputs: { crop: 'soybeans', spacing: 18, pods: 378, perPod: 2.4, perPound: 3500 },
      outputs: { yield: 43.2, sample: 2.904 },
    },
  ],
  refusals: [{ inputs: { crop: 'soybeans' }, message: 'pods' }],
});
