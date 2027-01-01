import { defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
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
  waste,
} from '../_shared/units';

export default defineFormula({
  title: 'Deck boards',
  summary: 'Estimates decking boards, joists, and screws for a rectangular deck.',
  about:
    'Boards run along the length of the deck and joists run across it. The number of rows comes from the board width plus the gap. When a row is longer than one board, each row takes whole boards and offcuts are not reused; for short rows, several pieces are cut from one board. Use the actual board width, such as 5.5 in for a 6 in board. Composite decking often needs closer joists than wood.',
  tags: [
    'deck',
    'decking',
    'deck boards',
    'joists',
    'deck screws',
    'composite decking',
    'patio',
    'outdoor',
    'how many deck boards do i need',
  ],
  equation:
    'rows = ceil((width + gap) ÷ (board width + gap))\njoists = ceil(length ÷ joist spacing) + 1\nscrews = rows × joists × screws per crossing',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    length: dim('Deck length along the boards', 'm', 'ft', 0.3, 1000),
    width: dim('Deck width across the boards', 'm', 'ft', 0.3, 1000),
    boardLength: sized('Board length', 'm', 'ft', 3.6, 12, 0.3, 100),
    boardWidth: sized('Board width', 'mm', 'in', 140, 5.5, 0.5, 1000),
    gap: sized('Gap between boards', 'mm', 'in', 5, 0.125, 0, 200),
    spacing: sized('Maximum joist spacing', 'mm', 'in', 400, 16, 4, 3000),
    extra: waste(10),
    perCrossing: f.integer({
      label: 'Screws per board per joist',
      min: 0,
      max: 10,
      default: 2,
      advanced: true,
    }),
    priceEach: price('Price per board'),
  },
  outputs: {
    boards: f.integer({ label: 'Deck boards' }),
    rows: f.integer({ label: 'Rows of boards' }),
    joists: f.integer({ label: 'Joists' }),
    joistSpacing: f.text({ label: 'Actual joist spacing' }),
    screws: f.integer({ label: 'Screws' }),
    ...areaOut,
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const L = s.long(i.length);
    const W = s.long(i.width);
    const bl = s.long(s.pick(i.boardLength, 3.6, 12));
    const bw = s.small(s.pick(i.boardWidth, 140, 5.5));
    const gap = s.small(s.pick(i.gap, 5, 0.125));
    const rows = up((W + gap) / (bw + gap));
    const net = L > bl * (1 + 1e-9) ? rows * up(L / bl) : up(rows / down(bl / L));
    const boards = up(net * (1 + i.extra / 100));
    const bays = up(L / s.small(s.pick(i.spacing, 400, 16)));
    return {
      boards,
      rows,
      joists: bays + 1,
      joistSpacing: lengthText(L / bays, i.units, true),
      screws: rows * (bays + 1) * i.perCrossing,
      ...areas(L * W),
      cost: costOf(i.priceEach, boards),
    };
  },
  examples: [
    {
      title: '4.8 × 3.6 m deck',
      inputs: { length: 4.8, width: 3.6 },
      outputs: { rows: 25, boards: 55, joists: 13, screws: 650, areaM2: 17.28 },
    },
    {
      title: '16 × 12 ft deck with 16 ft boards',
      inputs: { units: 'imperial', length: 16, width: 12, boardLength: 16 },
      outputs: { rows: 26, boards: 29, joists: 13, joistSpacing: '16″', screws: 676 },
    },
    {
      title: 'Short landing',
      inputs: { length: 1.2, width: 1, extra: 0 },
      outputs: { rows: 7, boards: 3, joists: 4 },
    },
  ],
});
