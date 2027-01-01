import { check, defineFormula, f } from 'formulast';
import { angle, coord, maybeLength, need, out } from '../_shared/geo';

type P = { x: number; y: number };
const cross = (o: P, p: P, q: P) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
const crosses = (a: P, b: P, c: P, d: P) =>
  cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

export default defineFormula({
  title: 'Polygon area',
  summary:
    'Finds the area and perimeter of a regular polygon or of any outline given by its corners.',
  about:
    'For a regular polygon, give the number of sides and one side length. For an irregular shape such as a plot of land, list the corners in order around the edge, clockwise or counterclockwise; the last corner joins back to the first automatically. The shoelace formula handles concave outlines, but edges must not cross. The apothem is the distance from a regular polygon’s center to the middle of a side.',
  tags: [
    'shoelace formula',
    'irregular polygon',
    'hexagon',
    'pentagon',
    'octagon',
    'regular polygon',
    'centroid',
    'apothem',
    'area',
    'how to find the area of a shape',
  ],
  equation:
    'regular: A = n s² ÷ (4 tan(π/n))\napothem = s ÷ (2 tan(π/n))\nshoelace: A = ½ |Σ (xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)|',
  inputs: {
    mode: f.choice({
      label: 'Polygon',
      default: 'regular',
      options: { regular: 'Regular polygon', points: 'From corner coordinates' },
    }),
    sides: f.optional(
      f.integer({ label: 'Number of sides', help: 'For a regular polygon.', min: 3, max: 1000 }),
    ),
    side: maybeLength('Side length', 'For a regular polygon.'),
    vertices: f.table({
      label: 'Corners',
      help: 'For the coordinates mode, in order around the edge.',
      columns: { x: coord('x'), y: coord('y') },
      max: 200,
      default: [],
    }),
  },
  outputs: {
    area: out('Area'),
    perimeter: out('Perimeter'),
    interior: f.optional(angle('Interior angle')),
    apothem: f.optional(out('Apothem')),
    circumradius: f.optional(out('Radius to a corner')),
    centroidX: f.optional(out('Centroid x')),
    centroidY: f.optional(out('Centroid y')),
    diagonals: f.integer({ label: 'Number of diagonals' }),
  },
  compute: ({ mode, sides, side, vertices }) => {
    if (mode === 'regular') {
      const n = need(sides, 'sides', 'number of sides');
      const s = need(side, 'side', 'side length');
      const apothem = s / (2 * Math.tan(Math.PI / n));
      return {
        area: (n * s * apothem) / 2,
        perimeter: n * s,
        interior: 180 - 360 / n,
        apothem,
        circumradius: s / (2 * Math.sin(Math.PI / n)),
        centroidX: null,
        centroidY: null,
        diagonals: (n * (n - 3)) / 2,
      };
    }
    const n = vertices.length;
    check(n >= 3, 'Enter at least three corners.', 'vertices');
    const o = vertices[0];
    const p = vertices.map((v) => ({ x: v.x - o.x, y: v.y - o.y }));
    let twice = 0;
    let cx = 0;
    let cy = 0;
    let perimeter = 0;
    for (let i = 0; i < n; i++) {
      const u = p[i];
      const v = p[(i + 1) % n];
      const w = u.x * v.y - v.x * u.y;
      twice += w;
      cx += (u.x + v.x) * w;
      cy += (u.y + v.y) * w;
      perimeter += Math.hypot(v.x - u.x, v.y - u.y);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        check(
          !crosses(u, v, p[j], p[(j + 1) % n]),
          'Edges cross each other. List the corners in order around the edge.',
          'vertices',
        );
      }
    }
    check(
      Math.abs(twice) > 1e-12 * perimeter * perimeter,
      'These corners enclose no area.',
      'vertices',
    );
    return {
      area: Math.abs(twice) / 2,
      perimeter,
      interior: null,
      apothem: null,
      circumradius: null,
      centroidX: o.x + cx / (3 * twice),
      centroidY: o.y + cy / (3 * twice),
      diagonals: (n * (n - 3)) / 2,
    };
  },
  examples: [
    {
      title: 'Regular hexagon',
      inputs: {
        mode: 'regular',
        sides: 6,
        side: 4,
        vertices: [
          { x: 0, y: 0 },
          { x: 6, y: 0 },
          { x: 6, y: 3 },
          { x: 3, y: 3 },
          { x: 3, y: 5 },
          { x: 0, y: 5 },
        ],
      },
      outputs: {
        area: 41.56921938,
        perimeter: 24,
        interior: 120,
        apothem: 3.464101615,
        circumradius: 4,
        diagonals: 9,
      },
    },
    {
      title: 'L-shaped plot',
      inputs: {
        mode: 'points',
        vertices: [
          { x: 0, y: 0 },
          { x: 6, y: 0 },
          { x: 6, y: 3 },
          { x: 3, y: 3 },
          { x: 3, y: 5 },
          { x: 0, y: 5 },
        ],
        sides: null,
        side: null,
      },
      outputs: { area: 24, perimeter: 22, centroidX: 2.625, centroidY: 2.125 },
    },
    {
      title: 'Clockwise pentagon far from the origin',
      inputs: {
        mode: 'points',
        vertices: [
          { x: 1000, y: 2000 },
          { x: 1001, y: 2004 },
          { x: 1004, y: 2006 },
          { x: 1007, y: 2003 },
          { x: 1005, y: 2000 },
        ],
        sides: null,
        side: null,
      },
      outputs: {
        area: 27.5,
        perimeter: 20.57684886,
      },
    },
  ],
  refusals: [
    {
      inputs: {
        mode: 'points',
        vertices: [
          { x: 0, y: 0 },
          { x: 4, y: 4 },
          { x: 4, y: 0 },
          { x: 0, y: 2 },
        ],
      },
      message: 'cross',
    },
  ],
});
