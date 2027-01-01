import { check, defineFormula, f } from 'formulast';
import {
  CUFT,
  CUYD,
  cost,
  costOf,
  dim,
  price,
  scale,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

// Yield in ft³. US bags from the Quikrete data sheet; metric bags at the same 0.0075 ft³ per lb.
const perKg = (kg: number) => (kg / 0.45359237) * 0.0075;
const BAGS = {
  auto: ['Typical for the units', 0],
  kg20: ['20 kg', perKg(20)],
  kg25: ['25 kg', perKg(25)],
  kg30: ['30 kg', perKg(30)],
  lb40: ['40 lb', 0.3],
  lb60: ['60 lb', 0.45],
  lb80: ['80 lb', 0.6],
} as const;
type Bag = keyof typeof BAGS;

export default defineFormula({
  title: 'Concrete volume',
  summary:
    'Works out the concrete volume and number of premix bags for a slab, footing, or post hole.',
  about:
    'Finds the volume of a rectangular pour or a round column or hole, then adds an allowance for spillage and uneven ground. Bag counts use typical premix yields, such as 0.6 ft³ from an 80 lb bag; metric bags assume the same yield per kilogram, so check your brand. Beyond roughly a cubic yard or cubic meter, ready-mix delivery is usually easier than mixing bags.',
  tags: [
    'concrete',
    'cement',
    'slab',
    'footing',
    'post hole',
    'cubic yards',
    'concrete bags',
    'quikrete',
    'diy',
    'how much concrete do i need',
  ],
  equation:
    'slab = length × width × thickness\nround = π × (diameter/2)² × depth\nbags = ceil(volume × (1 + waste) ÷ bag yield)',
  sources: [
    {
      title: 'Quikrete Concrete Mix No. 1101 data sheet, yield',
      url: 'https://www.quikrete.com/pdfs/data_sheet-concrete%20mix%201101.pdf',
    },
  ],
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    shape: f.choice({
      label: 'Shape',
      default: 'slab',
      options: { slab: 'Slab or footing', round: 'Round column or hole' },
    }),
    length: f.optional(
      f.number({ label: 'Length', min: 0.01, max: 10000, help: 'In m or ft. Slabs only.' }),
    ),
    width: f.optional(
      f.number({ label: 'Width', min: 0.01, max: 10000, help: 'In m or ft. Slabs only.' }),
    ),
    diameter: f.optional(
      f.number({
        label: 'Diameter',
        min: 0.1,
        max: 10000,
        help: 'In cm or in. Round shapes only.',
      }),
    ),
    depth: dim('Thickness or depth', 'cm', 'in', 0.1, 10000),
    count: f.integer({ label: 'How many', min: 1, max: 10000, default: 1 }),
    bag: f.choice({
      label: 'Bag size',
      default: 'auto',
      help: 'Typical means 25 kg or 80 lb.',
      options: Object.fromEntries(Object.entries(BAGS).map(([k, v]) => [k, v[0]])) as Record<
        Bag,
        string
      >,
    }),
    extra: waste(10, 'Extra for spillage and uneven subgrade.'),
    priceEach: price('Price per bag'),
  },
  outputs: {
    bags: f.integer({ label: 'Bags of premix' }),
    bagSize: f.text({ label: 'Bag size' }),
    m3: f.number({ label: 'Volume with allowance', unit: 'm³', decimals: 3 }),
    yd3: f.number({ label: 'Volume in cubic yards', unit: 'yd³', decimals: 2 }),
    ft3: f.number({ label: 'Volume in cubic feet', unit: 'ft³', decimals: 2 }),
    net: f.number({ label: 'Volume before allowance', unit: 'm³', decimals: 3 }),
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    let face: number;
    if (i.shape === 'slab') {
      check(i.length !== null, 'Enter the slab length.', 'length');
      check(i.width !== null, 'Enter the slab width.', 'width');
      face = s.long(i.length) * s.long(i.width);
    } else {
      check(i.diameter !== null, 'Enter the diameter.', 'diameter');
      face = (Math.PI * s.mid(i.diameter) ** 2) / 4;
    }
    const net = face * s.mid(i.depth) * i.count;
    const m3 = net * (1 + i.extra / 100);
    const [bagSize, y] = BAGS[i.bag === 'auto' ? (s.us ? 'lb80' : 'kg25') : i.bag];
    const bags = up(m3 / CUFT / y);
    return {
      bags,
      bagSize,
      m3,
      yd3: m3 / CUYD,
      ft3: m3 / CUFT,
      net,
      cost: costOf(i.priceEach, bags),
    };
  },
  examples: [
    {
      title: '3 × 3 m patio slab',
      inputs: { length: 3, width: 3, depth: 10 },
      outputs: { net: 0.9, m3: 0.99, bags: 85 },
    },
    {
      title: '10 × 10 ft slab, 4 in thick',
      inputs: { units: 'imperial', length: 10, width: 10, depth: 4, extra: 0 },
      outputs: { ft3: 33.3333333, yd3: 1.2345679, bags: 56 },
    },
    {
      title: 'Exactly one cubic yard',
      inputs: { units: 'imperial', length: 9, width: 9, depth: 4, extra: 0, bag: 'lb60' },
      outputs: { yd3: 1, bags: 60 },
    },
    {
      title: 'Six post holes',
      inputs: { units: 'imperial', shape: 'round', diameter: 12, depth: 36, count: 6, extra: 0 },
      outputs: { ft3: 14.1371669, bags: 24 },
    },
  ],
  refusals: [{ inputs: { shape: 'round', depth: 50 }, message: 'diameter' }],
});
