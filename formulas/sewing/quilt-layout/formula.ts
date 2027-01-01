import { check, defineFormula, f } from 'formulast';
import {
  down,
  fits,
  joinedStrips,
  stripLength,
  system,
  toBuy,
  unitsInput,
  up,
} from '../_shared/units';

const u = system();
const MOST = 60;

export default defineFormula({
  title: 'Quilt layout',
  summary: 'Finds how many blocks fit a target quilt size and lists the sashing and border cuts.',
  about:
    'Enter the size you are aiming for and the finished size of one block. The layout picks the whole number of blocks across and down that comes closest to the target, or stays within it, or covers it. All sizes you enter are finished sizes, and cut sizes add a seam allowance on every edge. With cornerstones, every sashing strip is one block long. Without them, short strips separate blocks in a row and long strips run between rows. Borders are butted: the sides go on first, then the top and bottom span the full width. Fabric estimates assume strips cut across the fabric and joined end to end. Measure your sewn top before cutting borders.',
  tags: [
    'quilt layout',
    'quilt size',
    'sashing',
    'quilt border',
    'cornerstones',
    'quilting',
    'how many blocks for a quilt',
  ],
  equation:
    'center = blocks × block + sashing strips × sashing\nquilt = center + 2 × border\ncut size = finished size + 2 × seam allowance\nside border = center length + 2 × seam\ntop border = center width + 2 × border + 2 × seam',
  sources: [
    {
      title: 'Cozy Stitchery, Quilt Sashing and Border Calculator',
      url: 'https://cozystitchery.com/calculators/sashing-and-borders/',
    },
    {
      title: 'Craftsy, A Quilter’s Cheat Sheet for Measuring',
      url: 'https://www.craftsy.com/post/formulas-borders-backs-bindings',
    },
  ],
  inputs: {
    units: unitsInput(),
    width: u.len('Target width', [6, 200], [15, 500]),
    length: u.len('Target length', [6, 200], [15, 500]),
    block: u.len('Finished block size', [1, 60], [2.5, 150], {
      help: 'The side of one square block once sewn in, without seam allowances.',
    }),
    sashing: u.len('Finished sashing width', [0, 20, 2], [0, 50, 5], {
      help: 'Enter 0 for no sashing.',
    }),
    border: u.len('Finished border width', [0, 30, 4], [0, 75, 10], {
      help: 'Enter 0 for no border.',
    }),
    style: f.choice({
      label: 'Sashing style',
      default: 'between',
      options: {
        between: 'Between blocks',
        betweenStones: 'Between blocks, with cornerstones',
        framed: 'Around every block',
        framedStones: 'Around every block, with cornerstones',
      },
    }),
    fit: f.choice({
      label: 'Fit to target',
      default: 'closest',
      options: {
        closest: 'Closest size',
        within: 'No larger than target',
        cover: 'At least the target',
      },
    }),
    seam: u.len('Seam allowance', [0.125, 1, 0.25], [0.3, 2.5, 0.6], { advanced: true }),
    fabricWidth: u.width(40, 100, { advanced: true }),
    buyStep: u.buyStep(),
  },
  outputs: {
    blocks: f.integer({ label: 'Blocks' }),
    columns: f.integer({ label: 'Blocks across' }),
    rows: f.integer({ label: 'Blocks down' }),
    quiltWidth: u.lenOut('Finished quilt width'),
    quiltLength: u.lenOut('Finished quilt length'),
    widthOff: u.lenOut('Width compared with target', { help: 'Negative means smaller.' }),
    lengthOff: u.lenOut('Length compared with target', { help: 'Negative means smaller.' }),
    centerWidth: u.lenOut('Width inside the border'),
    centerLength: u.lenOut('Length inside the border'),
    sashingUsed: f.optional(u.lenOut('Sashing width used')),
    outerSashing: f.optional(f.boolean({ label: 'Sashing around the outside' })),
    stones: f.optional(f.integer({ label: 'Cornerstones' })),
    sashingFabric: f.optional(u.boltOut('Sashing fabric to buy')),
    stoneFabric: f.optional(u.boltOut('Cornerstone fabric to buy')),
    borderFabric: f.optional(u.boltOut('Border fabric to buy')),
    cuts: f.table({
      label: 'Cutting list',
      columns: {
        piece: f.text({ label: 'Piece' }),
        count: f.integer({ label: 'Count' }),
        cutWidth: u.lenOut('Cut width'),
        cutLength: u.lenOut('Cut length'),
      },
    }),
  },
  compute: (i) => {
    const { units, block: b, sashing: s, border, seam, fabricWidth: fw, buyStep } = i;
    const framed = s > 0 && i.style.startsWith('framed');
    const stoned = s > 0 && i.style.endsWith('Stones');
    const add = framed ? 1 : -1;
    const span = (n: number) => n * b + (n + add) * s;
    const count = (target: number, field: string) => {
      const raw = (target - 2 * border - add * s) / (b + s);
      let n: number;
      if (i.fit === 'within') n = down(raw);
      else if (i.fit === 'cover') n = Math.max(1, up(raw));
      else {
        const lo = Math.max(1, down(raw));
        const hi = lo + 1;
        const off = (m: number) => Math.abs(span(m) + 2 * border - target);
        n = fits(off(lo), off(hi)) ? lo : hi;
      }
      check(
        n >= 1,
        'Not even one block fits inside the target with this border and sashing.',
        field,
      );
      check(
        n <= MOST,
        `That takes more than ${MOST} blocks in one direction. Use larger blocks.`,
        'block',
      );
      return n;
    };
    const c = count(i.width, 'width');
    const r = count(i.length, 'length');
    const cw = span(c);
    const cl = span(r);
    const sa = 2 * seam;
    const cuts: { piece: string; count: number; cutWidth: number; cutLength: number }[] = [
      { piece: 'Block', count: c * r, cutWidth: b + sa, cutLength: b + sa },
    ];
    const buy = (x: number) => (x > 0 ? toBuy(x, units, buyStep) : null);
    const joined = (total: number, wide: number) => {
      check(
        fits(wide, fw),
        'A strip is wider than the fabric. Enter a wider fabric.',
        'fabricWidth',
      );
      return joinedStrips(total, fw, seam) * wide;
    };
    const grid = (n: number, w: number, h: number) =>
      stripLength(n, w, h, fw) ?? joined(n * Math.max(w, h), Math.min(w, h));

    let sashLen = 0;
    let stones = 0;
    let stoneLen = 0;
    if (s > 0) {
      const sw = s + sa;
      const short = b + sa;
      const vertical = (c + add) * r;
      const horizontal = (r + add) * c;
      if (stoned) {
        const n = vertical + horizontal;
        if (n > 0) cuts.push({ piece: 'Sashing strip', count: n, cutWidth: sw, cutLength: short });
        sashLen = grid(n, sw, short);
        stones = (c + add) * (r + add);
        if (stones > 0) {
          cuts.push({ piece: 'Cornerstone', count: stones, cutWidth: sw, cutLength: sw });
          stoneLen = grid(stones, sw, sw);
        }
      } else {
        if (vertical > 0) {
          cuts.push({ piece: 'Short sashing', count: vertical, cutWidth: sw, cutLength: short });
          sashLen += grid(vertical, sw, short);
        }
        const long = r + add;
        if (long > 0) {
          cuts.push({ piece: 'Long sashing', count: long, cutWidth: sw, cutLength: cw + sa });
          sashLen += joined(long * (cw + sa), sw);
        }
      }
    }
    let borderLen = 0;
    if (border > 0) {
      const bw = border + sa;
      const side = cl + sa;
      const top = cw + 2 * border + sa;
      cuts.push({ piece: 'Side border', count: 2, cutWidth: bw, cutLength: side });
      cuts.push({ piece: 'Top and bottom border', count: 2, cutWidth: bw, cutLength: top });
      borderLen = joined(2 * (side + top), bw);
    }
    const qw = cw + 2 * border;
    const ql = cl + 2 * border;
    return {
      blocks: c * r,
      columns: c,
      rows: r,
      quiltWidth: qw,
      quiltLength: ql,
      widthOff: qw - i.width,
      lengthOff: ql - i.length,
      centerWidth: cw,
      centerLength: cl,
      sashingUsed: s > 0 ? s : null,
      outerSashing: s > 0 ? framed : null,
      stones: stones > 0 ? stones : null,
      sashingFabric: buy(sashLen),
      stoneFabric: buy(stoneLen),
      borderFabric: buy(borderLen),
      cuts,
    };
  },
  examples: [
    {
      title: 'Throw with sashing and border',
      inputs: { width: 56, length: 68, block: 10, style: 'betweenStones' },
      outputs: {
        blocks: 20,
        columns: 4,
        rows: 5,
        quiltWidth: 54.0,
        quiltLength: 66.0,
        widthOff: -2.0,
        lengthOff: -2.0,
        stones: 12,
        stoneFabric: 0.125,
        sashingFabric: 0.625,
        borderFabric: 0.75,
        cuts: [
          { piece: 'Block', count: 20, cutWidth: 10.5, cutLength: 10.5 },
          { piece: 'Sashing strip', count: 31, cutWidth: 2.5, cutLength: 10.5 },
          { piece: 'Cornerstone', count: 12, cutWidth: 2.5, cutLength: 2.5 },
          { piece: 'Side border', count: 2, cutWidth: 4.5, cutLength: 58.5 },
          { piece: 'Top and bottom border', count: 2, cutWidth: 4.5, cutLength: 54.5 },
        ],
      },
    },
    {
      title: 'Framed blocks with cornerstones',
      inputs: { width: 80, length: 94, block: 12, style: 'framedStones', border: 3 },
      outputs: {
        blocks: 30,
        columns: 5,
        rows: 6,
        quiltWidth: 78.0,
        quiltLength: 92.0,
        widthOff: -2.0,
        lengthOff: -2.0,
        stones: 42,
        stoneFabric: 0.25,
        sashingFabric: 1.75,
        borderFabric: 0.875,
        cuts: [
          { piece: 'Block', count: 30, cutWidth: 12.5, cutLength: 12.5 },
          { piece: 'Sashing strip', count: 71, cutWidth: 2.5, cutLength: 12.5 },
          { piece: 'Cornerstone', count: 42, cutWidth: 2.5, cutLength: 2.5 },
          { piece: 'Side border', count: 2, cutWidth: 3.5, cutLength: 86.5 },
          { piece: 'Top and bottom border', count: 2, cutWidth: 3.5, cutLength: 78.5 },
        ],
      },
    },
    {
      title: 'Baby quilt, no sashing',
      inputs: { width: 36, length: 48, block: 6, sashing: 0, border: 3, fit: 'within' },
      outputs: {
        blocks: 35,
        columns: 5,
        rows: 7,
        quiltWidth: 36.0,
        quiltLength: 48.0,
        widthOff: 0.0,
        lengthOff: 0.0,
        borderFabric: 0.5,
        cuts: [
          { piece: 'Block', count: 35, cutWidth: 6.5, cutLength: 6.5 },
          { piece: 'Side border', count: 2, cutWidth: 3.5, cutLength: 42.5 },
          { piece: 'Top and bottom border', count: 2, cutWidth: 3.5, cutLength: 36.5 },
        ],
      },
    },
    {
      title: 'Bed quilt in centimeters',
      inputs: { units: 'metric', width: 230, length: 250, block: 30, fit: 'cover' },
      outputs: {
        blocks: 49,
        columns: 7,
        rows: 7,
        quiltWidth: 260.0,
        quiltLength: 260.0,
        widthOff: 30.0,
        lengthOff: 10.0,
        sashingFabric: 1.8,
        borderFabric: 1.3,
        cuts: [
          { piece: 'Block', count: 49, cutWidth: 31.2, cutLength: 31.2 },
          { piece: 'Short sashing', count: 42, cutWidth: 6.2, cutLength: 31.2 },
          { piece: 'Long sashing', count: 6, cutWidth: 6.2, cutLength: 241.2 },
          { piece: 'Side border', count: 2, cutWidth: 11.2, cutLength: 241.2 },
          { piece: 'Top and bottom border', count: 2, cutWidth: 11.2, cutLength: 261.2 },
        ],
      },
    },
    {
      title: 'Framed sashing without cornerstones',
      inputs: { width: 50, length: 60, block: 9, style: 'framed', border: 0 },
      outputs: {
        blocks: 20,
        columns: 4,
        rows: 5,
        quiltWidth: 46.0,
        quiltLength: 57.0,
        widthOff: -4.0,
        lengthOff: -3.0,
        sashingFabric: 1.125,
        cuts: [
          { piece: 'Block', count: 20, cutWidth: 9.5, cutLength: 9.5 },
          { piece: 'Short sashing', count: 25, cutWidth: 2.5, cutLength: 9.5 },
          { piece: 'Long sashing', count: 6, cutWidth: 2.5, cutLength: 46.5 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { width: 10, length: 40, block: 12, fit: 'within' }, message: 'Not even one block' },
    { inputs: { width: 200, length: 200, block: 1, sashing: 0 }, message: 'more than 60' },
  ],
});
