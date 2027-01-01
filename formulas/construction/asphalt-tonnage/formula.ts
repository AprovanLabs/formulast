import { defineFormula, f } from 'formulast';
import {
  cost,
  costOf,
  LB,
  M,
  measure,
  must,
  price,
  SQFT,
  unitsInput,
  waste,
} from '../_shared/measures';

// kg/m² per cm, or lb/yd² per inch.
const RATE = measure('kg/m² per cm', 'lb/yd² per in', LB / (9 * SQFT) / 2.54);

export default defineFormula({
  title: 'Asphalt tonnage',
  summary:
    'Works out how many tons of hot-mix asphalt an area needs at a given compacted thickness.',
  about:
    'Asphalt plants sell hot mix by weight. The default spread rate is the Asphalt Institute rule of 110 lb per square yard for each inch of compacted thickness, about 23.5 kg/m² per centimeter or 2,350 kg/m³. Highway agencies use roughly 106 to 112 for dense mixes, and open-graded mixes can drop to about 88. Enter the finished thickness after rolling. The loose mat behind the paver is about a quarter thicker. Gravel base and tack coat are separate.',
  tags: [
    'asphalt',
    'tarmac',
    'blacktop',
    'hot mix',
    'paving',
    'driveway',
    'parking lot',
    'spread rate',
    'how much asphalt do i need',
  ],
  equation:
    'weight = area × compacted thickness × spread rate × (1 + extra)\nUS tons = yd² × inches × lb/yd² per in ÷ 2,000',
  sources: [
    {
      title:
        'Gierhart and Wielinski, Five handy rules of thumb for successful asphalt pavement construction, Asphalt magazine (2023)',
      url: 'https://www.asphaltmagazine.com/5rulespavementconstruction/',
    },
  ],
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    shape: f.choice({
      label: 'Shape',
      default: 'rect',
      options: { rect: 'Rectangle', area: 'Known area' },
    }),
    length: M.m.opt('Length', 0.1, 100000, { when: { shape: 'rect' } }),
    width: M.m.opt('Width', 0.1, 10000, { when: { shape: 'rect' } }),
    known: M.area.opt('Known area', 0.01, 1e8, { when: { shape: 'area' } }),
    thickness: M.cm.need('Compacted thickness', 1, 100, { us: [0.5, 40] }),
    extra: waste(5, 'Extra for uneven base, edges, and spillage.', 'Extra allowance'),
    rate: RATE.def('Spread rate', 23.5, 110, 10, 40, {
      advanced: true,
      us: [50, 180],
      help: 'Weight of compacted mix per square meter for each centimeter of thickness.',
      usHelp: 'Weight of compacted mix per square yard for each inch of thickness.',
    }),
    priceEach: price('Price per tonne', 'Price per ton'),
  },
  outputs: {
    weight: M.tonnes.out('Asphalt to order', 2),
    net: M.tonnes.out('Asphalt before extra', 2),
    volume: M.vol.out('Compacted volume', 2),
    loose: M.cm.out('Loose thickness before rolling', 1, { decimals: 2 }),
    area: M.area.out('Area', 1),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const area =
      i.shape === 'area'
        ? M.area.si(must(i.known, 'known', 'area'), u)
        : M.m.si(must(i.length, 'length', 'length'), u) *
          M.m.si(must(i.width, 'width', 'width'), u);
    const t = M.cm.si(i.thickness, u);
    const net = (area * t * RATE.si(i.rate, u)) / 1000;
    const weight = M.tonnes.show(net * (1 + i.extra / 100), u);
    return {
      weight,
      net: M.tonnes.show(net, u),
      volume: M.vol.show((area * t) / 100, u),
      loose: M.cm.show(t * 1.25, u),
      area: M.area.show(area, u),
      cost: costOf(i.priceEach, weight),
    };
  },
  examples: [
    {
      title: '50 × 12 ft driveway, 3 in thick',
      inputs: { units: 'imperial', length: 50, width: 12, thickness: 3, priceEach: 120 },
      outputs: { net: 11, weight: 11.55, volume: 5.555556, loose: 3.75, cost: 1386 },
      tolerance: 0.0001,
    },
    {
      title: 'Two-mile road, Asphalt Institute example',
      inputs: { units: 'imperial', length: 10560, width: 24, thickness: 2.5, extra: 0 },
      outputs: { weight: 3872, area: 253440 },
    },
    {
      title: 'Metric parking area',
      inputs: { shape: 'area', known: 200, thickness: 6, extra: 10 },
      outputs: { net: 28.2, weight: 31.02, volume: 12, loose: 7.5 },
    },
  ],
  refusals: [{ inputs: { shape: 'area', thickness: 5 }, message: 'area' }],
});
