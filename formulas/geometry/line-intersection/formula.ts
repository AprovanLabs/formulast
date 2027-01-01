import { check, defineFormula, degrees, f } from 'formulast';
import { angle, clean, coord, out, tuple } from '../_shared/geo';

export default defineFormula({
  title: 'Intersection of two lines',
  summary: 'Finds where two lines or line segments cross, given two points on each.',
  about:
    'Define each line by two distinct points. By default the lines extend forever, so the crossing may lie beyond the points you gave. Switch on segments to count only crossings that fall within both pieces. The angle reported is the smaller one between the lines, from 0° to 90°.',
  tags: [
    'line intersection',
    'segment intersection',
    'point of intersection',
    'parallel lines',
    'collinear',
    'angle between lines',
    'coordinates',
    'where do two lines intersect',
  ],
  equation:
    't = ((x₃ − x₁)(y₄ − y₃) − (y₃ − y₁)(x₄ − x₃)) ÷ D\nu = ((x₃ − x₁)(y₂ − y₁) − (y₃ − y₁)(x₂ − x₁)) ÷ D\nD = (x₂ − x₁)(y₄ − y₃) − (y₂ − y₁)(x₄ − x₃)\nP = (x₁ + t(x₂ − x₁), y₁ + t(y₂ − y₁))',
  inputs: {
    x1: coord('Line 1, start x'),
    y1: coord('Line 1, start y'),
    x2: coord('Line 1, end x'),
    y2: coord('Line 1, end y'),
    x3: coord('Line 2, start x'),
    y3: coord('Line 2, start y'),
    x4: coord('Line 2, end x'),
    y4: coord('Line 2, end y'),
    segments: f.boolean({ label: 'Treat as segments', default: false }),
  },
  outputs: {
    point: f.text({ label: 'Intersection' }),
    status: f.choice({
      label: 'Relationship',
      options: {
        crossing: 'Intersecting',
        outside: 'Cross only if extended',
        parallel: 'Parallel',
        collinear: 'On the same line',
      },
    }),
    x: f.optional(out('x')),
    y: f.optional(out('y')),
    angle: angle('Angle between lines'),
    onBoth: f.boolean({ label: 'Within both segments' }),
  },
  compute: ({ x1, y1, x2, y2, x3, y3, x4, y4, segments }) => {
    const rx = x2 - x1;
    const ry = y2 - y1;
    const sx = x4 - x3;
    const sy = y4 - y3;
    const lr = Math.hypot(rx, ry);
    const ls = Math.hypot(sx, sy);
    check(lr > 0, 'The two points on line 1 must differ.', 'x2');
    check(ls > 0, 'The two points on line 2 must differ.', 'x4');
    const qx = x3 - x1;
    const qy = y3 - y1;
    const D = rx * sy - ry * sx;
    const none = { x: null, y: null, onBoth: false };
    if (Math.abs(D) <= 1e-12 * lr * ls) {
      const off = Math.abs(qx * ry - qy * rx) / lr;
      const same = off <= 1e-10 * Math.max(lr, ls, Math.hypot(qx, qy));
      return {
        ...none,
        point: same ? 'Same line' : 'Parallel',
        status: same ? ('collinear' as const) : ('parallel' as const),
        angle: 0,
      };
    }
    const t = (qx * sy - qy * sx) / D;
    const u = (qx * ry - qy * rx) / D;
    const inside = (v: number) => v >= -1e-12 && v <= 1 + 1e-12;
    const onBoth = inside(t) && inside(u);
    const ang = degrees(Math.atan2(Math.abs(D), Math.abs(rx * sx + ry * sy)));
    if (segments && !onBoth)
      return { ...none, point: 'No intersection', status: 'outside' as const, angle: ang };
    const scale = Math.max(lr, ls);
    const x = clean(x1 + t * rx, scale);
    const y = clean(y1 + t * ry, scale);
    return { point: tuple([x, y]), status: 'crossing' as const, x, y, angle: ang, onBoth };
  },
  examples: [
    {
      title: 'Crossing diagonals',
      inputs: { x1: 0, y1: 0, x2: 4, y2: 4, x3: 0, y3: 4, x4: 4, y4: 0 },
      outputs: { x: 2, y: 2, angle: 90, onBoth: true },
    },
    {
      title: 'Meeting beyond the endpoints',
      inputs: { x1: 0, y1: 1, x2: 2, y2: 2, x3: 6, y3: 0, x4: 5, y4: 3 },
      outputs: { x: 4.857142857, y: 3.428571429, onBoth: false, angle: 81.86989765 },
    },
    {
      title: 'Same pair as segments',
      inputs: { x1: 0, y1: 1, x2: 2, y2: 2, x3: 6, y3: 0, x4: 5, y4: 3, segments: true },
      outputs: { status: 'outside', x: null },
    },
    {
      title: 'Parallel lines',
      inputs: { x1: 0, y1: 0, x2: 2, y2: 1, x3: 0, y3: 3, x4: 4, y4: 5 },
      outputs: { status: 'parallel' },
    },
    {
      title: 'Collinear',
      inputs: { x1: 0, y1: 0, x2: 2, y2: 1, x3: 4, y3: 2, x4: 6, y4: 3 },
      outputs: { status: 'collinear' },
    },
  ],
});
