import { check, defineFormula, f } from 'formulast';
import { bestLayout, layoutFields, layoutRows } from '../_shared/layout';
import { byUnits, conv, down, unitsInput, up } from '../_shared/units';

const u = byUnits('us');
// length, width, deck height in cm; tare in kg
const PALLETS: Record<string, [number, number, number, number]> = {
  gma: [121.92, 101.6, 15.24, 18.1436948],
  euro: [120, 80, 14.4, 25],
  iso: [120, 100, 15, 25],
  asia: [110, 110, 15, 25],
  square: [106.68, 106.68, 15.24, 18.1436948],
};
const custom = { pallet: 'custom' };

export default defineFormula({
  title: 'Pallet configuration (Ti-Hi)',
  summary:
    'Finds how many cartons fit on a pallet, layer by layer, within height and weight limits.',
  about:
    'Warehouses describe a pallet load as Ti-Hi: cartons per layer (Ti) times the number of layers (Hi). Cartons stay upright. Each layer is either a plain grid or two blocks turned at right angles, whichever fits more, and every layer repeats that pattern. Interlocked or pinwheel patterns can sometimes fit another carton. The deck height and empty weight of the standard pallets are typical figures; choose a custom pallet to enter your own. When weight is the limit, the top layer may be left incomplete.',
  tags: [
    'ti hi',
    'pallet configuration',
    'cases per pallet',
    'boxes per pallet',
    'pallet pattern',
    'how many boxes fit on a pallet',
    'palletizing',
    'tie high',
  ],
  equation:
    'layers = floor((maximum height − pallet height) ÷ carton height)\ncartons = min(Ti × layers, floor((weight limit − pallet weight) ÷ carton weight))',
  inputs: {
    units: unitsInput('us'),
    length: u.size('Carton length', 'cm', 'in', 1, 500),
    width: u.size('Carton width', 'cm', 'in', 1, 500),
    height: u.size('Carton height', 'cm', 'in', 1, 500),
    weight: u.size('Carton weight', 'kg', 'lb', 0.01, 5000),
    pallet: f.choice({
      label: 'Pallet',
      default: 'gma',
      options: {
        gma: '48 × 40 in (GMA)',
        euro: '120 × 80 cm (Euro)',
        iso: '120 × 100 cm',
        asia: '110 × 110 cm',
        square: '42 × 42 in',
        custom: 'Custom',
      },
    }),
    palletLength: u.preset('Pallet length', ['cm', 120], ['in', 48], {
      min: 10,
      max: 1000,
      when: custom,
    }),
    palletWidth: u.preset('Pallet width', ['cm', 100], ['in', 40], {
      min: 10,
      max: 1000,
      when: custom,
    }),
    deck: u.preset('Pallet height', ['cm', 15], ['in', 6], { max: 100, when: custom }),
    tare: u.preset('Empty pallet weight', ['kg', 25], ['lb', 40], { max: 2000, when: custom }),
    maxHeight: u.preset('Maximum loaded height', ['cm', 180], ['in', 60], {
      min: 5,
      max: 1000,
      help: 'Measured from the floor, pallet included.',
    }),
    maxWeight: u.preset('Maximum loaded weight', ['kg', 1000], ['lb', 2000], {
      min: 1,
      max: 20000,
      help: 'Pallet included.',
    }),
    quantity: f.optional(
      f.integer({
        label: 'Cartons to ship',
        min: 1,
        max: 10000000,
        help: 'Optional. Adds the number of pallets needed.',
      }),
    ),
    overhang: u.preset('Overhang allowed per side', ['cm', 0], ['in', 0], {
      max: 50,
      advanced: true,
    }),
    maxLayers: f.optional(
      f.integer({
        label: 'Most layers allowed',
        min: 1,
        max: 1000,
        advanced: true,
        help: 'Set this when the cartons can only bear so much weight.',
      }),
    ),
    turn: f.boolean({ label: 'Allow turning cartons on the layer', default: true, advanced: true }),
  },
  outputs: {
    perPallet: f.integer({ label: 'Cartons per pallet' }),
    tiHi: f.text({ label: 'Ti × Hi' }),
    ti: f.integer({ label: 'Cartons per layer (Ti)' }),
    hi: f.integer({ label: 'Layers (Hi)' }),
    limit: f.text({ label: 'Limited by' }),
    loadHeight: u.out('Loaded height', 'cm', 'in', 1),
    gross: u.out('Loaded weight', 'kg', 'lb', 1),
    coverage: f.percent({ label: 'Floor area covered', decimals: 1 }),
    pallets: f.optional(f.integer({ label: 'Pallets needed' })),
    lastLoad: f.optional(f.integer({ label: 'Cartons on the last pallet' })),
    ...layoutFields('us'),
  },
  compute: (i) => {
    const c = conv(i.units);
    const [L, W, deck, tare] = PALLETS[i.pallet] ?? [
      c.cm(i.palletLength),
      c.cm(i.palletWidth),
      c.cm(i.deck),
      c.kg(i.tare),
    ];
    const [l, w, h, m] = [c.cm(i.length), c.cm(i.width), c.cm(i.height), c.kg(i.weight)];
    const over = 2 * c.cm(i.overhang);
    const layout = bestLayout(L + over, W + over, l, w, i.turn);
    const ti = layout.count;
    check(ti > 0, 'This carton is larger than the pallet. Check the sizes.', 'length');
    const byHeight = down((c.cm(i.maxHeight) - deck) / h);
    check(byHeight > 0, 'One layer is taller than the maximum loaded height.', 'maxHeight');
    const byWeight = down((c.kg(i.maxWeight) - tare) / m);
    check(byWeight > 0, 'One carton is heavier than the weight limit allows.', 'maxWeight');
    const layers = Math.min(byHeight, i.maxLayers ?? Infinity);
    const perPallet = Math.min(ti * layers, byWeight);
    const hi = Math.ceil(perPallet / ti);
    const pallets = i.quantity === null ? null : up(i.quantity / perPallet);
    return {
      perPallet,
      tiHi: `${ti} × ${hi}`,
      ti,
      hi,
      limit: byWeight < ti * layers ? 'Weight' : layers < byHeight ? 'Layer limit' : 'Height',
      loadHeight: c.len(deck + hi * h),
      gross: c.mass(tare + perPallet * m),
      coverage: (100 * ti * l * w) / (L * W),
      pallets,
      lastLoad: i.quantity === null ? null : i.quantity - (pallets! - 1) * perPallet,
      floorLength: c.len(L + over),
      floorWidth: c.len(W + over),
      layout: layoutRows(layout, c.len),
    };
  },
  examples: [
    {
      title: 'Cartons on a 48 × 40 pallet',
      inputs: { length: 16, width: 12, height: 10, weight: 20, quantity: 520 },
      outputs: {
        perPallet: 50,
        ti: 10,
        hi: 5,
        loadHeight: 56,
        gross: 1040,
        coverage: 100,
        pallets: 11,
        lastLoad: 20,
        limit: 'Height',
      },
    },
    {
      title: 'Mixed pattern on a GMA pallet',
      inputs: { length: 14, width: 10, height: 8, weight: 12, maxLayers: 4 },
      outputs: { ti: 12, hi: 4, perPallet: 48, limit: 'Layer limit' },
    },
    {
      title: 'Weight-limited Euro pallet',
      inputs: {
        units: 'metric',
        length: 35,
        width: 25,
        height: 30,
        weight: 18,
        pallet: 'euro',
        maxWeight: 700,
      },
      outputs: { perPallet: 37, ti: 10, hi: 4, gross: 691, loadHeight: 134.4, limit: 'Weight' },
    },
    {
      title: 'Custom pallet, no turning',
      inputs: {
        units: 'metric',
        length: 30,
        width: 22,
        height: 25,
        weight: 10,
        pallet: 'custom',
        palletLength: 100,
        palletWidth: 120,
        turn: false,
      },
      outputs: { ti: 15, hi: 6, perPallet: 90 },
    },
  ],
  refusals: [
    {
      inputs: { length: 60, width: 50, height: 10, weight: 20 },
      message: 'larger than the pallet',
    },
  ],
});
