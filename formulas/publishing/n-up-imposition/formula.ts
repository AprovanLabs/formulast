import { check, defineFormula, f } from 'formulast';
import { length, lengthOut, unitsInput, up } from '../_shared/press';
import { bestLayout, extent } from './layout';

export default defineFormula({
  title: 'N-up imposition',
  summary: 'Finds how many copies of a piece fit on a press sheet and how many sheets a run needs.',
  about:
    'Lays out business cards, flyers, postcards, or labels on a larger sheet. Each piece takes its trim size plus bleed on every side, so neighboring pieces sit two bleeds apart for a double cut. Set bleed to zero for a single shared cut. The margin is kept clear on all four edges, and the gripper adds more along the top edge. Keeping one orientation holds the paper grain the same way on every piece. A mixed layout adds one turned block in the leftover strip, which can be cut on a guillotine.',
  tags: [
    'imposition',
    'step and repeat',
    'how many up',
    'gang run',
    'press sheet',
    'business cards per sheet',
    'how many fit on a sheet',
    'print layout',
  ],
  equation:
    'cell = trim + 2 × bleed\nacross = ⌊(usable width + gutter) ÷ (cell width + gutter)⌋\nsheets = ⌈quantity ÷ pieces per sheet⌉\nsheets to pull = ⌈sheets × (1 + spoilage)⌉ + makeready sheets',
  inputs: {
    units: unitsInput(),
    pieceWidth: length('Piece width', [0.25, 100], [5, 2500]),
    pieceHeight: length('Piece height', [0.25, 100], [5, 2500]),
    sheetWidth: length('Sheet width', [1, 120, 13], [25, 3000, 320]),
    sheetHeight: length('Sheet height', [1, 120, 19], [25, 3000, 450]),
    quantity: f.integer({ label: 'Pieces needed', min: 1, max: 10_000_000, default: 1000 }),
    bleed: length('Bleed per side', [0, 2, 0.125], [0, 50, 3]),
    orientation: f.choice({
      label: 'Orientation',
      default: 'turn',
      options: {
        turn: 'Best single direction',
        fixed: 'Keep as entered',
        mixed: 'Allow a mixed layout',
      },
    }),
    margin: length('Sheet margin per edge', [0, 10, 0.25], [0, 250, 5]),
    gutter: length('Extra gutter between pieces', [0, 10, 0], [0, 250, 0], {
      advanced: true,
      help: 'Space beyond the bleed, for crop marks or die cutting.',
    }),
    gripper: length('Extra gripper allowance', [0, 10, 0], [0, 250, 0], {
      advanced: true,
      help: 'Added to the margin along the top edge.',
    }),
    spoilage: f.percent({ label: 'Spoilage', min: 0, max: 100, default: 0, advanced: true }),
    makeready: f.integer({
      label: 'Makeready sheets',
      min: 0,
      max: 100000,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    perSheet: f.integer({ label: 'Pieces per sheet', unit: 'up' }),
    sheets: f.integer({ label: 'Sheets for the run' }),
    pull: f.optional(f.integer({ label: 'Sheets with spoilage and makeready' })),
    overrun: f.integer({ label: 'Extra pieces from the last sheet' }),
    arrangement: f.text({ label: 'Layout' }),
    used: f.percent({ label: 'Sheet used by trimmed pieces', decimals: 1 }),
    blockWidth: lengthOut('Layout width with bleed', 3),
    blockHeight: lengthOut('Layout height with bleed', 3),
  },
  compute: (i) => {
    const W = i.sheetWidth - 2 * i.margin;
    const H = i.sheetHeight - 2 * i.margin - i.gripper;
    check(W > 0 && H > 0, 'The margins leave no room on the sheet.', 'margin');
    const l = bestLayout(
      W,
      H,
      i.pieceWidth + 2 * i.bleed,
      i.pieceHeight + 2 * i.bleed,
      i.gutter,
      i.orientation,
    );
    check(
      l.count > 0,
      'The piece with its bleed doesn’t fit inside the sheet margins.',
      'pieceWidth',
    );
    const sheets = up(i.quantity / l.count);
    const pull = up(sheets * (1 + i.spoilage / 100)) + i.makeready;
    const e = extent(l, i.gutter);
    return {
      perSheet: l.count,
      sheets,
      pull: pull > sheets ? pull : null,
      overrun: sheets * l.count - i.quantity,
      arrangement: l.blocks
        .map((b) => `${b.cols} across × ${b.rows} down${b.turned ? ', turned' : ''}`)
        .join('; plus '),
      used: ((l.count * i.pieceWidth * i.pieceHeight) / (i.sheetWidth * i.sheetHeight)) * 100,
      blockWidth: e.w,
      blockHeight: e.h,
    };
  },
  examples: [
    {
      title: 'Business cards on 13 × 19 in',
      inputs: { pieceWidth: 3.5, pieceHeight: 2 },
      outputs: {
        perSheet: 24,
        sheets: 42,
        overrun: 8,
        arrangement: '3 across × 8 down',
        blockWidth: 11.25,
        blockHeight: 18,
        used: 68.016194,
      },
    },
    {
      title: 'Turned postcards on 12 × 18 in',
      inputs: {
        pieceWidth: 7,
        pieceHeight: 3,
        sheetWidth: 12,
        sheetHeight: 18,
        quantity: 500,
        spoilage: 5,
        makeready: 10,
      },
      outputs: { perSheet: 6, sheets: 84, pull: 99, arrangement: '3 across × 2 down, turned' },
    },
    {
      title: 'Mixed layout cutting 20 × 26 in stock',
      inputs: {
        pieceWidth: 5,
        pieceHeight: 7,
        sheetWidth: 20,
        sheetHeight: 26,
        bleed: 0,
        margin: 0,
        orientation: 'mixed',
      },
      outputs: { perSheet: 14 },
    },
    {
      title: 'Grain held one way',
      inputs: {
        pieceWidth: 7,
        pieceHeight: 5,
        sheetWidth: 20,
        sheetHeight: 26,
        bleed: 0,
        margin: 0,
        orientation: 'fixed',
      },
      outputs: { perSheet: 10, arrangement: '2 across × 5 down' },
    },
    {
      title: '85 × 55 mm cards on SRA3 with gutter',
      inputs: { units: 'metric', pieceWidth: 85, pieceHeight: 55, gutter: 4, quantity: 250 },
      outputs: { perSheet: 18, sheets: 14, arrangement: '3 across × 6 down', blockHeight: 386 },
    },
  ],
  refusals: [{ inputs: { pieceWidth: 20, pieceHeight: 20 }, message: 'fit' }],
});
