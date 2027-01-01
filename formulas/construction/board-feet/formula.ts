import { defineFormula, f, sum } from 'formulast';
import { CUFT, cost, costOf, FT, price, scale, waste } from '../_shared/units';

export default defineFormula({
  title: 'Board feet',
  summary: 'Totals board feet and cost for a list of boards.',
  about:
    'A board foot is 144 cubic inches of wood, the volume of a piece 1 inch thick, 12 inches wide, and 1 foot long. Hardwood is sold by its rough thickness in quarters of an inch, so 4/4 is 1 in and 8/4 is 2 in. For planed softwood, use the nominal size, such as 2 × 4 for a stud. Some yards charge boards thinner than 1 inch as a full inch.',
  tags: [
    'board feet',
    'board foot',
    'lumber',
    'timber',
    'woodworking',
    'hardwood',
    'bf',
    'fbm',
    'how many board feet',
  ],
  equation:
    'board feet = thickness (in) × width (in) × length (ft) ÷ 12\n1 board foot = 144 in³ = 0.00236 m³',
  sources: [{ title: 'Board foot', url: 'https://en.wikipedia.org/wiki/Board_foot' }],
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'imperial',
      options: { imperial: 'US (in, in, ft)', metric: 'Metric (mm, mm, m)' },
    }),
    boards: f.table({
      label: 'Boards',
      min: 1,
      max: 50,
      columns: {
        thickness: f.number({
          label: 'Thickness',
          unit: 'in',
          min: 0.1,
          max: 2000,
          step: 0.25,
          follows: { units: { metric: { unit: 'mm', step: 1 } } },
        }),
        width: f.number({
          label: 'Width',
          unit: 'in',
          min: 0.1,
          max: 5000,
          step: 0.25,
          follows: { units: { metric: { unit: 'mm', step: 1 } } },
        }),
        length: f.number({
          label: 'Length',
          unit: 'ft',
          min: 0.1,
          max: 100,
          step: 0.5,
          follows: { units: { metric: { unit: 'm', step: 0.1 } } },
        }),
        count: f.integer({ default: 1, label: 'Quantity', min: 1, max: 100000 }),
      },
    }),
    extra: waste(0, 'Extra for defects and offcuts. Woodworkers often add 15 to 30%.'),
    priceEach: price('Price per board foot'),
  },
  outputs: {
    total: f.number({ label: 'Total board feet', unit: 'bd ft', decimals: 2 }),
    pieces: f.integer({ label: 'Pieces' }),
    linearFt: f.number({ label: 'Linear feet', unit: 'ft', decimals: 1 }),
    m3: f.number({ label: 'Volume', unit: 'm³', decimals: 4 }),
    cost,
    each: f.table({
      label: 'By board size',
      columns: {
        row: f.integer({ label: 'Row' }),
        one: f.number({ label: 'Each', unit: 'bd ft', decimals: 2 }),
        all: f.number({ label: 'Subtotal', unit: 'bd ft', decimals: 2 }),
      },
    }),
  },
  headline: { units: { metric: 'm3' } },
  compute: ({ units, boards, extra, priceEach }) => {
    const s = scale(units);
    const perBf = CUFT / 12;
    const each = boards.map((b, n) => {
      const one = (s.small(b.thickness) * s.small(b.width) * s.long(b.length)) / perBf;
      return { row: n + 1, one, all: one * b.count };
    });
    const total = sum(each.map((e) => e.all)) * (1 + extra / 100);
    return {
      total,
      pieces: sum(boards.map((b) => b.count)),
      linearFt: sum(boards.map((b) => s.long(b.length) * b.count)) / FT,
      m3: total * perBf,
      cost: costOf(priceEach, total),
      each,
    };
  },
  examples: [
    {
      title: 'Lumber for a table',
      inputs: {
        boards: [
          { thickness: 1, width: 8, length: 8, count: 6 },
          { thickness: 2, width: 4, length: 10, count: 2 },
        ],
        extra: 20,
        priceEach: 8,
      },
      outputs: { total: 54.4, cost: 435.2, pieces: 8, linearFt: 68 },
    },
    {
      title: 'Ten 2×4 studs',
      inputs: { boards: [{ thickness: 2, width: 4, length: 8, count: 10 }] },
      outputs: { total: 53.3333333, each: [{ one: 5.33333333 }] },
    },
    {
      title: 'Metric timber',
      inputs: { units: 'metric', boards: [{ thickness: 50, width: 200, length: 3, count: 4 }] },
      outputs: { m3: 0.12, total: 50.8531201 },
    },
  ],
});
