import { check, defineFormula, f, refuse } from 'formulast';
import {
  distinct,
  fit,
  INK,
  num,
  out,
  type Pair,
  px,
  SIDE_NAMES,
  SOFT,
  size,
  svgDoc,
  svgText,
  tidy,
  tolerance,
  unitIn,
  unitsInput,
} from '../_shared/w3-spaces-plan';
import {
  anchor,
  CORNERS,
  KINDS,
  keyOf,
  MOST,
  notchFits,
  outline,
  plan,
  type Sketch,
  wallLength,
} from './sketch';

const L: Pair = ['m', 'ft'];
const A: Pair = ['m²', 'ft²'];
const V: Pair = ['m³', 'ft³'];
const len = (label: string) => out(label, L);
const area = (label: string, help?: string) => out(label, A, 2, help);

function draw(
  s: Sketch,
  holes: [number, number][][],
  names: { t: string; r: ReturnType<typeof anchor> }[],
  unit: string,
) {
  const m = 50;
  const k = Math.min(700 / s.box.w, 540 / s.box.h);
  const X = (v: number) => m + (v - s.box.x) * k;
  const Y = (v: number) => m + (v - s.box.y) * k;
  let body = `<rect x="${px(X(s.box.x))}" y="${px(Y(s.box.y))}" width="${px(s.box.w * k)}" height="${px(s.box.h * k)}" fill="#ffffff"/>`;
  body += `<path fill="#e8ecfc" d="${s.cells.map((r) => `M${px(X(r.x))} ${px(Y(r.y))}h${px(r.w * k)}v${px(r.h * k)}h-${px(r.w * k)}z`).join('')}"/>`;
  for (const h of holes)
    body += `<path d="M${h.map(([x, y]) => `${px(X(x))} ${px(Y(y))}`).join('L')}Z" fill="none" stroke="${SOFT}" stroke-dasharray="5 4"/>`;
  body += `<path fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="square" d="${s.walls.map((w) => `M${px(X(w.x1))} ${px(Y(w.y1))}L${px(X(w.x2))} ${px(Y(w.y2))}`).join('')}"/>`;
  for (const w of s.walls) {
    const t = num(wallLength(w));
    if (wallLength(w) * k < 34) continue;
    const [cx, cy] = [(X(w.x1) + X(w.x2)) / 2, (Y(w.y1) + Y(w.y2)) / 2];
    if (w.side === 'top') body += svgText(cx, cy - 8, t, 12, SOFT);
    else if (w.side === 'bottom') body += svgText(cx, cy + 18, t, 12, SOFT);
    else if (w.side === 'left') body += svgText(cx - 8, cy + 4, t, 12, SOFT, 'end');
    else body += svgText(cx + 8, cy + 4, t, 12, SOFT, 'start');
  }
  for (const { t, r } of names) {
    const label = fit(t, r.w * k - 8);
    if (label && r.h * k > 20) body += svgText(X(r.x + r.w / 2), Y(r.y + r.h / 2) + 4, label);
  }
  const [W, H] = [Math.max(s.box.w * k + 2 * m, 240), s.box.h * k + 2 * m + 16];
  body += svgText(W / 2, H - 14, `Lengths in ${unit}`, 12, SOFT);
  return svgDoc(W, H, 'Room sketch', body);
}

