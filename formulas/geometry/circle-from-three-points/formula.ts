import { check, defineFormula, f } from 'formulast';
import { linear, shifted } from '../_shared/analytic';
import { angle, clean, coord, out, show, tuple } from '../_shared/geo';

const sq = (v: string, c: number) => (show(c) === '0' ? `${v}²` : `(${shifted(v, c)})²`);

export default defineFormula({
  title: 'Circle from three points',
  summary: 'Finds the center, radius, and equation of the one circle passing through three points.',
  about:
    'Any three points that don’t lie on one straight line determine exactly one circle, the circumcircle of the triangle they form. Its center is where the perpendicular bisectors of the sides meet. Use it to recover the center of an arc from three measured points. The arc result is the path from the first point to the third that passes through the second. Points that are nearly in a line give a very large circle whose center is sensitive to small errors.',
  tags: [
    'circle from 3 points',
    'circumcircle',
    'circumcenter',
    'circumscribed circle',
    'circle equation',
    'arc center',
    'radius from three points',
    'find center of circle',
  ],
  equation:
    'D = 2[x₁(y₂ − y₃) + x₂(y₃ − y₁) + x₃(y₁ − y₂)]\nh = Σ (xᵢ² + yᵢ²)(yᵢ₊₁ − yᵢ₊₂) ÷ D\nk = Σ (xᵢ² + yᵢ²)(xᵢ₊₂ − xᵢ₊₁) ÷ D\n(x − h)² + (y − k)² = r²',
  sources: [
    { title: 'MathWorld: Circumcircle', url: 'https://mathworld.wolfram.com/Circumcircle.html' },
  ],
  inputs: {
    x1: coord('x₁'),
    y1: coord('y₁'),
    x2: coord('x₂'),
    y2: coord('y₂'),
    x3: coord('x₃'),
    y3: coord('y₃'),
  },
  outputs: {
    radius: out('Radius'),
    center: f.text({ label: 'Center' }),
    cx: out('Center x'),
    cy: out('Center y'),
    equation: f.text({ label: 'Standard equation' }),
    general: f.text({ label: 'General equation' }),
    diameter: out('Diameter'),
    circumference: out('Circumference'),
    area: out('Area'),
    arcAngle: angle('Arc angle from point 1 to 3'),
    arcLength: out('Arc length from point 1 to 3'),
  },
  compute: ({ x1, y1, x2, y2, x3, y3 }) => {
    const bx = x2 - x1;
    const by = y2 - y1;
    const ex = x3 - x1;
    const ey = y3 - y1;
    const b2 = bx * bx + by * by;
    const e2 = ex * ex + ey * ey;
    const g2 = (x3 - x2) ** 2 + (y3 - y2) ** 2;
    check(
      b2 > 0 && e2 > 0 && g2 > 0,
      'Two of the points are the same. Enter three different points.',
    );
    const D = 2 * (bx * ey - by * ex);
    check(
      Math.abs(D) > 1e-10 * Math.max(b2, e2, g2),
      'The points lie on a straight line, so no circle passes through all three.',
    );
    const ux = (ey * b2 - by * e2) / D;
    const uy = (bx * e2 - ex * b2) / D;
    const r = Math.hypot(ux, uy);
    const cx = clean(x1 + ux, r) || 0;
    const cy = clean(y1 + uy, r) || 0;
    const a1 = Math.atan2(-uy, -ux);
    const a3 = Math.atan2(ey - uy, ex - ux);
    let sweep = D > 0 ? a3 - a1 : a1 - a3;
    while (sweep <= 0) sweep += 2 * Math.PI;
    while (sweep > 2 * Math.PI) sweep -= 2 * Math.PI;
    const k = clean(cx * cx + cy * cy - r * r, r * r);
    return {
      radius: r,
      center: tuple([cx, cy]),
      cx,
      cy,
      equation: `${sq('x', cx)} + ${sq('y', cy)} = ${show(r * r)}`,
      general: `${linear([
        [1, 'x²'],
        [1, 'y²'],
        [-2 * cx, 'x'],
        [-2 * cy, 'y'],
        [k, ''],
      ])} = 0`,
      diameter: 2 * r,
      circumference: 2 * Math.PI * r,
      area: Math.PI * r * r,
      arcAngle: (sweep * 180) / Math.PI,
      arcLength: sweep * r,
    };
  },
  examples: [
    {
      title: 'Three points on an arc',
      inputs: { x1: 6, y1: 2, x2: 4, y2: 6, x3: -2, y3: 6 },
      outputs: { radius: 5, cx: 1, cy: 2 },
    },
    {
      title: 'Right triangle',
      inputs: { x1: 0, y1: 0, x2: 6, y2: 0, x3: 0, y3: 8 },
      outputs: {
        radius: 5,
        cx: 3,
        cy: 4,
        equation: '(x - 3)² + (y - 4)² = 25',
        general: 'x² + y² - 6x - 8y = 0',
        arcAngle: 253.7397953,
      },
    },
    {
      title: 'Centered at the origin, clockwise',
      inputs: { x1: 0, y1: 2, x2: 2, y2: 0, x3: -2, y3: 0 },
      outputs: { radius: 2, equation: 'x² + y² = 4', arcAngle: 270 },
    },
  ],
  refusals: [{ inputs: { x1: 0, y1: 0, x2: 1, y2: 1, x3: 2, y3: 2 }, message: 'straight line' }],
});
