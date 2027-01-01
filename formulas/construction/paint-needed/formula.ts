import { check, defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
  cost,
  costOf,
  dim,
  GAL,
  price,
  SQFT,
  scale,
  sized,
  unitsInput,
  up,
} from '../_shared/units';

export default defineFormula({
  title: 'Paint needed',
  summary: 'Estimates the paint for a room’s walls and ceiling after doors and windows.',
  about:
    'Adds up the four walls, takes off doors and windows, and multiplies by the number of coats. Each door counts as 21 ft² (about 1.95 m²) and each window as 15 ft² (about 1.4 m²). Smooth primed walls take around 10 m² per liter or 350 to 400 ft² per gallon; check the can, and expect less on rough or bare surfaces.',
  tags: [
    'paint',
    'painting',
    'gallons of paint',
    'wall area',
    'decorating',
    'coverage',
    'renovation',
    'diy',
    'how much paint do i need',
  ],
  equation:
    'area = 2 × (length + width) × height − openings (+ ceiling)\npaint = area × coats ÷ coverage',
  inputs: {
    units: unitsInput(),
    length: dim('Room length', 'm', 'ft'),
    width: dim('Room width', 'm', 'ft'),
    height: sized('Wall height', 'm', 'ft', 2.5, 8, 0.1, 1000),
    doors: f.integer({ label: 'Doors', min: 0, max: 100, default: 1 }),
    windows: f.integer({ label: 'Windows', min: 0, max: 200, default: 2 }),
    coats: f.integer({ label: 'Coats', min: 1, max: 10, default: 2 }),
    ceiling: f.boolean({ label: 'Include the ceiling', default: false }),
    coverage: sized('Coverage per coat', 'm²/L', 'ft²/gal', 10, 350, 1, 5000),
    priceEach: price('Price per liter or gallon'),
  },
  outputs: {
    buy: f.text({ label: 'Paint to buy' }),
    liters: f.number({ label: 'Paint needed', unit: 'L', decimals: 2 }),
    gallons: f.number({ label: 'Paint needed in gallons', unit: 'US gal', decimals: 2 }),
    ...areaOut,
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const [l, w, h] = [s.long(i.length), s.long(i.width), s.long(s.pick(i.height, 2.5, 8))];
    const walls = 2 * (l + w) * h - (i.doors * 21 + i.windows * 15) * SQFT;
    check(
      walls > 0,
      'The doors and windows take up more than the walls. Check the sizes and units.',
      'doors',
    );
    const area = walls + (i.ceiling ? l * w : 0);
    const cov = s.pick(i.coverage, 10, 350);
    const perLiter = s.us ? (cov * SQFT) / GAL : cov;
    const liters = (area * i.coats) / perLiter;
    const gallons = liters / GAL;
    const n = up(s.us ? gallons : liters);
    return {
      buy: s.us ? `${n} gallon${n === 1 ? '' : 's'}` : `${n} liter${n === 1 ? '' : 's'}`,
      liters,
      gallons,
      ...areas(area),
      cost: costOf(i.priceEach, n),
    };
  },
  examples: [
    {
      title: 'Bedroom, two coats',
      inputs: { length: 4, width: 3.5, height: 2.5, doors: 1, windows: 1 },
      outputs: { areaM2: 34.1554906, liters: 6.83109811, buy: '7 liters' },
    },
    {
      title: '12 × 14 ft room',
      inputs: {
        units: 'imperial',
        length: 14,
        width: 12,
        height: 8,
        doors: 1,
        windows: 2,
        priceEach: 40,
      },
      outputs: { areaFt2: 365, gallons: 2.08571429, buy: '3 gallons', cost: 120 },
    },
    {
      title: 'With ceiling, no openings',
      inputs: {
        length: 5,
        width: 4,
        height: 3,
        doors: 0,
        windows: 0,
        coats: 1,
        ceiling: true,
        coverage: 10,
      },
      outputs: { areaM2: 74, liters: 7.4 },
    },
  ],
  refusals: [{ inputs: { length: 1, width: 1, doors: 10 }, message: 'more than the walls' }],
});
