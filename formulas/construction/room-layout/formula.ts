import { check, defineFormula, f } from 'formulast';
import {
  BAD,
  distinct,
  fit,
  INK,
  num,
  out,
  type Pair,
  px,
  SOFT,
  size,
  svgDoc,
  svgText,
  tidy,
  unitIn,
  unitsInput,
} from '../_shared/w3-spaces-plan';
import {
  DOORS,
  type Door,
  doorName,
  FACING,
  type Facing,
  type Item,
  inspect,
  MOST,
  MOST_DOORS,
  needs,
  onWall,
  type Report,
  rectOf,
  SIDES,
  say,
  swingPath,
  swings,
  WALLS,
  wallLength,
  zone,
} from './room';

const L: Pair = ['m', 'ft'];
const A: Pair = ['m²', 'ft²'];
const len = (label: string) => out(label, L);
const it = (name: string, width: number, depth: number, x: number, y: number, clearance = 0) => ({
  name,
  width,
  depth,
  x,
  y,
  clearance,
  facing: 'bottom' as Facing,
});
const on = (facing: Facing, t: ReturnType<typeof it>) => ({ ...t, facing });
const KINDS = {
  outside: 'Outside room',
  overlap: 'Overlap',
  clearance: 'Clearance',
  door: 'Blocked door',
  unreachable: 'No way through',
} as const;

function draw(W: number, H: number, items: Item[], doors: Door[], r: Report, unit: string) {
  const m = 40;
  const k = Math.min(720 / W, 560 / H);
  const X = (v: number) => m + v * k;
  const box = (b: { x: number; y: number; w: number; h: number }, style: string) =>
    `<rect x="${px(X(b.x))}" y="${px(X(b.y))}" width="${px(b.w * k)}" height="${px(b.h * k)}" ${style}/>`;
  const bad = new Set(r.issues.flatMap((q) => [q.item, q.kind === 'overlap' ? q.other : -1]));
  let body = `<defs><clipPath id="room">${box({ x: 0, y: 0, w: W, h: H }, '')}</clipPath></defs>`;
  body += '<g clip-path="url(#room)">';
  for (const t of items)
    for (const s of needs(t))
      body += box(
        zone(rectOf(t), s, t.clearance),
        'fill="#fff3c4" stroke="#c99a00" stroke-dasharray="4 3"',
      );
  for (const d of doors)
    if (swings(d)) {
      const p = swingPath(d, W, H, X, X, k);
      body += `<path d="${p.arc}" fill="none" stroke="${SOFT}" stroke-dasharray="4 3"/><path d="${p.leaf}" stroke="${INK}" stroke-width="2"/>`;
    }
  items.forEach((t, i) => {
    body += box(
      rectOf(t),
      `fill="${bad.has(i) ? '#f6d5d2' : '#dfe5fb'}" stroke="${bad.has(i) ? BAD : '#2340c8'}" stroke-width="1.5"`,
    );
    const label = fit(t.name, t.width * k - 6, 12);
    if (label && t.depth * k > 16)
      body += svgText(X(t.x + t.width / 2), X(t.y + t.depth / 2) + 4, label, 12);
  });
  body += `</g>${box({ x: 0, y: 0, w: W, h: H }, `fill="none" stroke="${INK}" stroke-width="4"`)}`;
  for (const d of doors) {
    const [a, b] = [onWall(d.wall, W, H, d.at, 0), onWall(d.wall, W, H, d.at + d.width, 0)];
    const line = (c: string, w: number) =>
      `<line x1="${px(X(a[0]))}" y1="${px(X(a[1]))}" x2="${px(X(b[0]))}" y2="${px(X(b[1]))}" stroke="${c}" stroke-width="${w}"/>`;
    body += line('#ffffff', 5) + (d.kind === 'glazing' ? line('#1f8a70', 2) : '');
  }
  body += svgText(X(W / 2), m - 14, `${num(W)} ${unit}`);
  body += `<g transform="rotate(-90 20 ${px(X(H / 2))})">${svgText(20, X(H / 2), `${num(H)} ${unit}`)}</g>`;
  return svgDoc(Math.max(W * k + 2 * m, 160), H * k + 2 * m, 'Room layout', body);
}

