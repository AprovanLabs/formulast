import { check, defineFormula, f } from 'formulast';
import { KG_PER_LB, L_PER_GAL, toC, unitsField, us } from '../_shared/cooking-expansion';

const L_PER_KG = L_PER_GAL / KG_PER_LB; // one gal/lb in L/kg

export default defineFormula({
  title: 'Mash water',
  summary: 'Works out strike water temperature and the water needed for mashing and sparging.',
  about:
    'Strike water starts hotter than the mash because cool grain absorbs heat. John Palmer’s equation sets how much hotter, using 0.4 for liters per kilogram or 0.2 for quarts per pound. A mash usually takes 2–4 L/kg (1–2 qt/lb). Grain holds back roughly 0.8–1 L/kg (0.1–0.125 gal/lb), and sparge water makes up the rest of the pre-boil volume. For a full-volume mash, as in brew in a bag, all the water goes in at once. Each kilogram of grain also takes up about 0.65 L in the tun. The equation ignores heat lost to a cold tun, so preheat it or start a little warmer.',
  tags: [
    'strike water',
    'mash',
    'sparge',
    'strike temperature',
    'all grain',
    'biab',
    'homebrew',
    'beer',
    'how much water for mashing',
  ],
  equation:
    'strike temp = target + (k ÷ ratio) × (target − grain), k = 0.4 (L/kg) or 0.2 (qt/lb)\npre-boil = batch + boil-off × hours\ntotal water = pre-boil + absorbed + tun loss\nsparge = total water − strike water',
  sources: [
    {
      title: 'John Palmer, How to Brew, ch. 16; Brewer’s Friend strike water calculator',
      url: 'https://www.brewersfriend.com/mash/',
    },
    {
      title: 'American Homebrewers Association, All-Grain: Batch Sparging',
      url: 'https://www.homebrewersassociation.org/wp-content/uploads/How-To-Batch-Sparge.pdf',
    },
    {
      title: 'American Homebrewers Association, Brew in a Bag',
      url: 'https://www.homebrewersassociation.org/wp-content/uploads/How-To-Brew-in-a-Bag.pdf',
    },
    { title: 'John Palmer, Home Brew Digest #1792 (1995): 1 lb of malt displaces 10 fl oz' },
  ],
  inputs: {
    units: unitsField('kg, L, °C', 'lb, gal, °F'),
    method: f.choice({
      label: 'Method',
      default: 'sparge',
      options: { sparge: 'Mash and sparge', full: 'Full volume, no sparge' },
    }),
    grain: f.number({
      label: 'Grain weight',
      unit: 'kg',
      min: 0.2,
      max: 2000,
      follows: us('lb', { min: 0.5, max: 4000 }),
    }),
    batch: f.number({
      label: 'Volume after the boil',
      unit: 'L',
      min: 1,
      max: 10000,
      follows: us('gal', { min: 0.25, max: 2500 }),
    }),
    ratio: f.number({
      label: 'Water to grain ratio',
      unit: 'L/kg',
      min: 1.5,
      max: 10,
      step: 0.1,
      default: 3,
      when: { method: 'sparge' },
      follows: us('qt/lb', { min: 0.75, max: 5, step: 0.25, default: 1.5 }),
    }),
    target: f.number({
      label: 'Target mash temperature',
      unit: '°C',
      min: 35,
      max: 80,
      default: 67,
      follows: us('°F', { min: 95, max: 176, default: 152 }),
    }),
    grainTemp: f.number({
      label: 'Grain temperature',
      unit: '°C',
      min: -10,
      max: 40,
      default: 20,
      follows: us('°F', { min: 14, max: 104, default: 68 }),
    }),
    boilOff: f.number({
      label: 'Boil-off rate',
      unit: 'L/h',
      min: 0,
      max: 2000,
      default: 4,
      follows: us('gal/h', { max: 500, default: 1 }),
    }),
    boilTime: f.number({ label: 'Boil time', unit: 'min', min: 0, max: 300, default: 60 }),
    absorption: f.number({
      label: 'Grain absorption',
      unit: 'L/kg',
      min: 0,
      max: 2,
      step: 0.05,
      default: 1,
      advanced: true,
      follows: us('gal/lb', { max: 0.25, step: 0.01, default: 0.12 }),
    }),
    loss: f.number({
      label: 'Water left in the mash tun',
      unit: 'L',
      min: 0,
      max: 1000,
      default: 0,
      advanced: true,
      follows: us('gal', { max: 250 }),
    }),
  },
  outputs: {
    strikeTemp: f.number({
      label: 'Strike water temperature',
      unit: '°C',
      decimals: 1,
      follows: us('°F'),
    }),
    strike: f.number({
      label: 'Strike water',
      unit: 'L',
      decimals: 1,
      follows: us('gal', { decimals: 2 }),
    }),
    sparge: f.optional(
      f.number({
        label: 'Sparge water',
        unit: 'L',
        decimals: 1,
        follows: us('gal', { decimals: 2 }),
      }),
    ),
    totalWater: f.number({
      label: 'Total water',
      unit: 'L',
      decimals: 1,
      follows: us('gal', { decimals: 2 }),
    }),
    preBoil: f.number({
      label: 'Pre-boil volume',
      unit: 'L',
      decimals: 1,
      follows: us('gal', { decimals: 2 }),
    }),
    absorbed: f.number({
      label: 'Absorbed by grain',
      unit: 'L',
      decimals: 1,
      follows: us('gal', { decimals: 2 }),
    }),
    firstRunnings: f.optional(
      f.number({
        label: 'Collected before sparging',
        unit: 'L',
        decimals: 1,
        follows: us('gal', { decimals: 2 }),
      }),
    ),
    mashVolume: f.number({
      label: 'Space the mash takes up',
      unit: 'L',
      decimals: 1,
      follows: us('gal', { decimals: 2 }),
    }),
    usedRatio: f.number({
      label: 'Water to grain ratio',
      unit: 'L/kg',
      decimals: 2,
      follows: us('qt/lb'),
    }),
  },
  compute: (i) => {
    const imperial = i.units === 'us';
    check(i.grainTemp < i.target, 'The grain must be cooler than the target mash.', 'grainTemp');
    const preBoil = i.batch + (i.boilOff * i.boilTime) / 60;
    const absorbed = i.grain * i.absorption;
    const totalWater = preBoil + absorbed + i.loss;
    const perUnit = imperial ? 4 : 1; // ratio volume units per volume unit
    const full = i.method === 'full';
    const strike = full ? totalWater : (i.grain * i.ratio) / perUnit;
    const usedRatio = (strike * perUnit) / i.grain;
    const strikeTemp = i.target + ((imperial ? 0.2 : 0.4) / usedRatio) * (i.target - i.grainTemp);
    check(
      (imperial ? toC(strikeTemp) : strikeTemp) <= 100,
      'This would need water above boiling. Use a thinner mash or warmer grain.',
      'target',
    );
    const first = strike - absorbed - i.loss;
    if (!full) {
      check(first > 0, 'The grain and tun hold all the strike water. Use a higher ratio.', 'ratio');
      check(
        first <= preBoil,
        'The strike water alone overfills the kettle. Use a lower ratio or the full-volume method.',
        'ratio',
      );
    }
    return {
      strikeTemp,
      strike,
      sparge: full ? null : totalWater - strike,
      totalWater,
      preBoil,
      absorbed,
      firstRunnings: full ? null : first,
      mashVolume: strike + i.grain * (10 / 128) * (imperial ? 1 : L_PER_KG),
      usedRatio,
    };
  },
  examples: [
    {
      title: 'Metric batch sparge',
      inputs: { grain: 5, batch: 23, target: 66 },
      outputs: {
        strikeTemp: 72.133,
        strike: 15,
        sparge: 17,
        totalWater: 32,
        preBoil: 27,
        firstRunnings: 10,
        mashVolume: 18.26,
      },
      tolerance: 0.001,
    },
    {
      title: 'Published strike temperature example',
      inputs: {
        units: 'us',
        grain: 10,
        batch: 5.5,
        ratio: 1.25,
        target: 155,
        grainTemp: 65,
        absorption: 0.1,
      },
      outputs: { strikeTemp: 169.4, strike: 3.125, sparge: 4.375, mashVolume: 3.90625 },
    },
    {
      title: 'Published batch sparge example',
      inputs: { units: 'us', grain: 12, batch: 6, boilOff: 1.5, absorption: 0.1, grainTemp: 70 },
      outputs: { strike: 4.5, absorbed: 1.2, firstRunnings: 3.3, preBoil: 7.5, sparge: 4.2 },
    },
    {
      title: 'Brew in a bag',
      inputs: { method: 'full', grain: 5, batch: 20, grainTemp: 18, absorption: 0.8 },
      outputs: { strike: 28, usedRatio: 5.6, strikeTemp: 70.5, sparge: null, mashVolume: 31.26 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { grain: 10, batch: 10 }, message: 'overfills' }],
});
