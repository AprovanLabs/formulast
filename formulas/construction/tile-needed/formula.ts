import { check, defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
  cost,
  costOf,
  dim,
  price,
  scale,
  sized,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

export default defineFormula({
  title: 'Tiles needed',
  summary: 'Counts tiles and boxes for a floor or wall, allowing for grout joints and waste.',
  about:
    'Each tile covers its own face plus one grout joint in each direction. The count divides the surface by that footprint and adds waste. Use about 10% for a straight grid and 15% for diagonal layouts or large tiles in small rooms. Subtract fixtures and openings you won’t tile.',
  tags: [
    'tile',
    'tiling',
    'backsplash',
    'bathroom',
    'grout',
    'ceramic',
    'porcelain',
    'renovation',
    'diy',
    'how many tiles do i need',
  ],
  equation:
    'footprint = (tile length + joint) × (tile width + joint)\ntiles = ceil(area × (1 + waste) ÷ footprint)',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    length: dim('Surface length', 'm', 'ft'),
    width: dim('Surface width or height', 'm', 'ft'),
    tileLength: dim('Tile length', 'mm', 'in', 0.25, 5000),
    tileWidth: dim('Tile width', 'mm', 'in', 0.25, 5000),
    joint: sized('Grout joint', 'mm', 'in', 3, 0.125, 0, 100),
    perBox: f.optional(f.integer({ label: 'Tiles per box', min: 1, max: 10000 })),
    extra: waste(10),
    deduct: f.number({
      label: 'Area to leave out',
      min: 0,
      max: 1e7,
      default: 0,
      advanced: true,
      help: 'In m² or ft².',
    }),
    priceEach: price('Price per tile'),
  },
  outputs: {
    tiles: f.integer({ label: 'Tiles needed' }),
    boxes: f.optional(f.integer({ label: 'Boxes' })),
    exact: f.number({ label: 'Tiles before waste', decimals: 1 }),
    ...areaOut,
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const area = s.long(i.length) * s.long(i.width) - s.area(i.deduct);
    check(area > 0, 'The area left out is as large as the surface.', 'deduct');
    const j = s.small(s.pick(i.joint, 3, 0.125));
    const exact = area / ((s.small(i.tileLength) + j) * (s.small(i.tileWidth) + j));
    const tiles = up(exact * (1 + i.extra / 100));
    const boxes = i.perBox === null ? null : up(tiles / i.perBox);
    return {
      tiles,
      boxes,
      exact,
      ...areas(area),
      cost: costOf(i.priceEach, boxes === null ? tiles : boxes * i.perBox!),
    };
  },
  examples: [
    {
      title: 'Bathroom floor, 300 × 600 mm',
      inputs: { length: 2.5, width: 2, tileLength: 600, tileWidth: 300, perBox: 8 },
      outputs: { exact: 27.3659207, tiles: 31, boxes: 4 },
    },
    {
      title: '12 in tiles, no joint',
      inputs: { units: 'imperial', length: 10, width: 10, tileLength: 12, tileWidth: 12, joint: 0 },
      outputs: { exact: 100, tiles: 110 },
    },
    {
      title: 'Subway tile backsplash',
      inputs: {
        units: 'imperial',
        length: 10,
        width: 1.5,
        tileLength: 6,
        tileWidth: 3,
        joint: 0.0625,
        extra: 15,
      },
      outputs: { tiles: 134 },
    },
  ],
});
