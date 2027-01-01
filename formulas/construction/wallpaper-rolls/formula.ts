import { check, defineFormula, f } from 'formulast';
import {
  cost,
  costOf,
  dim,
  down,
  lengthText,
  price,
  scale,
  sized,
  unitsInput,
  up,
} from '../_shared/units';

export default defineFormula({
  title: 'Wallpaper rolls',
  summary: 'Counts wallpaper rolls from full-height strips, allowing for trim and pattern repeat.',
  about:
    'Wallpaper goes up in full-height strips, so counting strips is more reliable than dividing areas. Each strip is the wall height plus trim, rounded up to a whole number of pattern repeats. The defaults are a standard European roll (53 cm × 10.05 m) or a US double roll (20.5 in × 33 ft). Doors and windows are left in as a safety margin; subtract their width from the perimeter only if they are large.',
  tags: [
    'wallpaper',
    'wall covering',
    'pattern repeat',
    'rolls',
    'decorating',
    'renovation',
    'diy',
    'how much wallpaper do i need',
  ],
  equation:
    'strip = ceil((height + trim) ÷ repeat) × repeat\nstrips = ceil(perimeter ÷ roll width)\nrolls = ceil(strips ÷ floor(roll length ÷ strip))',
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    perimeter: dim(
      'Total width to cover',
      'm',
      'ft',
      0.1,
      10000,
      'The room’s perimeter, or one wall.',
    ),
    height: dim('Wall height', 'm', 'ft', 0.1, 100),
    repeat: f.number({
      label: 'Pattern repeat',
      min: 0,
      max: 1000,
      default: 0,
      help: 'In cm or in. Use 0 for no match.',
    }),
    rollWidth: sized('Roll width', 'cm', 'in', 53, 20.5, 1, 1000),
    rollLength: sized('Roll length', 'm', 'ft', 10.05, 33, 0.5, 1000),
    trim: sized('Trim allowance per strip', 'cm', 'in', 10, 4, 0, 200, true),
    priceEach: price('Price per roll'),
  },
  outputs: {
    rolls: f.integer({ label: 'Rolls needed' }),
    strips: f.integer({ label: 'Strips' }),
    perRoll: f.integer({ label: 'Strips per roll' }),
    stripLength: f.text({ label: 'Cut length per strip' }),
    stripM: f.number({ label: 'Cut length in meters', unit: 'm', decimals: 3 }),
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const rep = s.mid(i.repeat);
    const raw = s.long(i.height) + s.mid(s.pick(i.trim, 10, 4));
    const strip = rep > 0 ? up(raw / rep) * rep : raw;
    const perRoll = down(s.long(s.pick(i.rollLength, 10.05, 33)) / strip);
    check(
      perRoll >= 1,
      'One strip is longer than the roll. Check the roll length and units.',
      'rollLength',
    );
    const strips = up(s.long(i.perimeter) / s.mid(s.pick(i.rollWidth, 53, 20.5)));
    const rolls = up(strips / perRoll);
    return {
      rolls,
      strips,
      perRoll,
      stripLength: lengthText(strip, i.units),
      stripM: strip,
      cost: costOf(i.priceEach, rolls),
    };
  },
  examples: [
    {
      title: 'Room with a 64 cm repeat',
      inputs: { perimeter: 14, height: 2.4, repeat: 64 },
      outputs: { stripM: 2.56, perRoll: 3, strips: 27, rolls: 9 },
    },
    {
      title: 'Plain paper',
      inputs: { perimeter: 10.6, height: 2.4 },
      outputs: { stripM: 2.5, perRoll: 4, strips: 20, rolls: 5 },
    },
    {
      title: 'US double rolls, 21 in repeat',
      inputs: { units: 'imperial', perimeter: 41, height: 8, repeat: 21 },
      outputs: { stripM: 2.667, perRoll: 3, strips: 24, rolls: 8, stripLength: '8′ 9″' },
    },
  ],
  refusals: [{ inputs: { perimeter: 10, height: 12 }, message: 'longer than the roll' }],
});
