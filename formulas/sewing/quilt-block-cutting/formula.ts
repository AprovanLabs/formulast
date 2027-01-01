import { defineFormula, f } from 'formulast';
import {
  costOf,
  costOut,
  need,
  sizeText,
  stripLength,
  system,
  toBuy,
  unitsInput,
  up,
  upTo,
} from '../_shared/units';

const u = system();

type Cut = { piece: string; count: number; w: number; h: number };

export default defineFormula({
  title: 'Quilt block cutting',
  summary:
    'Gives cut sizes and piece counts for half-square triangles, flying geese, and hourglass units.',
  about:
    'Enter the finished size of one unit. The allowances come from the geometry of diagonal seams, rounded up to the next eighth of an inch or tenth of a centimeter. With a 1/4 in seam that gives the familiar 7/8 in for half-square triangles and 1 1/4 in for quarter-square triangles. Flying geese are twice as wide as they are tall. The no-waste method makes four geese at a time, and stitch and flip makes one. Pieces come in whole sets, so you may end up with a few spare units. Add trimming room if you like to cut oversize and square up. Fabric is estimated from strips cut across the width.',
  tags: [
    'half square triangles',
    'hst',
    'flying geese',
    'quarter square triangles',
    'hourglass block',
    'quilt math',
    'quilting',
    'what size to cut for hst',
  ],
  equation:
    'HST, 2 at a time: square = size + seam × (2 + √2)\nHST, 8 at a time: square = 2 × (size + seam × (2 + √2))\nhourglass: square = size + seam × (2 + 2√2)\nno-waste geese: large = width + seam × (2 + 2√2), small = height + seam × (2 + √2)\nstitch and flip: each side + 2 × seam\ntrim to = finished + 2 × seam',
  sources: [
    {
      title: 'Fernhart Labs, HST and flying geese cutting chart',
      url: 'https://fernhartlabs.com/guides/half-square-triangle-chart/',
    },
    {
      title: 'See My Quilt, Quilt Math: Cut Sizes for Squares, Triangles and Geese',
      url: 'https://seemyquilt.com/quilting-guides/quilt-math-cut-sizes',
    },
  ],
  inputs: {
    units: unitsInput(),
    method: f.choice({
      label: 'Unit and method',
      default: 'hst2',
      options: {
        hst2: 'Half-square triangles, 2 at a time',
        hst8: 'Half-square triangles, 8 at a time',
        hourglass: 'Quarter-square triangles (hourglass)',
        geese4: 'Flying geese, no waste, 4 at a time',
        geese1: 'Flying geese, stitch and flip',
      },
    }),
    size: u.len('Finished unit width', [0.5, 24], [1.5, 60], {
      help: 'The side of a square unit, or the long side of a flying goose, once sewn in.',
    }),
    count: f.integer({ label: 'Units needed', min: 1, max: 2000 }),
    trim: u.len('Extra for trimming', [0, 2, 0], [0, 5, 0], {
      when: { method: ['hst2', 'hst8', 'hourglass', 'geese4'] },
      help: 'Added once to each cut size, or twice for 8 at a time. With a 1/4 in seam, 1/8 in turns the 7/8 in allowance into 1 in.',
    }),
    seam: u.len('Seam allowance', [0.125, 1, 0.25], [0.3, 2.5, 0.6], { advanced: true }),
    fabricWidth: u.width(40, 100, { advanced: true }),
    buyStep: u.buyStep(),
    price: u.price(),
  },
  outputs: {
    cutSize: u.lenOut('Side of square to cut'),
    rectangle: f.optional(f.text({ label: 'Rectangle to cut' })),
    skySquare: f.optional(u.lenOut('Side of each background square')),
    made: f.integer({ label: 'Units made' }),
    spare: f.integer({ label: 'Spare units' }),
    sets: f.integer({ label: 'Sets to sew' }),
    trimWidth: u.lenOut('Unit width before sewing in'),
    trimHeight: u.lenOut('Unit height before sewing in'),
    fabricA: u.boltOut('First fabric to buy', { help: 'For flying geese, the goose fabric.' }),
    fabricB: u.boltOut('Second fabric to buy', {
      help: 'For flying geese, the background fabric.',
    }),
    cost: costOut,
    cuts: f.table({
      label: 'Cutting list',
      columns: {
        piece: f.text({ label: 'Piece' }),
        count: f.integer({ label: 'Count' }),
        cutWidth: u.lenOut('Width'),
        cutHeight: u.lenOut('Height'),
      },
    }),
  },
  headline: { method: { geese1: 'rectangle' } },
  compute: ({ units, method, size, count, trim, seam, fabricWidth, buyStep, price }) => {
    const step = units === 'imperial' ? 0.125 : 0.1;
    const half = upTo(seam * (2 + Math.SQRT2), step);
    const quarter = upTo(seam * (2 + 2 * Math.SQRT2), step);
    const sa = 2 * seam;
    const goose = method === 'geese4' || method === 'geese1';
    const h = goose ? size / 2 : size;
    const per = { hst2: 2, hst8: 8, hourglass: 2, geese4: 4, geese1: 1 }[method];
    const sets = up(count / per);
    const sq = (piece: string, n: number, side: number): Cut => ({
      piece,
      count: n,
      w: side,
      h: side,
    });
    let cuts: Cut[];
    if (method === 'geese4')
      cuts = [
        sq('Goose square', sets, size + quarter + trim),
        sq('Background square', 4 * sets, h + half + trim),
      ];
    else if (method === 'geese1')
      cuts = [
        { piece: 'Goose rectangle', count: sets, w: size + sa, h: h + sa },
        sq('Background square', 2 * sets, h + sa),
      ];
    else {
      const side =
        method === 'hst2'
          ? size + half + trim
          : method === 'hst8'
            ? 2 * (size + half + trim)
            : size + quarter + trim;
      cuts = [sq('First fabric square', sets, side), sq('Second fabric square', sets, side)];
    }
    const lengths = cuts.map((c) =>
      need(
        stripLength(c.count, c.w, c.h, fabricWidth),
        'A piece is wider than the fabric. Enter a wider fabric.',
        'fabricWidth',
      ),
    );
    const fabricA = toBuy(lengths[0], units, buyStep);
    const fabricB = toBuy(lengths[1], units, buyStep);
    return {
      cutSize: method === 'geese1' ? cuts[1].w : cuts[0].w,
      rectangle: method === 'geese1' ? sizeText(cuts[0].w, cuts[0].h, units) : null,
      skySquare: method === 'geese4' ? cuts[1].w : null,
      made: sets * per,
      spare: sets * per - count,
      sets,
      trimWidth: size + sa,
      trimHeight: h + sa,
      fabricA,
      fabricB,
      cost: costOf(price, fabricA + fabricB),
      cuts: cuts.map((c) => ({
        piece: c.piece,
        count: c.count,
        cutWidth: c.w,
        cutHeight: c.h,
      })),
    };
  },
  examples: [
    {
      title: 'Half-square triangles, two at a time',
      inputs: { method: 'hst2', size: 3, count: 24 },
      outputs: {
        made: 24,
        spare: 0,
        trimWidth: 3.5,
        trimHeight: 3.5,
        fabricA: 0.25,
        fabricB: 0.25,
        cuts: [
          { count: 12, cutWidth: 3.875, cutHeight: 3.875 },
          { count: 12, cutWidth: 3.875, cutHeight: 3.875 },
        ],
        cutSize: 3.875,
      },
    },
    {
      title: 'Eight at a time with trimming room',
      inputs: { method: 'hst8', size: 4, count: 30, trim: 0.125 },
      outputs: {
        made: 32,
        spare: 2,
        trimWidth: 4.5,
        trimHeight: 4.5,
        fabricA: 0.375,
        fabricB: 0.375,
        cuts: [
          { count: 4, cutWidth: 10.0, cutHeight: 10.0 },
          { count: 4, cutWidth: 10.0, cutHeight: 10.0 },
        ],
        cutSize: 10.0,
      },
    },
    {
      title: 'Hourglass units',
      inputs: { method: 'hourglass', size: 4, count: 12 },
      outputs: {
        made: 12,
        spare: 0,
        trimWidth: 4.5,
        trimHeight: 4.5,
        fabricA: 0.25,
        fabricB: 0.25,
        cuts: [
          { count: 6, cutWidth: 5.25, cutHeight: 5.25 },
          { count: 6, cutWidth: 5.25, cutHeight: 5.25 },
        ],
        cutSize: 5.25,
      },
    },
    {
      title: 'No-waste flying geese',
      inputs: { method: 'geese4', size: 6, count: 20 },
      outputs: {
        made: 20,
        spare: 0,
        trimWidth: 6.5,
        trimHeight: 3.5,
        fabricA: 0.25,
        fabricB: 0.25,
        cuts: [
          { count: 5, cutWidth: 7.25, cutHeight: 7.25 },
          { count: 20, cutWidth: 3.875, cutHeight: 3.875 },
        ],
        cutSize: 7.25,
      },
    },
    {
      title: 'Stitch-and-flip flying geese',
      inputs: { method: 'geese1', size: 4, count: 16 },
      outputs: {
        made: 16,
        spare: 0,
        trimWidth: 4.5,
        trimHeight: 2.5,
        fabricA: 0.125,
        fabricB: 0.25,
        cuts: [
          { count: 16, cutWidth: 4.5, cutHeight: 2.5 },
          { count: 32, cutWidth: 2.5, cutHeight: 2.5 },
        ],
        rectangle: '4 1/2 × 2 1/2 in',
      },
    },
    {
      title: 'Metric half-square triangles',
      inputs: { units: 'metric', method: 'hst2', size: 10, count: 20 },
      outputs: {
        made: 20,
        spare: 0,
        trimWidth: 11.2,
        trimHeight: 11.2,
        fabricA: 0.3,
        fabricB: 0.3,
        cuts: [
          { count: 10, cutWidth: 12.1, cutHeight: 12.1 },
          { count: 10, cutWidth: 12.1, cutHeight: 12.1 },
        ],
        cutSize: 12.1,
      },
    },
  ],
  refusals: [{ inputs: { method: 'hst8', size: 20, count: 8 }, message: 'wider than the fabric' }],
});