export default defineFormula({
  title: 'Room area sketch',
  summary:
    'Measures floor area, wall area, and perimeter of a room built from rectangles and L-shapes.',
  about:
    'Build an irregular room from rectangles, and turn any of them into an L-shape by cutting a notch from one corner. Added shapes merge, so overlaps count once. Subtracted shapes, such as a chimney breast or a closet, are then removed wherever they fall, and their edges become walls. "Floor only" shapes, such as a kitchen island or a bathtub, reduce the floor area but leave walls and ceiling alone. The perimeter includes edges around enclosed cutouts. Wall area is the perimeter times one ceiling height, less doors and windows. Positions are measured right and down from any fixed point, and edges within 5 mm count as one. Angled and curved walls are not covered.',
  tags: [
    'room area',
    'square footage',
    'l shaped room',
    'floor area',
    'wall area',
    'perimeter',
    'baseboard',
    'how many square feet is my room',
    'how to measure an l shaped room',
    'renovation',
  ],
  equation:
    'floor area = union of added shapes − subtracted shapes − floor-only shapes\nwall area = perimeter × ceiling height − openings\nvolume = ceiling area × ceiling height',
  layout: 'canvas',
  inputs: {
    units: unitsInput('m', 'ft'),
    shapes: f.table({
      label: 'Shapes',
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40, default: '' }),
        kind: f.choice({
          label: 'Effect',
          options: KINDS,
          default: 'add',
          help: '"Floor only" removes floor area but keeps the walls and ceiling.',
        }),
        width: size('Width', L, 0.1, 100),
        depth: size('Depth', L, 0.1, 100),
        x: size('Left', L, -100, 100, {
          default: 0,
          help: 'Distance right from your starting point.',
        }),
        y: size('Top', L, -100, 100, {
          default: 0,
          help: 'Distance down from your starting point.',
        }),
      },
    }),
    notches: f.table({
      label: 'Corner notches for L-shapes',
      help: 'Each notch cuts one corner out of the named shape.',
      max: MOST,
      default: [],
      columns: {
        shape: f.text({ label: 'Shape', maxLength: 50 }),
        corner: f.choice({ label: 'Corner', options: CORNERS, default: 'topRight' }),
        width: size('Width', L, 0.1, 100),
        depth: size('Depth', L, 0.1, 100),
      },
    }),
    height: size('Ceiling height', L, 0.5, 20, { default: 2.5, us: { default: 8 } }),
    openings: f.table({
      label: 'Doors and windows',
      max: 20,
      default: [],
      columns: {
        name: f.text({ label: 'Opening', maxLength: 30, default: '' }),
        width: size('Width', L, 0.1, 20),
        height: size('Height', L, 0.1, 20),
        count: f.integer({ label: 'Count', min: 1, max: 50, default: 1 }),
        door: f.boolean({
          label: 'Reaches floor',
          default: false,
          help: 'Its width is taken off the baseboard length.',
        }),
      },
    }),
  },
  outputs: {
    floor: area('Floor area'),
    walls: area('Wall area', 'Perimeter × ceiling height, less doors and windows.'),
    perimeter: len('Perimeter'),
    ceiling: area('Ceiling area'),
    baseboard: len('Baseboard length'),
    volume: out('Room volume', V, 1),
    extent: f.text({ label: 'Overall size' }),
    regions: f.integer({ label: 'Separate areas' }),
    breakdown: f.table({
      label: 'Area by shape',
      columns: {
        name: f.text({ label: 'Shape' }),
        form: f.text({ label: 'Form' }),
        own: area('Own area'),
        change: area('Change in floor'),
      },
    }),
    edges: f.table({
      label: 'Walls',
      max: 1000,
      columns: {
        side: f.choice({ label: 'Side of floor', options: SIDE_NAMES }),
        length: len('Length'),
        x1: len('From x'),
        y1: len('From y'),
        x2: len('To x'),
        y2: len('To y'),
      },
    }),
    svg: f.code({ label: 'Drawing', syntax: 'svg', maxLength: 50000 }),
  },
  compute: ({ units, shapes, notches, height, openings }) => {
    const names = distinct(
      shapes.map((s) => s.name),
      'Shape',
    );
    const index = new Map(names.map((n, i) => [keyOf(n), i]));
    const unit = unitIn(units, L);
    const tol = tolerance(unit);
    const cut = new Map<number, (typeof notches)[number]>();
    for (const n of notches) {
      const i = index.get(keyOf(n.shape));
      if (i === undefined)
        refuse(
          `No shape is named "${n.shape.trim()}". Match the notch to a shape name.`,
          'notches',
        );
      check(!cut.has(i), `${names[i]} has two notches. Keep one per shape.`, 'notches');
      check(
        notchFits(shapes[i], n, tol),
        `The notch in ${names[i]} must be narrower and shallower than the shape.`,
        'notches',
      );
      cut.set(i, n);
    }
    check(
      shapes.some((s) => s.kind === 'add'),
      'Add at least one shape that adds floor.',
      'shapes',
    );
    const {
      shapes: laid,
      notches: cuts,
      built,
      sketch: s,
    } = plan(
      shapes,
      shapes.map((_, i) => cut.get(i)),
      unit,
    );
    check(s.ceiling > 0, 'The subtracted shapes remove the whole room.', 'shapes');

    let [open, doors] = [0, 0];
    for (const o of openings) {
      open += o.width * o.height * o.count;
      if (o.door) doors += o.width * o.count;
    }
    const gross = s.perimeter * height;
    check(
      open < gross - tol * height,
      'The doors and windows cover more than the walls.',
      'openings',
    );
    return {
      floor: tidy(s.floor),
      walls: tidy(gross - open),
      perimeter: tidy(s.perimeter),
      ceiling: tidy(s.ceiling),
      baseboard: s.perimeter - doors > tol ? tidy(s.perimeter - doors) : 0,
      volume: tidy(s.ceiling * height),
      extent: `${num(s.box.w)} × ${num(s.box.h)} ${unit}`,
      regions: s.regions,
      breakdown: shapes.map((sh, i) => ({
        name: names[i],
        form: cut.has(i) ? 'L-shape' : 'Rectangle',
        own: tidy(built[i].rects.reduce((t, r) => t + r.w * r.h, 0)),
        change: tidy(sh.kind === 'add' ? s.effect[i] : -s.effect[i]),
      })),
      edges: s.walls.map((w) => ({
        side: w.side,
        length: tidy(wallLength(w)),
        x1: tidy(w.x1),
        y1: tidy(w.y1),
        x2: tidy(w.x2),
        y2: tidy(w.y2),
      })),
      svg: draw(
        s,
        laid.flatMap((sh, i) => (sh.kind === 'floor' ? [outline(sh, cuts[i])] : [])),
        laid.flatMap((sh, i) =>
          sh.kind === 'subtract' ? [] : [{ t: names[i], r: anchor(sh, cuts[i]) }],
        ),
        unit,
      ),
    };
  },
  checks: {
    'Changes add up to the floor': (o) =>
      Math.abs(o.breakdown.reduce((t, b) => t + b.change, 0) - o.floor) <= 1e-6 * (1 + o.ceiling),
    'Walls add up to the perimeter': (o) =>
      Math.abs(o.edges.reduce((t, w) => t + w.length, 0) - o.perimeter) <= 1e-6 * (1 + o.perimeter),
    'Opposite walls balance': (o) => {
      const of = (s: string) => o.edges.reduce((t, w) => t + (w.side === s ? w.length : 0), 0);
      const e = 1e-6 * (1 + o.perimeter);
      return Math.abs(of('top') - of('bottom')) <= e && Math.abs(of('left') - of('right')) <= e;
    },
    'Floor fits under the ceiling': (o) => o.floor <= o.ceiling + 1e-6,
  },
  probes: [
    {
      shapes: Array.from({ length: MOST }, (_, i) => ({
        name: `S${i}`,
        kind:
          i % 4 === 3 ? ('subtract' as const) : i % 4 === 2 ? ('floor' as const) : ('add' as const),
        width: 3 + i * 0.37,
        depth: 2.5 + i * 0.29,
        x: (i % 4) * 2.3 + i * 0.11,
        y: Math.floor(i / 4) * 2.1 + i * 0.07,
      })),
      notches: Array.from({ length: MOST }, (_, i) => ({
        shape: `S${i}`,
        corner: (['topRight', 'bottomRight', 'bottomLeft', 'topLeft'] as const)[i % 4],
        width: 1 + i * 0.05,
        depth: 0.8 + i * 0.03,
      })),
    },
  ],
  examples: [
    {
      title: 'Open kitchen and living room',
      inputs: {
        shapes: [
          { name: 'Living room', kind: 'add', width: 6, depth: 5, x: 0, y: 0 },
          { name: 'Kitchen', kind: 'add', width: 3.5, depth: 4, x: 6, y: 1 },
          { name: 'Chimney', kind: 'subtract', width: 1.5, depth: 0.5, x: 2, y: 0 },
          { name: 'Island', kind: 'floor', width: 1, depth: 2, x: 7, y: 2 },
        ],
        notches: [{ shape: 'Living room', corner: 'bottomLeft', width: 2, depth: 1.5 }],
        openings: [
          { name: 'Door', width: 0.9, height: 2, count: 2, door: true },
          { name: 'Window', width: 1.5, height: 1.2, count: 3 },
        ],
      },
      // Living 30 − 3 = 27, kitchen 14, chimney −0.75, island −2.
      // Perimeter 2 × (9.5 + 5) = 29, plus 1 for the chimney recess.
      outputs: {
        floor: 38.25,
        ceiling: 40.25,
        perimeter: 30,
        walls: 66,
        baseboard: 28.2,
        volume: 100.625,
        regions: 1,
      },
    },
    {
      title: 'L-shaped bedroom in feet',
      inputs: {
        units: 'us',
        shapes: [{ name: 'Bedroom', width: 16, depth: 14 }],
        notches: [{ shape: 'Bedroom', corner: 'topRight', width: 6, depth: 5 }],
        openings: [{ name: 'Door', width: 3, height: 7, door: true }],
      },
      outputs: { floor: 194, perimeter: 60, walls: 459, baseboard: 57, volume: 1552 },
    },
    {
      title: 'Column in the middle',
      inputs: {
        shapes: [
          { name: 'Hall', width: 10, depth: 8 },
          { name: 'Column', kind: 'subtract', width: 1, depth: 1, x: 4, y: 3 },
        ],
        height: 3,
      },
      outputs: { floor: 79, perimeter: 40, walls: 120 },
    },
    {
      title: 'Two overlapping rectangles',
      inputs: {
        shapes: [
          { name: 'A', width: 4, depth: 4 },
          { name: 'B', width: 4, depth: 4, x: 2, y: 2 },
        ],
      },
      outputs: { floor: 28, perimeter: 24, breakdown: [{ change: 16 }, { change: 12 }] },
    },
  ],
  refusals: [
    {
      inputs: { shapes: [{ name: 'A', kind: 'subtract', width: 2, depth: 2 }] },
      message: 'adds floor',
    },
    {
      inputs: {
        shapes: [{ name: 'A', width: 2, depth: 2 }],
        notches: [{ shape: 'A', width: 2, depth: 1 }],
      },
      message: 'narrower and shallower',
    },
    {
      inputs: {
        shapes: [{ name: 'A', width: 2, depth: 2 }],
        notches: [{ shape: 'B', width: 1, depth: 1 }],
      },
      message: 'No shape is named',
    },
  ],
});
