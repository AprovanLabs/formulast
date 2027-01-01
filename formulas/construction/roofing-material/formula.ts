import { check, defineFormula, degrees, f, radians } from 'formulast';
import {
  areaOut,
  areas,
  cost,
  costOf,
  dim,
  inUs,
  price,
  SQFT,
  scale,
  sized,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

export default defineFormula({
  title: 'Roofing material',
  summary: 'Estimates sloped roof area, roofing squares, and bundles or packs to order.',
  about:
    'Start from the flat footprint the roof covers, including overhangs. Multiplying by the pitch factor gives the true surface for gable and hip roofs whose faces share one pitch. A roofing square is 100 ft², and three bundles of asphalt shingles usually cover one. For tiles or metal, enter the coverage of one pack or sheet. Allow about 10% waste on a simple gable and 15% or more on roofs with hips and valleys.',
  tags: [
    'roofing',
    'shingles',
    'roof area',
    'roofing squares',
    'bundles',
    'roof replacement',
    'roof pitch',
    'how much roofing do i need',
  ],
  equation:
    'roof area = footprint × √(1 + slope²)\nsquares = ft² ÷ 100\npacks = ceil(roof area × (1 + waste) ÷ coverage)',
  inputs: {
    units: unitsInput(),
    length: dim('Footprint length', 'm', 'ft', 0.1, 10000, 'Include overhangs.'),
    width: dim('Footprint width', 'm', 'ft', 0.1, 10000),
    pitchUnit: f.choice({
      label: 'Pitch given as',
      default: 'angle',
      follows: inUs<'x12'>({ default: 'x12' }),
      options: { angle: 'Degrees', x12: 'Rise per 12', auto: 'Automatic for the units' },
    }),
    pitch: f.number({
      label: 'Roof pitch',
      min: 0,
      max: 80,
      step: 0.5,
      help: 'In degrees with metric units, or rise per 12 with US units.',
      follows: {
        pitchUnit: {
          angle: { label: 'Roof angle', unit: '°', max: 75, help: 'Measured from horizontal.' },
          x12: { label: 'Rise per 12 of run', help: 'For a 6:12 roof, enter 6.' },
        },
      },
    }),
    coverage: sized('Coverage per bundle or pack', 'm²', 'ft²', 3, 33.3, 0.01, 10000),
    extra: waste(10),
    priceEach: price('Price per bundle or pack'),
  },
  outputs: {
    packs: f.integer({ label: 'Bundles or packs' }),
    squares: f.number({ label: 'Roofing squares with waste', decimals: 2 }),
    ...areaOut,
    orderM2: f.number({ label: 'Area with waste', unit: 'm²', decimals: 2 }),
    orderFt2: f.number({ label: 'Area with waste in square feet', unit: 'ft²', decimals: 0 }),
    angle: f.number({ label: 'Roof angle', unit: '°', decimals: 1 }),
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const x12 = i.pitchUnit === 'x12' || (i.pitchUnit === 'auto' && s.us);
    check(x12 || i.pitch <= 75, 'Enter an angle of 75° or less.', 'pitch');
    const slope = x12 ? i.pitch / 12 : Math.tan(radians(i.pitch));
    const area = s.long(i.length) * s.long(i.width) * Math.hypot(1, slope);
    const order = area * (1 + i.extra / 100);
    const packs = up(order / s.area(i.coverage));
    return {
      packs,
      squares: order / SQFT / 100,
      ...areas(area),
      orderM2: order,
      orderFt2: order / SQFT,
      angle: degrees(Math.atan(slope)),
      cost: costOf(i.priceEach, packs),
    };
  },
  examples: [
    {
      title: '12 × 8 m house at 30°',
      inputs: { length: 12, width: 8, pitch: 30 },
      outputs: { areaM2: 110.851252, packs: 41, angle: 30 },
    },
    {
      title: '40 × 30 ft roof at 6:12',
      inputs: { units: 'imperial', length: 40, width: 30, pitch: 6 },
      outputs: { areaFt2: 1341.64079, squares: 14.7580487, packs: 45 },
    },
    {
      title: 'Flat roof',
      inputs: { units: 'imperial', length: 50, width: 20, pitch: 0, coverage: 100, extra: 0 },
      outputs: { squares: 10, packs: 10 },
    },
    {
      title: 'Metric roof with a 12:12 pitch',
      inputs: { length: 10, width: 5, pitch: 12, pitchUnit: 'x12', extra: 0 },
      outputs: { angle: 45, areaM2: 70.7106781 },
    },
    {
      title: 'Automatic pitch with US units',
      inputs: { units: 'imperial', length: 10, width: 10, pitch: 12, pitchUnit: 'auto' },
      outputs: { angle: 45 },
    },
  ],
  refusals: [{ inputs: { length: 10, width: 5, pitch: 80 }, message: 'at most 75' }],
});
