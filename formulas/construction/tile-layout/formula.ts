import { check, defineFormula, f, plural } from 'formulast';
import {
  BAD,
  INCH,
  INK,
  num,
  out,
  type Pair,
  px,
  SOFT,
  size,
  svgDims,
  svgDoc,
  tidy,
  unitIn,
  unitsInput,
} from '../_shared/w3-spaces-plan';
import {
  type Axis,
  axis,
  best,
  CYCLE,
  candidates,
  FILL,
  fewestCuts,
  isSliver,
  lay,
  MOST,
  PATTERNS,
  type Phases,
  phases,
  pitch,
  rowsIn,
  score,
  settle,
  slack,
  strips,
  type Tile,
  wrap,
} from './tiles';

const L: Pair = ['cm', 'in'];
const len = (label: string, help?: string) => out(label, L, 2, help);
const manual = { mode: 'manual' };
const up = (x: number) => Math.ceil(x - 1e-9);

function draw(
  tiles: Tile[],
  w: number,
  h: number,
  gap: number,
  kind: (t: Tile) => keyof typeof FILL,
  unit: string,
) {
  const k = Math.min(720 / w, 560 / h);
  const [m, W, H] = [40, w * k, h * k];
  const paths = { whole: '', cut: '', sliver: '' };
  for (const t of tiles) {
    const [a, b] = [px(t.w * k), px(t.h * k)];
    paths[kind(t)] += `M${px(m + (t.x + gap) * k)} ${px(m + (t.y + gap) * k)}h${a}v${b}h-${a}z`;
  }
  let body = `<rect x="${m}" y="${m}" width="${px(W)}" height="${px(H)}" fill="#ffffff"/>`;
  for (const c of ['whole', 'cut', 'sliver'] as const)
    if (paths[c])
      body += `<path d="${paths[c]}" fill="${FILL[c]}" stroke="${c === 'sliver' ? BAD : SOFT}" stroke-width="0.6"/>`;
  body += `<rect x="${m}" y="${m}" width="${px(W)}" height="${px(H)}" fill="none" stroke="${INK}" stroke-width="2"/>`;
  body += svgDims(m, W, H, w, h, unit);
  return svgDoc(Math.max(W + 2 * m, 160), H + 2 * m, 'Tile layout', body);
}

const axes = (i: {
  units: 'metric' | 'us';
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  joint: number;
  gap: number;
  pattern: keyof typeof CYCLE;
}): [Axis, Axis] => {
  const unit = unitIn(i.units, L);
  return [
    axis(i.width - 2 * i.gap, i.tileWidth, i.joint, CYCLE[i.pattern], unit),
    axis(i.height - 2 * i.gap, i.tileHeight, i.joint, 1, unit),
  ];
};

/** Samples of the smallest piece over one pitch, keeping the sharp turns. */
function sweep(a: Axis, ph: Phases, chosen: number): number[] {
  const p = pitch(a);
  const xs = candidates(a, ph).concat([chosen]);
  for (let i = 0; i < 48; i++) xs.push((i * p) / 48);
  return xs;
}

