import { defineFormula, f } from 'formulast';
import {
  cost,
  costOf,
  down,
  lengthText,
  M,
  measure,
  price,
  SQFT,
  unitsInput,
  up,
} from '../_shared/measures';

const SOLD = measure('m²', 'yd²', 9 * SQFT);

export default defineFormula({
  title: 'Carpet needed',
  summary:
    'Works out the length of carpet to cut from a fixed-width roll and how many seams it takes.',
  about:
    'Carpet comes off a roll of fixed width, so you buy full-width strips. By default the strips run whichever way uses less carpet, and on a tie the way with fewer seams. Each cut gets a trim allowance, and patterned carpet rounds each cut up to a whole repeat. If you carpet several identical rooms, their narrow fill pieces are cut side by side from one length of roll. The estimate assumes a rectangular room. Closets, doorways, and stairs need extra, and an installer may place seams differently.',
  tags: [
    'carpet',
    'carpet roll',
    'broadloom',
    'flooring',
    'carpet seams',
    'square yards',
    'floor covering',
    'how much carpet do i need',
  ],
  equation:
    'strips = ceil(width across ÷ roll width)\ncut = length along + trim, rounded up to a pattern repeat\nroll length = cuts × cut length\nseams = strips − 1',
  inputs: {
    units: unitsInput('m, cm', 'ft, in'),
    length: M.m.need('Room length', 0.3, 200),
    width: M.m.need('Room width', 0.3, 200),
    roll: M.m.def('Roll width', 4, 12, 0.5, 10, { us: [2, 30] }),
    direction: f.choice({
      label: 'Direction of strips',
      default: 'best',
      options: { best: 'Least carpet', along: 'Along the length', across: 'Across the width' },
    }),
    trim: M.cm.def('Trim allowance per cut', 10, 4, 0, 100),
    repeat: M.cm.def('Pattern repeat', 0, 0, 0, 500, { help: 'Leave at 0 for plain carpet.' }),
    rooms: f.integer({ label: 'Identical rooms', min: 1, max: 1000, default: 1 }),
    priceEach: price('Price per m²', 'Price per yd²'),
  },
  outputs: {
    rollLength: M.m.out('Length off the roll', 2),
    bought: SOLD.out('Carpet to buy', 1),
    seams: f.integer({ label: 'Seams per room' }),
    strips: f.integer({ label: 'Strips per room' }),
    cut: M.m.out('Length of each cut', 2),
    layout: f.text({ label: 'Layout' }),
    floor: M.area.out('Floor area', 1),
    offcut: f.percent({ label: 'Offcut and trim', decimals: 1 }),
    cost,
  },
  compute: (i) => {
    const u = i.units;
    const l = M.m.si(i.length, u);
    const w = M.m.si(i.width, u);
    const roll = M.m.si(i.roll, u);
    const rep = M.cm.si(i.repeat, u) / 100;
    const plan = (along: number, across: number, name: string) => {
      const strips = up(across / roll);
      let cut = along + M.cm.si(i.trim, u) / 100;
      if (rep > 0) cut = up(cut / rep) * rep;
      const fill = across - (strips - 1) * roll;
      const cuts = (strips - 1) * i.rooms + up(i.rooms / Math.max(1, down(roll / fill)));
      return { strips, cut, total: cuts * cut, fill, name };
    };
    const a = plan(l, w, 'along the length');
    const b = plan(w, l, 'across the width');
    const better =
      Math.abs(a.total - b.total) < 1e-9
        ? b.strips < a.strips
          ? b
          : a
        : b.total < a.total
          ? b
          : a;
    const p = i.direction === 'along' ? a : i.direction === 'across' ? b : better;
    const bought = p.total * roll;
    const floor = l * w * i.rooms;
    const sold = SOLD.show(bought, u);
    return {
      rollLength: M.m.show(p.total, u),
      bought: sold,
      seams: p.strips - 1,
      strips: p.strips,
      cut: M.m.show(p.cut, u),
      layout:
        p.strips === 1
          ? `One strip runs ${p.name}`
          : `Strips run ${p.name}; the last is ${lengthText(p.fill, u)} wide`,
      floor: M.area.show(floor, u),
      offcut: Math.max(0, (1 - floor / bought) * 100),
      cost: costOf(i.priceEach, sold),
    };
  },
  examples: [
    {
      title: '5 × 3.5 m room, one strip',
      inputs: { length: 5, width: 3.5, priceEach: 20 },
      outputs: { rollLength: 5.1, bought: 20.4, seams: 0, offcut: 14.2157, cost: 408 },
      tolerance: 0.0001,
    },
    {
      title: '18 × 15 ft room, 12 ft roll',
      inputs: { units: 'imperial', length: 18, width: 15, trim: 6 },
      outputs: { strips: 2, seams: 1, cut: 15.5, rollLength: 31, bought: 41.3333 },
      tolerance: 0.0001,
    },
    {
      title: 'Three rooms with a pattern repeat',
      inputs: { length: 6, width: 5, direction: 'along', repeat: 50, rooms: 3 },
      outputs: { cut: 6.5, rollLength: 26, bought: 104, floor: 90 },
    },
  ],
});
