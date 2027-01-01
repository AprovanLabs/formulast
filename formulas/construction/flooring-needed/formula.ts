import { defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
  cost,
  costOf,
  price,
  scale,
  sized,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

export default defineFormula({
  title: 'Flooring needed',
  summary: 'Counts the boxes of laminate, vinyl, or wood flooring for one or more rooms.',
  about:
    'Totals the floor area, adds an allowance for offcuts, and rounds up to whole boxes. About 10% suits straight layouts; use 15% for diagonal or herringbone patterns and rooms with many corners. The coverage per box is printed on the packaging. Buying everything at once keeps the color batch consistent.',
  tags: [
    'flooring',
    'laminate',
    'vinyl plank',
    'lvp',
    'hardwood',
    'floor area',
    'square footage',
    'renovation',
    'diy',
    'how much flooring do i need',
  ],
  equation: 'boxes = ceil(total area × (1 + waste) ÷ coverage per box)',
  inputs: {
    units: unitsInput(),
    rooms: f.table({
      label: 'Rooms or sections',
      help: 'Lengths in m or ft.',
      min: 1,
      max: 30,
      columns: {
        name: f.text({ label: 'Room', maxLength: 40 }),
        length: f.number({ label: 'Length', min: 0.01, max: 1000 }),
        width: f.number({ label: 'Width', min: 0.01, max: 1000 }),
      },
    }),
    box: sized('Coverage per box', 'm²', 'ft²', 2, 20, 0.05, 10000),
    extra: waste(10),
    priceEach: price('Price per box'),
  },
  outputs: {
    boxes: f.integer({ label: 'Boxes needed' }),
    ...areaOut,
    withWaste: f.number({ label: 'Area with waste', unit: 'm²', decimals: 2 }),
    withWasteFt2: f.number({ label: 'Area with waste in square feet', unit: 'ft²', decimals: 1 }),
    spare: f.percent({ label: 'Left over beyond the floor area', decimals: 1 }),
    cost,
  },
  compute: ({ units, rooms, box, extra, priceEach }) => {
    const s = scale(units);
    const area = s.area(rooms.reduce((t, r) => t + r.length * r.width, 0));
    const per = s.area(s.pick(box, 2, 20));
    const need = area * (1 + extra / 100);
    const boxes = up(need / per);
    return {
      boxes,
      ...areas(area),
      withWaste: need,
      withWasteFt2: areas(need).areaFt2,
      spare: ((boxes * per) / area - 1) * 100,
      cost: costOf(priceEach, boxes),
    };
  },
  examples: [
    {
      title: 'Two rooms in laminate',
      inputs: {
        rooms: [
          { name: 'Living room', length: 5, width: 4 },
          { name: 'Hall', length: 4, width: 1.5 },
        ],
        box: 2.2,
      },
      outputs: { areaM2: 26, withWaste: 28.6, boxes: 13, spare: 10 },
    },
    {
      title: 'Bedroom in feet',
      inputs: {
        units: 'imperial',
        rooms: [{ name: 'Bedroom', length: 12, width: 11 }],
        box: 23.6,
        priceEach: 55,
      },
      outputs: { areaFt2: 132, withWasteFt2: 145.2, boxes: 7, cost: 385 },
    },
  ],
});