export default defineFormula({
  title: 'Room layout',
  summary:
    'Arranges furniture in a room and flags overlaps, tight clearances, blocked doors, and narrow paths.',
  about:
    'Place furniture in a rectangular room and give each piece the clear space it needs on chosen sides. Clear spaces may overlap one another but not other furniture or walls. Hinged doors need their quarter-circle swing free, and every doorway needs the approach depth. With a walkway width set, the check also looks for a path that wide from the first doorway to each other doorway and to each piece, arriving at a side that needs clearance when it has one. Paths treat a person as a square, which is slightly cautious at corners. Positions run right and down from the top left corner; doors are measured from the left or top end of their wall. Windows never conflict. Guides suggest 36 in (0.9 m) walkways.',
  tags: [
    'furniture layout',
    'floor plan',
    'room planner',
    'clearance',
    'door swing',
    'will my furniture fit',
    'how much space around a bed',
    'bedroom layout',
    'space planning',
  ],
  sources: [
    {
      title: 'NKBA Kitchen Planning Guidelines: walkways, work aisles, and seating clearance',
      url: 'https://media.nkba.org/uploads/2022/05/Kitchen-Planning-Guidelines.pdf',
    },
  ],
  layout: 'canvas',
  inputs: {
    units: unitsInput('m', 'ft'),
    width: size('Room width', L, 1, 30, { help: 'Left to right on the plan.' }),
    depth: size('Room depth', L, 1, 30, { help: 'Top to bottom on the plan.' }),
    items: f.table({
      label: 'Furniture',
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Name', maxLength: 30, default: '' }),
        width: size('Width', L, 0.1, 30),
        depth: size('Depth', L, 0.1, 30),
        x: size('Left', L, -10, 30, { default: 0 }),
        y: size('Top', L, -10, 30, { default: 0 }),
        clearance: size('Clearance', L, 0, 5, { default: 0, help: 'Free space this piece needs.' }),
        facing: f.choice({
          label: 'Clear on',
          options: FACING,
          default: 'bottom',
          help: 'Sides of the piece, as drawn, that need the clearance.',
        }),
      },
    }),
    doors: f.table({
      label: 'Doors and windows',
      max: MOST_DOORS,
      default: [],
      columns: {
        kind: f.choice({ label: 'Kind', options: DOORS, default: 'hingeStart' }),
        wall: f.choice({ label: 'Wall', options: WALLS, default: 'bottom' }),
        at: size('From corner', L, 0, 30, {
          default: 0,
          help: 'From the left end of a top or bottom wall, or the top end of a side wall.',
        }),
        width: size('Width', L, 0.3, 10, { default: 0.8, us: { default: 2.67 } }),
      },
    }),
    walkway: size('Walkway width', L, 0, 3, {
      default: 0.75,
      us: { default: 2.5 },
      help: 'Narrowest path from the first door to each piece. 0 skips this check.',
    }),
    approach: size('Clear depth inside doorways', L, 0, 3, {
      default: 0.6,
      us: { default: 2 },
      advanced: true,
    }),
  },
  outputs: {
    problems: f.integer({ label: 'Problems found' }),
    free: out('Free floor', A, 1),
    covered: f.percent({ label: 'Floor covered', decimals: 0 }),
    largest: f.optional(f.text({ label: 'Largest clear rectangle' })),
    issues: f.table({
      label: 'Problems',
      max: 500,
      columns: {
        kind: f.choice({ label: 'Kind', options: KINDS }),
        detail: f.text({ label: 'Detail' }),
        short: f.optional(len('Short by')),
      },
    }),
    pieces: f.table({
      label: 'Space around each piece',
      columns: {
        name: f.text({ label: 'Piece' }),
        left: len('Left'),
        right: len('Right'),
        top: len('Top'),
        bottom: len('Bottom'),
        reachable: f.optional(f.boolean({ label: 'Reachable' })),
      },
    }),
    svg: f.code({ label: 'Drawing', syntax: 'svg', maxLength: 50000 }),
  },
  compute: ({ units, width: W, depth: H, items, doors, walkway, approach }) => {
    doors.forEach((d, k) => {
      const e = 1e-7 * Math.max(W, H);
      check(
        d.at + d.width <= wallLength(d.wall, W, H) + e,
        `${doorName(d, k)} runs past the end of the ${d.wall} wall.`,
        'doors',
      );
      check(
        !swings(d) || d.width <= (d.wall === 'top' || d.wall === 'bottom' ? H : W) + e,
        `${doorName(d, k)} is wider than the room is deep.`,
        'doors',
      );
      doors.slice(0, k).forEach((o, j) => {
        check(
          o.wall !== d.wall || Math.min(o.at + o.width, d.at + d.width) - Math.max(o.at, d.at) <= e,
          `${doorName(d, k)} overlaps ${doorName(o, j)} on the ${d.wall} wall.`,
          'doors',
        );
      });
    });
    const names = distinct(
      items.map((t) => t.name),
      'Item',
    );
    const named = items.map((t, i) => ({ ...t, name: names[i] }));
    const r = inspect(W, H, named, doors, walkway, approach);
    const unit = unitIn(units, L);
    return {
      problems: r.issues.length,
      free: tidy(Math.max(0, W * H - r.used)),
      covered: (r.used / (W * H)) * 100,
      largest: r.open.w > 0 ? `${num(r.open.w)} × ${num(r.open.h)} ${unit}` : null,
      issues: r.issues.map((q) => ({
        kind: q.kind,
        detail: say(q, names, doors, unit),
        short: q.kind === 'clearance' ? tidy(q.need! - q.have!) : null,
      })),
      pieces: r.gaps.map((g, i) => ({
        name: names[i],
        left: tidy(g.left),
        right: tidy(g.right),
        top: tidy(g.top),
        bottom: tidy(g.bottom),
        reachable: r.reach ? r.reach[i] : null,
      })),
      svg: draw(W, H, named, doors, r, unit),
    };
  },
  checks: {
    'Problem count matches the list': (o) => o.problems === o.issues.length,
    'Free floor is within the room': (o, i) => o.free >= 0 && o.free <= i.width * i.depth + 1e-6,
  },
  probes: [
    {
      width: 30,
      depth: 30,
      items: Array.from({ length: MOST }, (_, i) =>
        on(
          'all',
          it(
            `P${i}`,
            1.3 + i * 0.07,
            1.1 + i * 0.05,
            1 + (i % 5) * 5.3 + i * 0.13,
            2 + Math.floor(i / 5) * 6.1 + i * 0.11,
            1,
          ),
        ),
      ),
      doors: Array.from({ length: MOST_DOORS }, (_, i) => ({
        wall: SIDES[i % 4],
        at: 3 + Math.floor(i / 4) * 12,
        width: 1,
      })),
    },
    {
      items: Array.from({ length: MOST }, (_, i) =>
        on('all', it('Same', 2, 2, i * 0.05, i * 0.05, 1)),
      ),
    },
  ],
  examples: [
    {
      title: 'Bedroom with a desk',
      inputs: {
        width: 4.4,
        depth: 3.8,
        items: [
          on('notTop', it('Bed', 1.6, 2.1, 1.2, 0, 0.6)),
          on('left', it('Wardrobe', 0.6, 1.6, 3.8, 0.4, 0.8)),
          on('top', it('Desk', 1.2, 0.6, 0, 3.2, 0.8)),
          on('top', it('Dresser', 1, 0.45, 1.8, 3.35, 0.75)),
        ],
        doors: [
          { kind: 'hingeEnd', wall: 'bottom', at: 3.4, width: 0.85 },
          { kind: 'glazing', wall: 'left', at: 1.2, width: 1.4 },
        ],
      },
      // 3.36 + 0.96 + 0.72 + 0.45 = 5.49 of 16.72
      outputs: { problems: 0, free: 11.23, covered: 32.834928 },
    },
    {
      title: 'Living room in feet',
      inputs: {
        units: 'us',
        width: 16,
        depth: 13,
        items: [
          on('bottom', it('Sofa', 7, 3, 4, 0, 1.5)),
          it('Coffee table', 4, 2, 5.5, 4.5),
          on('top', it('TV stand', 6, 1.5, 4.5, 11.5, 3)),
          on('left', it('Armchair', 3, 3, 12.5, 4, 1.5)),
          on('right', it('Bookcase', 1, 5, 0, 1, 2.5)),
        ],
        doors: [
          { kind: 'hingeEnd', wall: 'left', at: 9.5, width: 3 },
          { kind: 'open', wall: 'right', at: 8.5, width: 4 },
          { kind: 'glazing', wall: 'top', at: 5, width: 5 },
        ],
      },
      // 21 + 8 + 9 + 9 + 5 = 52 of 208
      outputs: { problems: 0, free: 156, covered: 25 },
    },
    {
      title: 'Crowded study',
      inputs: {
        width: 3,
        depth: 3,
        walkway: 0,
        items: [
          on('bottom', it('Desk', 1.5, 0.7, 0, 0, 0.9)),
          it('Cabinet', 1, 0.5, 0.5, 1.2),
          it('Shelf', 0.4, 1, 2.8, 0.2),
          it('Chest', 0.6, 0.6, 0.2, 2.3),
        ],
        doors: [{ kind: 'hingeStart', wall: 'bottom', at: 0, width: 0.8 }],
      },
      outputs: {
        problems: 3,
        issues: [{ kind: 'outside' }, { kind: 'clearance', short: 0.4 }, { kind: 'door' }],
      },
    },
    {
      title: 'Table blocking the way',
      inputs: {
        width: 4,
        depth: 6,
        walkway: 0.9,
        items: [it('Table', 3.4, 1, 0, 2.5), it('Shelf', 2, 0.4, 1, 0)],
        doors: [{ kind: 'open', wall: 'bottom', at: 1.5, width: 1 }],
      },
      outputs: {
        problems: 1,
        pieces: [{ reachable: true }, { reachable: false }],
        largest: '4 × 2.5 m',
      },
    },
  ],
  refusals: [
    {
      inputs: {
        width: 3,
        depth: 3,
        items: [{ width: 1, depth: 1 }],
        doors: [{ at: 2.5, width: 0.8 }],
      },
      message: 'past the end',
    },
  ],
});
