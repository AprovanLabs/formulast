import { check, defineFormula, f } from 'formulast';
import { FT3_PER_BU, KG_PER_LB, M_PER_FT, measure, metric, result, units } from '../_shared/common';

/** Standard bushel weights in lb. */
const STANDARD = { corn: 56, soybeans: 60, wheat: 60, sorghum: 56, barley: 48, oats: 32 };
/** The same weights as bulk density in kg/m³, rounded. */
const DENSITY = { corn: 721, soybeans: 772, wheat: 772, sorghum: 721, barley: 618, oats: 412 };

const byGrain = (t: Record<string, number>) => ({
  grain: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { default: v }])),
});

export default defineFormula({
  title: 'Grain bin capacity',
  summary:
    'Estimates the bushels or tonnes of grain in a round bin with a level, peaked, or drawn-down top.',
  about:
    'Treats the grain as a cylinder up to the level at the wall, then adds a cone for a peak or removes one for the funnel left after unloading. A cone holds a third of a cylinder of the same height. In US units the result is in trade bushels, so grain heavier than the standard bushel weight counts for more. Metric results are tonnes from bulk density. Grain settles and packs in tall bins, which can add a few percent; enter a packing allowance if you have one from a pack chart.',
  caution: 'Measure from outside the bin. Flowing or crusted grain can bury a person in seconds.',
  tags: [
    'grain bin',
    'grain storage',
    'bushels',
    'how many bushels in my bin',
    'silo capacity',
    'corn',
    'grain',
  ],
  equation:
    'level depth = depth at wall ± cone height ÷ 3\nvolume = π × (diameter ÷ 2)² × level depth\n1 bushel = 1.2445 ft³',
  sources: [
    {
      title: 'Iowa Department of Agriculture: How to Measure Your Grain',
      url: 'https://iowaagriculture.gov/grain-warehouse-bureau/how-measure-your-grain',
    },
    {
      title: 'University of Nebraska CropWatch: How to Estimate Bushels of Grain in a Bin',
      url: 'https://cropwatch.unl.edu/how-estimate-bushels-grain-bin/',
    },
  ],
  inputs: {
    units: units(),
    grain: f.choice({
      label: 'Grain',
      default: 'corn',
      options: {
        corn: 'Corn',
        soybeans: 'Soybeans',
        wheat: 'Wheat',
        sorghum: 'Grain sorghum',
        barley: 'Barley',
        oats: 'Oats',
      },
    }),
    diameter: measure('ft', 'm', { label: 'Bin diameter', min: 3, max: 200 }, { min: 1, max: 60 }),
    depth: measure(
      'ft',
      'm',
      { label: 'Grain depth at the wall', min: 0, max: 200, help: 'Measured from the bin floor.' },
      { max: 60 },
    ),
    top: f.choice({
      label: 'Shape of the top',
      default: 'level',
      options: { level: 'Level', peak: 'Peaked', drawn: 'Drawn down in the center' },
    }),
    cone: measure(
      'ft',
      'm',
      {
        label: 'Cone height',
        min: 0,
        max: 100,
        default: 5,
        when: { top: ['peak', 'drawn'] },
        help: 'From the level at the wall to the top of the peak or the bottom of the funnel. A full peak is about 0.2 times the diameter for corn and 0.25 for soybeans.',
      },
      { max: 30, default: 1.5 },
    ),
    testWeight: f.number({
      label: 'Test weight',
      unit: 'lb/bu',
      min: 20,
      max: 80,
      default: 56,
      when: { units: 'us' },
      follows: byGrain(STANDARD),
    }),
    density: f.number({
      label: 'Bulk density',
      unit: 'kg/m³',
      min: 250,
      max: 1050,
      default: 721,
      when: { units: 'metric' },
      follows: byGrain(DENSITY),
    }),
    pack: f.percent({
      label: 'Packing allowance',
      min: 0,
      max: 20,
      default: 0,
      advanced: true,
      help: 'Extra grain held because of compaction.',
    }),
  },
  outputs: {
    amount: f.number({
      label: 'Grain in the bin',
      unit: 'bu',
      decimals: 0,
      follows: metric('t', { decimals: 1 }),
    }),
    perDepth: f.number({
      label: 'Per foot of depth',
      unit: 'bu',
      decimals: 0,
      follows: metric('t', { label: 'Per meter of depth', decimals: 2 }),
    }),
    volume: result('Volume of grain', 'ft³', 'm³', 0),
    tonnes: f.number({ label: 'Mass in tonnes', unit: 't', decimals: 1 }),
    bushels: f.number({
      label: 'Volume in bushels',
      unit: 'bu',
      decimals: 0,
      help: 'Bushels as a measure of volume, before any weight adjustment.',
    }),
  },
  compute: (i) => {
    const shift = i.top === 'peak' ? i.cone : i.top === 'drawn' ? -i.cone : 0;
    check(-shift <= i.depth, 'The funnel can’t be deeper than the grain at the wall.', 'cone');
    const area = (Math.PI * i.diameter ** 2) / 4;
    const volume = area * (i.depth + shift / 3);
    const pack = 1 + i.pack / 100;
    const us = i.units === 'us';
    const buPer = us ? 1 / FT3_PER_BU : 1 / M_PER_FT ** 3 / FT3_PER_BU;
    const perVol = us
      ? (buPer * i.testWeight * pack) / STANDARD[i.grain]
      : (i.density * pack) / 1000;
    const amount = volume * perVol;
    return {
      amount,
      perDepth: area * perVol,
      volume,
      tonnes: us ? (amount * STANDARD[i.grain] * KG_PER_LB) / 1000 : amount,
      bushels: volume * buPer,
    };
  },
  examples: [
    {
      title: '30 ft corn bin filled level',
      inputs: { diameter: 30, depth: 17 },
      outputs: {
        amount: 9656.100112,
        volume: 12016.5919,
        perDepth: 568.0058889,
        tonnes: 245.2762668,
        bushels: 9656.100112,
      },
    },
    {
      title: 'Same bin with a 6 ft peak',
      inputs: { diameter: 30, depth: 17, top: 'peak', cone: 6 },
      outputs: {
        amount: 10792.11189,
        volume: 13430.30859,
        perDepth: 568.0058889,
        tonnes: 274.1322981,
        bushels: 10792.11189,
      },
    },
    {
      title: 'Heavy soybeans drawn down',
      inputs: {
        grain: 'soybeans',
        diameter: 36,
        depth: 20,
        top: 'drawn',
        cone: 8,
        testWeight: 61,
        pack: 4,
      },
      outputs: {
        amount: 14990.26614,
        volume: 17643.18434,
        perDepth: 864.8230463,
        tonnes: 407.9682206,
        bushels: 14177.42699,
      },
    },
    {
      title: 'Wheat in a metric bin',
      inputs: { units: 'metric', grain: 'wheat', diameter: 10, depth: 8, top: 'peak', cone: 2 },
      outputs: {
        amount: 525.4837312,
        volume: 680.6784083,
        perDepth: 60.63273821,
        tonnes: 525.4837312,
        bushels: 19316.01501,
      },
    },
  ],
  refusals: [{ inputs: { diameter: 30, depth: 3, top: 'drawn', cone: 5 }, message: 'deeper' }],
});
