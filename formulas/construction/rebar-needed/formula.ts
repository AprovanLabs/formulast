import { check, defineFormula, f } from 'formulast';
import { cost, costOf, FT, LB, labels, M, price, unitsInput, up, waste } from '../_shared/measures';

// Diameter in mm and mass in kg/m.
const us = (n: number, lbft: number) =>
  [`#${n} (${n}/8 in)`, (n / 8) * 25.4, (lbft * LB) / FT] as const;
const met = (d: number, kg: number) => [`${d} mm`, d, kg] as const;
const BARS = {
  auto: ['Typical for the units (12 mm or #4)', 0, 0],
  n3: us(3, 0.376),
  n4: us(4, 0.668),
  n5: us(5, 1.043),
  n6: us(6, 1.502),
  n7: us(7, 2.044),
  n8: us(8, 2.67),
  m8: met(8, 0.395),
  m10: met(10, 0.617),
  m12: met(12, 0.888),
  m16: met(16, 1.579),
  m20: met(20, 2.466),
  m25: met(25, 3.854),
} as const;

export default defineFormula({
  title: 'Rebar needed',
  summary: 'Counts the bars, stock lengths, and weight of a reinforcing grid for a concrete slab.',
  about:
    'Lays out a grid of bars in both directions, held back from the slab edges. Spacing is treated as a maximum, so the count rounds up and includes a bar at each end. Runs longer than one stock bar are lapped, by default over 40 bar diameters; your plans may call for more. The number of stock bars comes from the total length, which assumes offcuts are reused. Weights are nominal values from ASTM A615 and BS 4449.',
  tags: [
    'rebar',
    'reinforcing bar',
    'reinforcement',
    'concrete slab',
    'steel mesh',
    'lap splice',
    'concrete',
    'foundation',
    'how much rebar do i need',
  ],
  equation:
    'bars each way = ceil(span ÷ spacing) + 1\nlaps per run = ceil((run − stock) ÷ (stock − lap))\nweight = total length × mass per length',
  sources: [
    { title: 'ASTM A615/A615M, nominal weights of deformed bars' },
    { title: 'BS 4449, nominal mass per meter of reinforcing steel' },
  ],
  caution:
    'This estimates quantities only. Bar size, spacing, cover, and lap length for structural work must come from an engineer or approved plans.',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    length: M.m.need('Slab length', 0.5, 500),
    width: M.m.need('Slab width', 0.5, 500),
    bar: f.choice({ label: 'Bar size', default: 'auto', options: labels(BARS) }),
    spacing: M.mm.def('Grid spacing', 300, 12, 75, 1500, { us: [3, 60] }),
    stock: M.m.def('Stock bar length', 6, 20, 1, 20),
    edge: M.mm.def('Clearance from slab edge', 75, 3, 0, 500, { advanced: true }),
    lap: f.number({
      label: 'Lap length in bar diameters',
      min: 10,
      max: 120,
      default: 40,
      advanced: true,
    }),
    layers: f.integer({ label: 'Grid layers', min: 1, max: 4, default: 1, advanced: true }),
    waste: waste(5),
    priceEach: price('Price per stock bar'),
  },
  outputs: {
    stockBars: f.integer({ label: 'Stock bars to buy' }),
    total: M.m.out('Total bar length', 1),
    weight: M.kg.out('Total weight', 0),
    along: f.integer({ label: 'Bars running lengthwise' }),
    across: f.integer({ label: 'Bars running crosswise' }),
    laps: f.integer({ label: 'Lap splices' }),
    lapLength: M.mm.out('Lap length', 0, { decimals: 1 }),
    crossings: f.integer({ label: 'Grid crossings to tie' }),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const [, d, mass] = BARS[i.bar === 'auto' ? (u === 'imperial' ? 'n4' : 'm12') : i.bar];
    const edge = M.mm.si(i.edge, u) / 1000;
    const l = M.m.si(i.length, u) - 2 * edge;
    const w = M.m.si(i.width, u) - 2 * edge;
    check(l > 0 && w > 0, 'The edge clearance leaves no room for bars.', 'edge');
    const s = M.mm.si(i.spacing, u) / 1000;
    const stock = M.m.si(i.stock, u);
    const lap = (i.lap * d) / 1000;
    check(lap < stock / 2, 'The lap is too long for this stock length.', 'lap');
    const lapsIn = (run: number) => up((run - stock) / (stock - lap));
    const along = (up(w / s) + 1) * i.layers;
    const across = (up(l / s) + 1) * i.layers;
    const laps = along * lapsIn(l) + across * lapsIn(w);
    const total = (along * l + across * w + laps * lap) * (1 + i.waste / 100);
    const stockBars = up(total / stock);
    return {
      stockBars,
      total: M.m.show(total, u),
      weight: M.kg.show(total * mass, u),
      along,
      across,
      laps,
      lapLength: M.mm.show(lap * 1000, u),
      crossings: (along * across) / i.layers,
      cost: costOf(i.priceEach, stockBars),
    };
  },
  examples: [
    {
      title: '24 × 20 ft garage slab, #4 at 18 in',
      inputs: { units: 'imperial', length: 24, width: 20, spacing: 18, waste: 0 },
      // runs 23.5 and 19.5; along ceil(13)+1=14 with one lap; across ceil(15.67)+1=17
      // total 14×23.5 + 17×19.5 + 14×20/12 = 683.833
      outputs: {
        along: 14,
        across: 17,
        laps: 14,
        lapLength: 20,
        total: 683.8333,
        weight: 456.8007,
        stockBars: 35,
      },
      tolerance: 0.001,
    },
    {
      title: '5 × 4 m slab, 12 mm at 200 mm',
      inputs: { length: 5, width: 4, spacing: 200, waste: 0 },
      // runs 4.85, 3.85; along ceil(19.25)+1=21; across ceil(24.25)+1=26; 101.85+100.1
      outputs: { along: 21, across: 26, laps: 0, total: 201.95, weight: 179.3316, stockBars: 34 },
    },
    {
      title: 'Two layers of 16 mm in a long slab',
      inputs: {
        length: 12.15,
        width: 3.15,
        bar: 'm16',
        spacing: 500,
        layers: 2,
        stock: 6,
        waste: 0,
      },
      // runs 12, 3; along 14, across 50; laps per 12 m run ceil(6/5.36)=2
      outputs: { along: 14, across: 50, laps: 28, total: 335.92, crossings: 350 },
    },
  ],
  refusals: [{ inputs: { length: 0.5, width: 2, edge: 300 }, message: 'no room' }],
});
