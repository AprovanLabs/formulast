import { check, defineFormula, f } from 'formulast';
import {
  costOf,
  costOut,
  fits,
  measure,
  system,
  toBolt,
  toBuy,
  unitsInput,
} from '../_shared/units';
import { bestLayout, type Piece } from './layout';

const u = system();
const MOST = 150;

export default defineFormula({
  title: 'Fabric yardage',
  summary: 'Estimates how much fabric to buy by laying out rectangular pattern pieces on a bolt.',
  about:
    'Enter each pattern piece as the rectangle that encloses it, with its length running along the grain. The layout uses the first-fit decreasing height method: pieces are sorted longest first, and each goes into the first row across the fabric that has room, or starts a new row. The same inputs always give the same layout. It is a sound estimate and can use more fabric than the tightest possible arrangement, especially when curved pieces nest. With turning allowed, three fixed ways of turning pieces are tried and the shortest layout wins. Add seam allowance only if your measurements leave it out. Allow extra for matching prints and for shrinkage. Up to 150 pieces fit in one layout.',
  tags: [
    'yardage',
    'fabric',
    'cutting layout',
    'pattern pieces',
    'sewing',
    'how much fabric do i need',
    'how many yards of fabric',
  ],
  equation:
    'cut size = size + 2 × seam allowance\nlayout length = sum of row lengths, each set by its longest piece\nneeded = layout length × (1 + extra)\nto buy = needed rounded up to the purchase step\nuse = area of pieces ÷ (fabric width × layout length)',
  sources: [
    {
      title:
        'Coffman, Garey, Johnson, and Tarjan, Performance bounds for level-oriented two-dimensional packing algorithms (1980)',
      url: 'https://bibbase.org/network/publication/coffman-garey-johnson-tarjan-performanceboundsforlevelorientedtwodimensionalpackingalgorithms-1980',
    },
  ],
  inputs: {
    units: unitsInput(),
    pieces: f.table({
      label: 'Pattern pieces',
      help: 'Width runs across the bolt and length runs along it. For a piece cut on the fold, enter its full opened width.',
      min: 1,
      max: 40,
      columns: {
        name: f.optional(f.text({ label: 'Piece', maxLength: 40 })),
        width: u.len('Width', [0.5, 130], [1, 330]),
        length: u.len('Length', [0.5, 600], [1, 1500]),
        count: f.integer({ label: 'Count', min: 1, max: MOST, default: 1 }),
      },
    }),
    fabricWidth: u.width(),
    rotate: f.boolean({
      label: 'Allow turning pieces',
      default: false,
      help: 'Leave off for directional prints, nap, and pieces that must follow the grain.',
    }),
    extra: f.percent({
      label: 'Extra allowance',
      min: 0,
      max: 100,
      default: 10,
      help: 'Added to the layout length for straightening, shrinkage, and mistakes.',
    }),
    seam: u.len('Seam allowance to add', [0, 3, 0], [0, 8, 0], {
      advanced: true,
      help: 'Added to every edge of every piece. Leave at 0 when your sizes include it.',
    }),
    buyStep: u.buyStep(),
    price: u.price(),
  },
  outputs: {
    buy: u.boltOut('Fabric to buy'),
    needed: u.boltOut('Length needed with allowance'),
    layoutLength: u.lenOut('Layout length'),
    rows: f.integer({ label: 'Rows across the fabric' }),
    pieceCount: f.integer({ label: 'Pieces laid out' }),
    use: f.percent({ label: 'Share of the layout used' }),
    cost: costOut,
    layout: f.table({
      label: 'Layout',
      max: MOST,
      columns: {
        row: f.integer({ label: 'Row' }),
        piece: f.text({ label: 'Piece' }),
        across: u.lenOut('Across'),
        along: u.lenOut('Along'),
        fromLeft: u.lenOut('From left edge'),
        fromStart: u.lenOut('From start'),
        turned: f.optional(f.boolean({ label: 'Turned' })),
      },
    }),
  },
  compute: ({ units, pieces, fabricWidth, rotate, extra, seam, buyStep, price }) => {
    const all: Piece[] = [];
    let area = 0;
    pieces.forEach((p, i) => {
      const name = p.name?.trim() || `Piece ${i + 1}`;
      const w = p.width + 2 * seam;
      const h = p.length + 2 * seam;
      check(
        fits(w, fabricWidth) || (rotate && fits(h, fabricWidth)),
        `${name} is ${measure(w, units)} wide and does not fit across ${measure(fabricWidth, units)} of fabric. ${
          !rotate && fits(h, fabricWidth)
            ? 'Allow turning pieces or choose wider fabric.'
            : 'Split the piece or choose wider fabric.'
        }`,
        'pieces',
      );
      check(all.length + p.count <= MOST, `Lay out at most ${MOST} pieces at a time.`, 'pieces');
      for (let k = 0; k < p.count; k++) all.push({ name, w, h, turned: false, order: all.length });
      area += w * h * p.count;
    });
    const { placed, length, rows } = bestLayout(all, fabricWidth, rotate);
    const total = length * (1 + extra / 100);
    const buy = toBuy(total, units, buyStep);
    placed.sort((a, b) => a.row - b.row || a.x - b.x);
    return {
      buy,
      needed: toBolt(total, units),
      layoutLength: length,
      rows,
      pieceCount: all.length,
      use: Math.min(100, (100 * area) / (fabricWidth * length)),
      cost: costOf(price, buy),
      layout: placed.map((p) => ({
        row: p.row,
        piece: p.name,
        across: p.w,
        along: p.h,
        fromLeft: p.x,
        fromStart: p.y,
        turned: rotate ? p.turned : null,
      })),
    };
  },
  examples: [
    {
      title: 'Tote bag',
      inputs: {
        pieces: [
          { name: 'Body', width: 18, length: 17, count: 2 },
          { name: 'Pocket', width: 9, length: 8, count: 1 },
          { name: 'Strap', width: 4, length: 24, count: 2 },
        ],
        price: 12,
      },
      outputs: {
        buy: 1.0,
        needed: 0.9777777777777777,
        layoutLength: 32.0,
        rows: 2,
        pieceCount: 5,
        use: 62.21590909090909,
        cost: 12.0,
        layout: [
          { row: 1, piece: 'Strap', across: 4.0, along: 24.0, fromLeft: 0.0, fromStart: 0.0 },
          { row: 1, piece: 'Strap', across: 4.0, along: 24.0, fromLeft: 4.0, fromStart: 0.0 },
          { row: 1, piece: 'Body', across: 18.0, along: 17.0, fromLeft: 8.0, fromStart: 0.0 },
          { row: 1, piece: 'Body', across: 18.0, along: 17.0, fromLeft: 26.0, fromStart: 0.0 },
          { row: 2, piece: 'Pocket', across: 9.0, along: 8.0, fromLeft: 0.0, fromStart: 24.0 },
        ],
      },
    },
    {
      title: 'A-line skirt on 58 in fabric',
      inputs: {
        pieces: [
          { name: 'Front', width: 26, length: 26, count: 1 },
          { name: 'Back', width: 14, length: 26, count: 2 },
          { name: 'Waistband', width: 5, length: 32, count: 1 },
        ],
        fabricWidth: 58,
        seam: 0.625,
      },
      outputs: {
        buy: 1.875,
        needed: 1.8486111111111112,
        layoutLength: 60.5,
        rows: 2,
        pieceCount: 4,
        use: 50.769449985750924,
      },
    },
    {
      title: 'Cushion covers, pieces turned',
      inputs: {
        units: 'metric',
        pieces: [
          { name: 'Front', width: 50, length: 30, count: 3 },
          { name: 'Back', width: 50, length: 20, count: 6 },
        ],
        rotate: true,
        extra: 0,
      },
      outputs: {
        buy: 1.0,
        needed: 1.0,
        layoutLength: 100.0,
        rows: 2,
        pieceCount: 9,
        use: 93.75,
        layout: [
          {
            row: 1,
            piece: 'Front',
            across: 30.0,
            along: 50.0,
            fromLeft: 0.0,
            fromStart: 0.0,
            turned: true,
          },
          {
            row: 1,
            piece: 'Front',
            across: 30.0,
            along: 50.0,
            fromLeft: 30.0,
            fromStart: 0.0,
            turned: true,
          },
          {
            row: 1,
            piece: 'Front',
            across: 30.0,
            along: 50.0,
            fromLeft: 60.0,
            fromStart: 0.0,
            turned: true,
          },
          {
            row: 1,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 90.0,
            fromStart: 0.0,
            turned: true,
          },
          {
            row: 2,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 0.0,
            fromStart: 50.0,
            turned: true,
          },
          {
            row: 2,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 20.0,
            fromStart: 50.0,
            turned: true,
          },
          {
            row: 2,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 40.0,
            fromStart: 50.0,
            turned: true,
          },
          {
            row: 2,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 60.0,
            fromStart: 50.0,
            turned: true,
          },
          {
            row: 2,
            piece: 'Back',
            across: 20.0,
            along: 50.0,
            fromLeft: 80.0,
            fromStart: 50.0,
            turned: true,
          },
        ],
      },
    },
    {
      title: 'Wide piece that must turn',
      inputs: {
        pieces: [
          { name: 'Valance', width: 60, length: 15, count: 1 },
          { name: 'Tie', width: 3, length: 20, count: 2 },
        ],
        rotate: true,
      },
      outputs: {
        buy: 1.875,
        needed: 1.8333333333333333,
        layoutLength: 60.0,
        rows: 1,
        pieceCount: 3,
        use: 38.63636363636363,
        layout: [
          {
            row: 1,
            piece: 'Valance',
            across: 15.0,
            along: 60.0,
            fromLeft: 0.0,
            fromStart: 0.0,
            turned: true,
          },
          {
            row: 1,
            piece: 'Tie',
            across: 3.0,
            along: 20.0,
            fromLeft: 15.0,
            fromStart: 0.0,
            turned: false,
          },
          {
            row: 1,
            piece: 'Tie',
            across: 3.0,
            along: 20.0,
            fromLeft: 18.0,
            fromStart: 0.0,
            turned: false,
          },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { pieces: [{ name: 'Back', width: 50, length: 60 }] }, message: 'does not fit' },
    {
      inputs: {
        pieces: [
          { width: 5, length: 5, count: 100 },
          { width: 5, length: 5, count: 100 },
        ],
      },
      message: 'at most 150',
    },
  ],
});
