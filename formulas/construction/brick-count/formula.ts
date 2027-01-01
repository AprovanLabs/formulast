import { check, defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
  byUnits,
  CUFT,
  cost,
  costOf,
  dim,
  dimWhen,
  IN,
  inUs,
  price,
  SQFT,
  scale,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

// Actual length, height, depth, and joint in meters.
const us = (l: number, h: number, d = 3.625) => [l, h, d, 0.375].map((v) => v * IN);
const mm = (l: number, h: number, d: number) => [l, h, d, 10].map((v) => v / 1000);
const BRICKS = {
  auto: ['Typical for the units', []],
  uk: ['UK standard 215 × 65 mm', mm(215, 65, 102.5)],
  au: ['Australian 230 × 76 mm', mm(230, 76, 110)],
  modular: ['US modular', us(7.625, 8 / 3 - 0.375)],
  engineer: ['US engineer modular', us(7.625, 3.2 - 0.375)],
  closure: ['US closure modular', us(7.625, 3.625)],
  utility: ['US utility', us(11.625, 3.625)],
  block: ['Solid concrete block 440 × 215 mm', mm(440, 215, 100)],
  cmu: ['US hollow concrete block 8 × 16 in', us(15.625, 7.625, 7.625)],
  custom: ['Custom size', []],
} as Record<string, [string, number[]]>;

// CMHA TEK 03-11: 8.5 ft³ per 100 ft² of wall including 10% waste, as net m³ per m².
const CMU_MORTAR = (8.5 * CUFT) / 1.1 / (100 * SQFT);

const custom = (label: string) => dimWhen({ brick: 'custom' }, label, 'mm', 'in', 0.5, 2000);

export default defineFormula({
  title: 'Brick count',
  summary: 'Counts bricks or blocks and estimates mortar for a wall.',
  about:
    'Each brick takes up its own face plus one mortar joint in each direction. The count assumes running bond, and each extra layer adds the same number again. Mortar for bricks, solid blocks, and custom sizes is the volume filling the joints. US hollow concrete block uses a published estimating rate of 8.5 ft³ per 100 ft² with 10% waste, which is well above the bare joint volume. With more than one layer, the collar joint between layers is counted as filled solid at the same thickness as the other joints. The Brick Industry Association suggests adding at least 5% for bricks and 15 to 25% for mortar.',
  tags: [
    'bricks',
    'brickwork',
    'masonry',
    'mortar',
    'cinder block',
    'concrete block',
    'wall',
    'bricklaying',
    'how many bricks do i need',
  ],
  equation:
    'bricks per area = 1 ÷ ((L + joint) × (H + joint))\nmortar per brick = ((L + joint) × (H + joint) − L × H) × depth\ncollar joint mortar = area × joint × (layers − 1)',
  sources: [
    {
      title:
        'Brick Industry Association, Technical Note 10: Dimensioning and Estimating Brick Masonry',
      url: 'https://www.gobrick.com/media/file/10-dimensioning-and-estimating-brick-masonry.pdf',
    },
    {
      title: 'CMHA TEK 03-11, Concrete Masonry Basement Wall Construction, mortar quantities',
      url: 'https://www.cmha.org/resource/tek-03-11/',
    },
  ],
  inputs: {
    units: unitsInput(),
    length: dim('Wall length', 'm', 'ft', 0.1, 10000),
    height: dim('Wall height', 'm', 'ft', 0.1, 1000),
    openings: f.number({
      ...byUnits('m²', 'ft²'),
      label: 'Area of openings',
      min: 0,
      max: 1e6,
      default: 0,
      help: 'Doors and windows.',
    }),
    brick: f.choice({
      label: 'Brick or block',
      default: 'auto',
      help: 'Typical means UK standard or US modular.',
      options: Object.fromEntries(Object.entries(BRICKS).map(([k, v]) => [k, v[0]])),
    }),
    unitLength: custom('Custom length'),
    unitHeight: custom('Custom height'),
    unitDepth: custom('Custom depth'),
    joint: f.number({
      label: 'Custom joint',
      unit: 'mm',
      min: 0,
      max: 2000,
      default: 10,
      when: { brick: 'custom' },
      follows: inUs({ unit: 'in', default: 0.375 }),
    }),
    layers: f.integer({
      label: 'Layers thick',
      min: 1,
      max: 6,
      default: 1,
      help: 'Mortar includes a solid collar joint between layers.',
    }),
    extra: waste(5, 'Extra bricks for breakage and cuts.'),
    mortarExtra: f.percent({
      label: 'Mortar waste',
      min: 0,
      max: 100,
      default: 20,
      advanced: true,
    }),
    priceEach: price('Price per brick or block'),
  },
  outputs: {
    bricks: f.integer({ label: 'Bricks or blocks' }),
    net: f.integer({ label: 'Before waste' }),
    perM2: f.number({ label: 'Per m² in one layer', decimals: 1 }),
    perFt2: f.number({ label: 'Per ft² in one layer', decimals: 2 }),
    courses: f.integer({ label: 'Courses high' }),
    mortarM3: f.number({ label: 'Mortar', unit: 'm³', decimals: 3 }),
    mortarFt3: f.number({ label: 'Mortar in cubic feet', unit: 'ft³', decimals: 1 }),
    ...areaOut,
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const H = s.long(i.height);
    const area = s.long(i.length) * H - s.area(i.openings);
    check(area > 0, 'The openings must be smaller than the wall.', 'openings');
    let size = BRICKS[i.brick === 'auto' ? (s.us ? 'modular' : 'uk') : i.brick][1];
    if (i.brick === 'custom') {
      check(i.unitLength !== null, 'Enter the custom length.', 'unitLength');
      check(i.unitHeight !== null, 'Enter the custom height.', 'unitHeight');
      check(i.unitDepth !== null, 'Enter the custom depth.', 'unitDepth');
      size = [i.unitLength, i.unitHeight, i.unitDepth, i.joint].map(s.small);
    }
    const [l, h, d, j] = size;
    const face = (l + j) * (h + j);
    const count = (area / face) * i.layers;
    const bricks = up(count * (1 + i.extra / 100));
    const joints = i.brick === 'cmu' ? area * i.layers * CMU_MORTAR : count * (face - l * h) * d;
    const collar = area * j * (i.layers - 1);
    const mortar = (joints + collar) * (1 + i.mortarExtra / 100);
    return {
      bricks,
      net: up(count),
      perM2: 1 / face,
      perFt2: SQFT / face,
      courses: up(H / (h + j)),
      mortarM3: mortar,
      mortarFt3: mortar / CUFT,
      ...areas(area),
      cost: costOf(i.priceEach, bricks),
    };
  },
  examples: [
    {
      title: '5 × 1.2 m garden wall',
      inputs: { length: 5, height: 1.2 },
      outputs: { perM2: 59.2592593, net: 356, bricks: 374, courses: 16, mortarM3: 0.126826667 },
    },
    {
      title: '100 ft² of US modular brick',
      inputs: { units: 'imperial', length: 20, height: 5, extra: 0, mortarExtra: 0 },
      outputs: { bricks: 675, mortarFt3: 5.5 },
      tolerance: 0.05,
    },
    {
      title: '100 ft² of US utility brick',
      inputs: {
        units: 'imperial',
        length: 20,
        height: 5,
        brick: 'utility',
        extra: 0,
        mortarExtra: 0,
      },
      outputs: { bricks: 300, mortarFt3: 3.7 },
      tolerance: 0.05,
    },
    {
      title: 'Custom blocks, two layers',
      inputs: {
        length: 6,
        height: 2,
        openings: 2,
        brick: 'custom',
        layers: 2,
        unitLength: 390,
        unitHeight: 190,
        unitDepth: 190,
        extra: 0,
      },
      outputs: { bricks: 250, courses: 10 },
    },
    {
      title: '100 ft² of hollow concrete block',
      inputs: { units: 'imperial', length: 20, height: 5, brick: 'cmu', extra: 0, mortarExtra: 10 },
      outputs: { bricks: 113, mortarFt3: 8.5 },
    },
    {
      title: 'Two layers with a collar joint',
      inputs: { units: 'imperial', length: 20, height: 5, layers: 2, extra: 0, mortarExtra: 0 },
      // BIA Table 4 (2 × 5.5 ft³) plus Table 5 (3.13 ft³)
      outputs: { bricks: 1350, mortarFt3: 14.1 },
      tolerance: 0.1,
    },
    {
      title: 'Custom block in inches',
      inputs: {
        units: 'imperial',
        length: 10,
        height: 10,
        brick: 'custom',
        unitLength: 11.625,
        unitHeight: 11.625,
        unitDepth: 4,
        extra: 0,
      },
      outputs: { perFt2: 1, bricks: 100 },
    },
  ],
  refusals: [{ inputs: { length: 2, height: 2, openings: 5 }, message: 'smaller than the wall' }],
});
