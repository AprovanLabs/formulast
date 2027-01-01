import { check, defineFormula, f } from 'formulast';
import { cost, costOf, M, price, SQFT, unitsInput, up, waste } from '../_shared/measures';

export default defineFormula({
  title: 'Siding needed',
  summary: 'Estimates the squares and pieces of siding needed to cover walls and gables.',
  about:
    'Adds the wall area to the triangular gables and subtracts windows and doors. Each piece covers its length times its exposure, the part left showing after the overlap. Siding is often sold by the square, which is 100 ft² (9.29 m²). Allow about 10% waste for plain walls and 15% when there are many gables, dormers, or corners. Starter strip and trim are separate.',
  tags: [
    'siding',
    'cladding',
    'vinyl siding',
    'lap siding',
    'weatherboard',
    'fiber cement',
    'gable',
    'exterior',
    'how much siding do i need',
  ],
  equation:
    'area = perimeter × wall height + gables × ½ × width × height − openings\nsquares = area × (1 + waste) ÷ 100 ft²\npieces = ceil(area × (1 + waste) ÷ (piece length × exposure))',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    perimeter: M.m.need('Total length of walls', 0.5, 5000, {
      help: 'The perimeter of the house.',
    }),
    height: M.m.need('Wall height', 0.3, 100),
    gables: f.integer({ label: 'Gables', min: 0, max: 50, default: 2 }),
    gableWidth: M.m.def('Gable width at the base', 8, 26, 0, 200),
    gableHeight: M.m.def('Gable height to the peak', 2.5, 8, 0, 100),
    openings: M.area.def('Area of windows and doors', 15, 160, 0, 100000),
    pieceLength: M.m.def('Length of one piece', 3.66, 12, 0.1, 20),
    exposure: M.mm.def('Exposure of one piece', 200, 8, 25, 3000, {
      us: [1, 120],
      help: 'Visible height of one course. For double vinyl panels, use the whole panel.',
    }),
    waste: waste(10),
    priceEach: price('Price per piece'),
  },
  outputs: {
    pieces: f.integer({ label: 'Pieces of siding' }),
    squares: f.number({ label: 'Squares (100 ft² each)', decimals: 2 }),
    order: M.area.out('Coverage to order', 1),
    net: M.area.out('Net wall area', 1),
    gableArea: M.area.out('Gable area', 1),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const m = (v: number) => M.m.si(v, u);
    const gable = (i.gables * m(i.gableWidth) * m(i.gableHeight)) / 2;
    const net = m(i.perimeter) * m(i.height) + gable - M.area.si(i.openings, u);
    check(net > 1e-9, 'The openings cover the whole wall area. Reduce their area.', 'openings');
    const order = net * (1 + i.waste / 100);
    const pieces = up(order / ((m(i.pieceLength) * M.mm.si(i.exposure, u)) / 1000));
    return {
      pieces,
      squares: order / (100 * SQFT),
      order: M.area.show(order, u),
      net: M.area.show(net, u),
      gableArea: M.area.show(gable, u),
      cost: costOf(i.priceEach, pieces),
    };
  },
  examples: [
    {
      title: '40 × 28 ft ranch house',
      inputs: {
        units: 'imperial',
        perimeter: 136,
        height: 9,
        gableWidth: 28,
        gableHeight: 7,
        openings: 200,
      },
      // 1224 + 196 − 200 = 1220; ×1.1 = 1342; ÷ 8 = 167.75
      outputs: { net: 1220, gableArea: 196, order: 1342, squares: 13.42, pieces: 168 },
    },
    {
      title: 'Two-story metric house',
      inputs: {
        perimeter: 36,
        height: 5.5,
        gableWidth: 8,
        gableHeight: 3,
        openings: 30,
        pieceLength: 4,
        exposure: 150,
      },
      // 198 + 24 − 30 = 192; 211.2 / 0.6 = 352
      outputs: { net: 192, order: 211.2, pieces: 352, squares: 22.7334 },
      tolerance: 0.0001,
    },
    {
      title: 'Shed with no gables',
      inputs: { units: 'imperial', perimeter: 40, height: 8, gables: 0, openings: 20, waste: 0 },
      outputs: { squares: 3, pieces: 38 },
    },
  ],
  refusals: [{ inputs: { perimeter: 4, height: 2, gables: 0, openings: 10 }, message: 'openings' }],
});