export default defineFormula({
  title: 'Tile layout',
  summary: 'Finds where to start a tile layout to avoid thin cuts, draws it, and lists every cut.',
  about:
    'Plans a rectangular floor or wall in a straight grid or a staggered bond. "Avoid slivers" picks the offset that makes the smallest edge piece as large as possible, preferring a mirrored layout and then fewer cuts when tied. "Fewest cuts" picks the layout with the fewest cut pieces that keeps every piece above the sliver limit, searching both directions together, and falls back to avoiding slivers when none does. Avoiding slivers searches every offset exactly, one direction at a time: down the surface first, then across it for that number of rows. An offset is the distance from the left or top edge of the tiled area to the start of a tile in the first row. Each cut piece takes a whole tile unless you share tiles between identical strips. Differences under about 1 mm count as exact fits. Up to 1,000 pieces; diagonal and herringbone patterns are not covered.',
  tags: [
    'tile',
    'tiling',
    'tile cuts',
    'running bond',
    'backsplash',
    'where to start tiling',
    'how to avoid small tile cuts',
    'center tile layout',
    'renovation',
  ],
  equation:
    'pitch = tile size + grout joint\noffset = distance from the edge to the start of a tile, within one pitch\ntiles to buy = ceil((whole tiles + tiles used for cuts) × (1 + spare))',
  sources: [
    {
      title:
        'Ceramic Tile Education Foundation on ANSI A108.02 layout: centered, balanced, no small cuts',
      url: 'https://www.ceramictilefoundation.org/blog/tile-layout-centered-balanced-no-small-cuts',
    },
    {
      title: 'Ceramic Tile Education Foundation on offset limits for large tiles',
      url: 'https://www.ceramictilefoundation.org/blog/tile-patterns-require-balance',
    },
  ],
  layout: 'canvas',
  chart: {
    type: 'line',
    title: 'Smallest edge piece at each offset across',
    table: 'sweep',
    x: 'shift',
    y: ['across'],
    yRange: [0, 100],
    lines: [
      { y: 'limit', label: 'Sliver limit' },
      { x: 'startX', label: 'Chosen' },
    ],
  },
  inputs: {
    units: unitsInput('cm', 'in'),
    width: size('Surface width', L, 10, 3000, { help: 'Left to right on the drawing.' }),
    height: size('Surface depth or height', L, 10, 3000, { help: 'Top to bottom on the drawing.' }),
    tileWidth: size('Tile width', L, 2, 320, { help: 'Along the surface width.' }),
    tileHeight: size('Tile height', L, 2, 320, { help: 'Along the surface depth.' }),
    pattern: f.choice({ label: 'Pattern', options: PATTERNS, default: 'straight' }),
    mode: f.choice({
      label: 'Starting point',
      options: {
        avoid: 'Avoid slivers',
        fewest: 'Fewest cuts',
        corner: 'Whole tile in top left',
        manual: 'Set by hand',
      },
      default: 'avoid',
    }),
    offsetX: size('Offset across', L, 0, 400, {
      default: 0,
      when: manual,
      help: 'From the left edge to the start of a tile in the top row. Wraps around after one tile and joint.',
    }),
    offsetY: size('Offset down', L, 0, 400, {
      default: 0,
      when: manual,
      help: 'From the top edge to the start of a row. Wraps around after one tile and joint.',
    }),
    joint: size('Grout joint', L, 0, 3, { default: 0.3, us: { default: 0.125 } }),
    limit: f.percent({
      label: 'Sliver limit',
      min: 5,
      max: 75,
      default: 33,
      help: 'Cuts smaller than this share of the tile side count as slivers.',
    }),
    gap: size('Gap at the edges', L, 0, 5, {
      default: 0,
      advanced: true,
      help: 'Expansion gap left on all four sides.',
    }),
    spare: f.percent({ label: 'Spare tiles', min: 0, max: 50, default: 10, advanced: true }),
    perBox: f.optional(f.integer({ label: 'Tiles per box', min: 1, max: 1000, advanced: true })),
    share: f.boolean({
      label: 'Cut several identical strips from one tile',
      default: false,
      advanced: true,
      help: 'Applies to pieces cut in one direction only. Ignores the width of the saw cut.',
    }),
  },
  outputs: {
    tiles: f.integer({ label: 'Tiles to buy', help: 'Includes spare tiles.' }),
    whole: f.integer({ label: 'Whole tiles laid' }),
    cut: f.integer({ label: 'Cut pieces' }),
    slivers: f.integer({ label: 'Slivers' }),
    smallest: f.optional(f.percent({ label: 'Smallest cut, share of tile side', decimals: 0 })),
    startX: len('Offset across'),
    startY: len('Offset down'),
    balanced: f.boolean({ label: 'Mirrored both ways' }),
    optimal: f.optional(f.boolean({ label: 'Proven optimal' })),
    boxes: f.optional(f.integer({ label: 'Boxes' })),
    offcut: f.percent({ label: 'Tile area cut away', decimals: 1 }),
    advice: f.optional(f.text({ label: 'Note', maxLength: 400 })),
    cuts: f.table({
      label: 'Cut list',
      max: 60,
      columns: {
        width: len('Width'),
        height: len('Height'),
        count: f.integer({ label: 'Pieces' }),
        kind: f.text({ label: 'Kind' }),
      },
    }),
    pieces: f.hidden(
      f.table({
        label: 'Pieces',
        max: MOST,
        columns: {
          x: len('Left'),
          y: len('Top'),
          width: len('Width'),
          height: len('Height'),
          kind: f.choice({
            label: 'Kind',
            options: { whole: 'Whole', cut: 'Cut', sliver: 'Sliver' },
          }),
        },
      }),
    ),
    sweep: f.hidden(
      f.table({
        label: 'Offset sweep',
        max: 400,
        columns: {
          shift: len('Offset across'),
          across: f.percent({ label: 'Smallest piece', decimals: 1 }),
        },
      }),
    ),
    svg: f.code({ label: 'Drawing', syntax: 'svg', maxLength: 50000 }),
  },
  compute: (i) => {
    const [ax, ay] = axes(i);
    check(
      ax.span > slack(ax) && ay.span > slack(ay),
      'The edge gaps leave no room for tiles.',
      'gap',
    );
    check(
      i.joint <= Math.min(i.tileWidth, i.tileHeight) / 2 + slack(ax),
      'The grout joint can be at most half the shorter tile side.',
      'joint',
    );
    const most = (Math.ceil(ax.span / pitch(ax)) + 1) * (Math.ceil(ay.span / pitch(ay)) + 1);
    check(
      most <= MOST,
      `This layout could take up to ${most} pieces, and the limit is 1,000. Use larger tiles or plan a smaller area.`,
      'tileWidth',
    );
    const share = i.limit / 100;
    const cycle = CYCLE[i.pattern];
    const auto = i.mode === 'avoid' || i.mode === 'fewest';
    const goal = i.mode === 'fewest' ? 'fewest' : 'avoid';
    const py = phases(ay, 1, 1);
    const joint = goal === 'fewest' ? fewestCuts(ax, ay, cycle, share) : null;
    const oy = joint
      ? joint.oy
      : auto
        ? best(ay, py, goal, share * ay.tile).offset
        : i.mode === 'manual'
          ? settle(ay, py, i.offsetY)
          : 0;
    const ph = phases(ax, cycle, rowsIn(ay, oy));
    const ox = joint
      ? joint.ox
      : auto
        ? best(ax, ph, goal, share * ax.tile).offset
        : i.mode === 'manual'
          ? settle(ax, ph, i.offsetX)
          : 0;
    const [sx, sy] = [score(ax, ph, ox), score(ay, py, oy)];

    const tiles = lay(ax, ay, cycle, ox, oy);
    const kind = (t: Tile): keyof typeof FILL =>
      isSliver(t, ax, ay, share) ? 'sliver' : t.cutX || t.cutY ? 'cut' : 'whole';
    const groups: { t: Tile; count: number }[] = [];
    let [whole, slivers] = [0, 0];
    for (const t of tiles) {
      const k = kind(t);
      if (k === 'whole') {
        whole++;
        continue;
      }
      if (k === 'sliver') slivers++;
      const g = groups.find(
        (q) =>
          q.t.cutX === t.cutX &&
          q.t.cutY === t.cutY &&
          Math.abs(q.t.w - t.w) <= slack(ax) &&
          Math.abs(q.t.h - t.h) <= slack(ay),
      );
      if (g) g.count++;
      else groups.push({ t, count: 1 });
    }
    const list = groups.sort((a, b) => b.t.w * b.t.h - a.t.w * a.t.h || b.t.w - a.t.w);
    let used = whole;
    for (const { t, count } of list) {
      let per = 1;
      if (i.share && t.cutX !== t.cutY) per = t.cutX ? strips(ax, t.w) : strips(ay, t.h);
      used += Math.ceil(count / per);
    }
    const buy = up(used * (1 + i.spare / 100));
    const cut = tiles.length - whole;

    const notes: string[] = [];
    if (slivers)
      notes.push(
        auto
          ? `No offset keeps every cut above ${num(i.limit)}% of the tile.`
          : `${plural(slivers, 'piece is', 'pieces are')} below the sliver limit.`,
      );
    const inches = i.units === 'us' ? i.tileWidth : (i.tileWidth * 0.01) / INCH;
    if (i.pattern === 'half' && inches > 15.01)
      notes.push('For tiles longer than 15 in (38 cm), a one-third offset is usually advised.');

    const at = [...sweep(ax, ph, ox), pitch(ax)].sort((u, v) => u - v);
    const rows = at
      .filter((v, n) => n === 0 || v - at[n - 1] > pitch(ax) * 1e-6)
      .map((v) => ({
        shift: tidy(v),
        across: (score(ax, ph, wrap(v, ax)).least / ax.tile) * 100,
      }));
    const laid = tiles.reduce((t, q) => t + q.w * q.h, 0);

    return {
      tiles: buy,
      whole,
      cut,
      slivers,
      smallest: cut ? Math.min(sx.least / ax.tile, sy.least / ay.tile) * 100 : null,
      startX: tidy(ox),
      startY: tidy(oy),
      balanced: sx.balanced && sy.balanced,
      optimal: auto ? true : null,
      boxes: i.perBox === null ? null : Math.ceil(buy / i.perBox),
      advice: notes.length ? notes.join(' ') : null,
      cuts: list.map(({ t, count }) => ({
        width: tidy(t.w),
        height: tidy(t.h),
        count,
        kind: `${kind(t) === 'sliver' ? 'Sliver, ' : ''}${t.cutX && t.cutY ? 'corner' : 'edge'}`.replace(
          /^./,
          (c) => c.toUpperCase(),
        ),
      })),
      pieces: tiles.map((t) => ({
        x: tidy(t.x + i.gap),
        y: tidy(t.y + i.gap),
        width: tidy(t.w),
        height: tidy(t.h),
        kind: kind(t),
      })),
      sweep: rows,
      offcut: Math.max(0, (1 - laid / (used * ax.tile * ay.tile)) * 100),
      svg: draw(tiles, i.width, i.height, i.gap, kind, unitIn(i.units, L)),
    };
  },
  checks: {
    'Counts add up': (o) =>
      o.whole + o.cut === o.pieces.length && o.cuts.reduce((t, c) => t + c.count, 0) === o.cut,
    'Pieces stay on the surface': (o, i) => {
      const [ax, ay] = axes(i);
      return o.pieces.every(
        (p) =>
          p.x >= i.gap - 1e-6 &&
          p.y >= i.gap - 1e-6 &&
          p.x + p.width <= i.gap + ax.span + 1e-6 &&
          p.y + p.height <= i.gap + ay.span + 1e-6,
      );
    },
    'No sampled offset gives a wider smallest cut': (o, i) => {
      if (i.mode !== 'avoid') return true;
      const [ax, ay] = axes(i);
      const ph = phases(ax, CYCLE[i.pattern], rowsIn(ay, o.startY));
      const x = (score(ax, ph, o.startX).least / ax.tile) * 100;
      const py = phases(ay, 1, 1);
      const y = score(ay, py, o.startY).least;
      for (let n = 0; n < 40; n++)
        if (score(ay, py, wrap((n * pitch(ay)) / 40, ay)).least > y + slack(ay) + 1e-4 * ay.tile)
          return false;
      const e = (slack(ax) / ax.tile) * 100 + 1e-3;
      return o.sweep.every((r) => r.across <= x + e);
    },
    'Enough tiles': (o, i) => i.share || o.tiles >= o.pieces.length,
  },
  probes: [
    { width: 300, height: 300, tileWidth: 10, tileHeight: 10, pattern: 'quarter' },
    { width: 300, height: 300, tileWidth: 10, tileHeight: 10, pattern: 'quarter', mode: 'fewest' },
    { width: 1500, height: 10, tileWidth: 3.2, tileHeight: 20, pattern: 'third' },
    { width: 20, height: 20, tileWidth: 100, tileHeight: 60, pattern: 'half' },
  ],
  examples: [
    {
      title: 'Kitchen wall, 30 × 15 cm',
      inputs: {
        width: 250,
        height: 170,
        tileWidth: 30,
        tileHeight: 15,
        pattern: 'half',
        perBox: 11,
      },
      // Across: 7 whole tiles and cuts of 11.225 and 26.375. Down: 10 whole and two of 8.35.
      outputs: {
        whole: 70,
        cut: 38,
        tiles: 119,
        boxes: 11,
        slivers: 0,
        smallest: 37.4166667,
        startY: 8.65,
        optimal: true,
      },
    },
    {
      title: 'Exact fit with no joints',
      inputs: { units: 'us', width: 120, height: 96, tileWidth: 12, tileHeight: 12, joint: 0 },
      outputs: { whole: 80, cut: 0, tiles: 88, smallest: null, startX: 0, startY: 0 },
    },
    {
      title: 'Balanced cuts on a 100 in wall',
      inputs: {
        units: 'us',
        width: 100,
        height: 48,
        tileWidth: 12,
        tileHeight: 12,
        joint: 0,
        spare: 0,
      },
      outputs: {
        whole: 28,
        cut: 8,
        tiles: 36,
        startX: 8,
        startY: 0,
        balanced: true,
        cuts: [{ width: 8, height: 12, count: 8 }],
      },
    },
    {
      title: 'Fewest cuts on a 105 cm strip',
      inputs: {
        width: 105,
        height: 30,
        tileWidth: 30,
        tileHeight: 30,
        joint: 0,
        mode: 'fewest',
        spare: 0,
      },
      outputs: { whole: 3, cut: 1, startX: 0, cuts: [{ width: 15, height: 30, count: 1 }] },
    },
    {
      title: 'Subway backsplash set by hand',
      inputs: {
        units: 'us',
        width: 61,
        height: 18,
        tileWidth: 6,
        tileHeight: 3,
        joint: 0,
        pattern: 'half',
        mode: 'manual',
        offsetX: 0,
        offsetY: 0,
        spare: 0,
        share: true,
      },
      outputs: { whole: 57, cut: 9, slivers: 3, tiles: 63, optimal: null },
    },
    {
      title: 'Starting from the corner',
      inputs: {
        width: 251,
        height: 211,
        tileWidth: 50,
        tileHeight: 50,
        joint: 0,
        gap: 0.5,
        mode: 'corner',
        spare: 0,
      },
      outputs: { whole: 20, cut: 5, slivers: 5, startX: 0, startY: 0 },
    },
  ],
  refusals: [
    {
      inputs: { width: 1000, height: 1000, tileWidth: 10, tileHeight: 10 },
      message: 'limit is 1,000',
    },
    {
      inputs: { width: 100, height: 100, tileWidth: 4, tileHeight: 4, joint: 3 },
      message: 'at most half',
    },
  ],
});
