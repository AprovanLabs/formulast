import { defineFormula, f } from 'formulast';
import { G_PER_OZ, ML_PER_FLOZ, need, unitSystem } from '../_shared/common';

const u = unitSystem('imperial', { imperial: 'oz', metric: 'g' });
const W = { imperial: 'oz', metric: 'g' };
const weight = { imperial: ['oz', 0.1, 2000], metric: ['g', 5, 50000] } as const;
const w = (label: string, basis: string, help: string) =>
  u.maybe(
    label,
    { imperial: [...weight.imperial], metric: [...weight.metric] },
    {
      when: { basis },
      help,
    },
  );

export default defineFormula({
  title: 'Candle wax and fragrance',
  summary: 'Works out the wax and fragrance oil for one candle and for a batch, with unit cost.',
  about:
    'Start from the water a vessel holds up to the fill line, its volume, a target fill weight, or a known weight of wax. Wax is lighter than water, so the fill weight is the water weight times a specific gravity, 0.86 on average. Fragrance load is a percentage of the wax weight, and the fragrance takes up part of the fill. A volume is read as the same volume of water at 1 g/ml. Batch amounts and costs include any waste allowance. Actual wax density varies, so check the first pour.',
  tags: [
    'candle making',
    'fragrance load',
    'fragrance oil',
    'soy wax',
    'candle cost',
    'wax weight',
    'how much wax for a candle',
    'how much fragrance oil',
  ],
  equation:
    'fill weight = water weight × specific gravity\nwax = fill weight ÷ (1 + fragrance load)\nfragrance oil = wax × fragrance load',
  sources: [
    {
      title: 'Armatage Candle Company, Candle Math Equations',
      url: 'https://armatagecandlecompany.com/blog/candle-math-equations/',
    },
    {
      title: 'CandleScience, How do I calculate the amount of fragrance oil I need?',
      url: 'https://support.candlescience.com/en_us/how-do-i-calculate-the-amount-of-fragrance-oil-i-need-SyntMBWRbx',
    },
  ],
  caution:
    'Stay within the maximum fragrance load from your wax and fragrance suppliers. Too much oil can seep out and burn unsafely. Burn-test every new combination of wax, wick, vessel, and fragrance.',
  inputs: {
    units: u.input,
    basis: f.choice({
      label: 'Start from',
      default: 'water',
      options: {
        water: 'Weight of water the vessel holds',
        volume: 'Volume of the vessel',
        fill: 'Fill weight (wax and fragrance)',
        wax: 'Weight of wax alone',
      },
    }),
    water: w(
      'Water the vessel holds',
      'water',
      'Weight of water up to the fill line, without the vessel.',
    ),
    volume: u.maybe(
      'Vessel volume',
      { imperial: ['US fl oz', 0.1, 2000], metric: ['ml', 5, 50000] },
      { when: { basis: 'volume' }, help: 'Volume up to the fill line.' },
    ),
    fill: w('Fill weight per candle', 'fill', 'Wax and fragrance oil together.'),
    wax: w('Wax weight per candle', 'wax', 'Wax before any fragrance is added.'),
    load: f.percent({
      label: 'Fragrance load',
      min: 0,
      max: 30,
      default: 6,
      help: 'Fragrance oil as a percentage of the wax weight. Use 0 for unscented.',
    }),
    count: f.integer({ label: 'Candles in the batch', min: 1, max: 100000, default: 1 }),
    waxPrice: f.optional(
      f.money({
        label: 'Wax price per lb',
        min: 0,
        max: 10000,
        follows: { units: { metric: { label: 'Wax price per kg' } } },
        help: 'Optional. Adds a cost estimate.',
      }),
    ),
    fragrancePrice: f.optional(
      f.money({
        label: 'Fragrance oil price per lb',
        min: 0,
        max: 100000,
        follows: { units: { metric: { label: 'Fragrance oil price per kg' } } },
        help: 'Give both prices to see the cost per candle.',
      }),
    ),
    otherCost: f.money({
      label: 'Other cost per candle',
      min: 0,
      max: 10000,
      default: 0,
      help: 'Vessel, wick, lid, label, and packaging. Counted once the wax and fragrance prices are in.',
    }),
    gravity: f.number({
      label: 'Specific gravity of the fill',
      min: 0.7,
      max: 1.2,
      default: 0.86,
      advanced: true,
      when: { basis: ['water', 'volume'] },
      help: 'Weight of the wax and fragrance blend compared with the same volume of water.',
    }),
    waste: f.percent({
      label: 'Waste allowance',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
      help: 'Extra wax and fragrance for what stays in the pouring pot.',
    }),
  },
  outputs: {
    batchWax: u.out('Wax for the batch', W),
    batchFragrance: u.out('Fragrance oil for the batch', W),
    batchTotal: u.out('Total for the batch', W),
    waxEach: u.out('Wax per candle', W),
    fragranceEach: u.out('Fragrance oil per candle', W),
    fillEach: u.out('Fill weight per candle', W),
    batchLarge: u.maybeOut('Wax for the batch, larger unit', { imperial: 'lb', metric: 'kg' }),
    costEach: f.optional(f.money({ label: 'Cost per candle' })),
    batchCost: f.optional(f.money({ label: 'Cost for the batch' })),
    waxCost: f.optional(f.money({ label: 'Wax cost for the batch' })),
    fragranceCost: f.optional(f.money({ label: 'Fragrance cost for the batch' })),
    costNote: f.optional(f.text({ label: 'Cost note' })),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    const load = i.load / 100;
    let fill: number;
    if (i.basis === 'water')
      fill = need(i.water, 'water', 'weight of water the vessel holds') * i.gravity;
    else if (i.basis === 'volume') {
      const v = need(i.volume, 'volume', 'volume of the vessel');
      fill = (us ? (v * ML_PER_FLOZ) / G_PER_OZ : v) * i.gravity;
    } else if (i.basis === 'fill') fill = need(i.fill, 'fill', 'fill weight per candle');
    else fill = need(i.wax, 'wax', 'wax weight per candle') * (1 + load);
    const wax = fill / (1 + load);
    const fragrance = wax * load;
    const k = i.count * (1 + i.waste / 100);
    const per = us ? 16 : 1000;

    const waxCost = i.waxPrice === null ? null : ((wax * k) / per) * i.waxPrice;
    const fragranceCost =
      i.fragrancePrice !== null
        ? ((fragrance * k) / per) * i.fragrancePrice
        : load === 0 && waxCost !== null
          ? 0
          : null;
    const batchCost =
      waxCost !== null && fragranceCost !== null
        ? waxCost + fragranceCost + i.otherCost * i.count
        : null;
    const costNote =
      batchCost === null && (waxCost !== null || fragranceCost !== null || i.otherCost > 0)
        ? `Enter the ${waxCost === null ? 'wax' : 'fragrance oil'} price to see the full cost.`
        : null;
    return {
      batchWax: wax * k,
      batchFragrance: fragrance * k,
      batchTotal: fill * k,
      waxEach: wax,
      fragranceEach: fragrance,
      fillEach: fill,
      batchLarge: wax * k >= per ? (wax * k) / per : null,
      costEach: batchCost === null ? null : batchCost / i.count,
      batchCost,
      waxCost,
      fragranceCost,
      costNote,
    };
  },
  examples: [
    {
      title: 'Six jar candles with cost',
      inputs: { water: 10, load: 8, count: 6, waxPrice: 5, fragrancePrice: 30, otherCost: 2.5 },
      outputs: {
        waxEach: 7.962963,
        fragranceEach: 0.637037,
        batchWax: 47.777778,
        batchFragrance: 3.822222,
        batchCost: 37.097222,
        costEach: 6.18287,
      },
      tolerance: 0.00001,
    },
    {
      title: 'Four jars holding 250 g of water',
      inputs: { units: 'metric', water: 250, count: 4 },
      outputs: { waxEach: 202.830189, fragranceEach: 12.169811, batchTotal: 860 },
      tolerance: 0.00001,
    },
    {
      title: '8 fl oz tin at 10%',
      inputs: { basis: 'volume', volume: 8, load: 10 },
      outputs: { fillEach: 7.177048, waxEach: 6.524589, fragranceEach: 0.652459 },
      tolerance: 0.00001,
    },
    {
      title: '200 ml vessel with denser wax',
      inputs: { units: 'metric', basis: 'volume', volume: 200, gravity: 0.9 },
      outputs: { fillEach: 180, waxEach: 169.811321, fragranceEach: 10.188679 },
      tolerance: 0.00001,
    },
    {
      title: '186 g fill at 7.5% (Armatage example)',
      inputs: { units: 'metric', basis: 'fill', fill: 186, load: 7.5 },
      outputs: { waxEach: 173, fragranceEach: 13 },
      tolerance: 0.05,
    },
    {
      title: '10.6 oz fill',
      inputs: { basis: 'fill', fill: 10.6 },
      outputs: { waxEach: 10, fragranceEach: 0.6 },
    },
    {
      title: '2 lb of wax (CandleScience example)',
      inputs: { basis: 'wax', wax: 32 },
      outputs: { fragranceEach: 1.92, fillEach: 33.92, batchLarge: 2 },
    },
    {
      title: '500 g pillars with 5% waste',
      inputs: { units: 'metric', basis: 'wax', wax: 500, load: 8, count: 3, waste: 5 },
      outputs: { batchWax: 1575, batchFragrance: 126, batchTotal: 1701, waxEach: 500 },
    },
  ],
  refusals: [
    { inputs: {}, message: 'weight of water' },
    { inputs: { basis: 'wax', water: 10 }, message: 'wax weight' },
  ],
});
