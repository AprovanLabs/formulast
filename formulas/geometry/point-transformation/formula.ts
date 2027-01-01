import { defineFormula, f } from 'formulast';
import { cosSin } from '../_shared/analytic';
import { clean, coord, MAX, out, show } from '../_shared/geo';

type M = number[]; // [a, b, c, d, e, f]: x' = a x + b y + c, y' = d x + e y + f
const I: M = [1, 0, 0, 0, 1, 0];
const then = (m: M, n: M): M => [
  n[0] * m[0] + n[1] * m[3],
  n[0] * m[1] + n[1] * m[4],
  n[0] * m[2] + n[1] * m[5] + n[2],
  n[3] * m[0] + n[4] * m[3],
  n[3] * m[1] + n[4] * m[4],
  n[3] * m[2] + n[4] * m[5] + n[5],
];
const move = (x: number, y: number): M => [1, 0, x, 0, 1, y];
const turn = (deg: number): M => {
  const [c, s] = cosSin(deg);
  return [c, -s, 0, s, c, 0];
};
const mirror = (deg: number): M => {
  const [c, s] = cosSin(2 * deg);
  return [c, s, 0, s, -c, 0];
};
const opt = (label: string, d: number, help?: string) =>
  f.number({ label, help, min: -MAX, max: MAX, default: d });

export default defineFormula({
  title: '2D point transformation',
  summary: 'Rotates, scales, reflects, and shifts a set of points about a chosen center.',
  about:
    'Enter the points of a shape and any combination of transformations. Scaling, reflection, and rotation all act about the center point, which is the origin unless you change it. By default they apply in the order reflect, scale, rotate, and the shift comes last; the order setting moves rotation ahead of scaling, which matters when the two scale factors differ. Positive angles turn counterclockwise. A reflection line passes through the center. The combined 3 × 3 matrix maps each original point to its new place in one step.',
  tags: [
    'transformation',
    'rotate a point',
    'reflection',
    'translation',
    'scaling',
    'affine transformation',
    'transformation matrix',
    'rotate about a point',
    'how to rotate a point around',
  ],
  equation:
    'rotation: x′ = x cos θ − y sin θ, y′ = x sin θ + y cos θ\nreflection over a line at φ: x′ = x cos 2φ + y sin 2φ, y′ = x sin 2φ − y cos 2φ\nabout center c: p′ = c + T(p − c) + shift',
  sources: [
    {
      title:
        'J. F. Hughes et al., Computer Graphics: Principles and Practice, 3rd ed. (2013), chapter 10',
    },
  ],
  inputs: {
    points: f.table({
      label: 'Points',
      columns: { x: coord('x'), y: coord('y') },
      min: 1,
      max: 100,
    }),
    rotate: f.number({ label: 'Rotation', unit: '°', min: -3600, max: 3600, default: 0 }),
    scaleX: f.number({ label: 'Scale in x', min: -1e6, max: 1e6, default: 1 }),
    scaleY: f.number({ label: 'Scale in y', min: -1e6, max: 1e6, default: 1 }),
    reflect: f.choice({
      label: 'Reflection',
      default: 'none',
      options: {
        none: 'None',
        x: 'Over the x-axis (horizontal)',
        y: 'Over the y-axis (vertical)',
        diag: 'Over y = x',
        anti: 'Over y = −x',
        custom: 'Over a line at an angle',
      },
    }),
    mirrorAngle: f.number({
      label: 'Angle of the mirror line',
      unit: '°',
      min: -360,
      max: 360,
      default: 30,
      when: { reflect: 'custom' },
    }),
    shiftX: opt('Shift in x', 0),
    shiftY: opt('Shift in y', 0),
    centerX: opt('Center x', 0),
    centerY: opt('Center y', 0),
    order: f.choice({
      label: 'Order',
      default: 'scaleFirst',
      advanced: true,
      options: {
        scaleFirst: 'Reflect, scale, rotate, shift',
        rotateFirst: 'Reflect, rotate, scale, shift',
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Transformed points' }),
    table: f.table({
      label: 'Before and after',
      columns: { x0: out('x'), y0: out('y'), x: out('New x'), y: out('New y') },
    }),
    matrix: f.text({ label: 'Transformation matrix' }),
    areaScale: out('Area scale factor'),
    mirrored: f.boolean({ label: 'Orientation reversed' }),
  },
  compute: (i) => {
    const angles: Record<string, number> = {
      x: 0,
      y: 90,
      diag: 45,
      anti: 135,
      custom: i.mirrorAngle,
    };
    let m = move(-i.centerX, -i.centerY);
    if (i.reflect !== 'none') m = then(m, mirror(angles[i.reflect]));
    const S: M = [i.scaleX, 0, 0, 0, i.scaleY, 0];
    const R = i.rotate === 0 ? I : turn(i.rotate);
    m = i.order === 'scaleFirst' ? then(then(m, S), R) : then(then(m, R), S);
    m = then(then(m, move(i.centerX, i.centerY)), move(i.shiftX, i.shiftY));
    const s = Math.max(
      1,
      Math.abs(i.centerX),
      Math.abs(i.centerY),
      Math.abs(i.shiftX),
      Math.abs(i.shiftY),
      ...i.points.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]),
    );
    const lin = Math.max(1, Math.abs(i.scaleX), Math.abs(i.scaleY));
    const table = i.points.map((p) => ({
      x0: p.x,
      y0: p.y,
      x: clean(m[0] * p.x + m[1] * p.y + m[2], s * lin) || 0,
      y: clean(m[3] * p.x + m[4] * p.y + m[5], s * lin) || 0,
    }));
    const det = m[0] * m[4] - m[1] * m[3];
    const cell = (v: number, k: number) => show(clean(v, k % 3 === 2 ? s * lin : lin) || 0);
    const shown = table.slice(0, 6).map((r) => `(${show(r.x)}, ${show(r.y)})`);
    return {
      result: shown.join(', ') + (table.length > 6 ? `, and ${table.length - 6} more` : ''),
      table,
      matrix: [m.slice(0, 3), m.slice(3), [0, 0, 1]].map((r) => r.map(cell).join('  ')).join('\n'),
      areaScale: Math.abs(det),
      mirrored: det < 0,
    };
  },
  examples: [
    {
      title: 'Rotate and shift a triangle',
      inputs: {
        points: [
          { x: 1, y: 1 },
          { x: 4, y: 1 },
          { x: 1, y: 3 },
        ],
        rotate: 90,
        shiftX: -1,
      },
      outputs: {
        table: [
          { x: -2, y: 1 },
          { x: -2, y: 4 },
          { x: -4, y: 1 },
        ],
      },
    },
    {
      title: 'Scale about a center',
      inputs: {
        points: [
          { x: 3, y: 3 },
          { x: 5, y: 4 },
        ],
        scaleX: 2,
        scaleY: 3,
        centerX: 2,
        centerY: 2,
      },
      outputs: {
        table: [
          { x: 4, y: 5 },
          { x: 8, y: 8 },
        ],
        areaScale: 6,
      },
    },
    {
      title: 'Reflect over y = x',
      inputs: { points: [{ x: 2, y: 7 }], reflect: 'diag' },
      outputs: { result: '(7, 2)', mirrored: true },
    },
    {
      title: 'Combined, rotating first',
      inputs: {
        points: [
          { x: 2, y: 1 },
          { x: -1, y: 4 },
        ],
        rotate: 30,
        scaleX: 2,
        scaleY: 0.5,
        reflect: 'custom',
        mirrorAngle: 20,
        centerX: 1,
        centerY: 1,
        shiftY: 3,
        order: 'rotateFirst',
      },
      outputs: {
        table: [
          { x: 1.684040287, y: 4.46984631 },
          { x: 5.270075151, y: 2.547277164 },
        ],
      },
    },
  ],
});
