import { defineFormula, f } from 'formulast';
import { maybe, maybeText } from '../_shared/analytic';
import { clean, coord, length, out, tuple } from '../_shared/geo';

/** Area of the segment of a circle of radius r cut off beyond distance a from its center. */
function segment(r: number, a: number) {
  const h = Math.sqrt(Math.max(0, (r - a) * (r + a)));
  return r * r * Math.atan2(h, a) - a * h;
}

export default defineFormula({
  title: 'Circle overlap',
  summary: 'Finds the area shared by two circles and the points where their edges cross.',
  about:
    'Give the center and radius of each circle in the same unit. When the edges cross, the overlap is a lens made of two circular segments, and the chord joining the crossing points lies on the radical line. Circles that touch at one point or sit apart share no area, and a circle wholly inside the other overlaps by its full area. The union is the total area covered by either circle, and the Jaccard index is the overlap divided by the union.',
  tags: [
    'circle intersection',
    'intersection area',
    'overlapping circles',
    'lens area',
    'venn diagram',
    'intersection of two circles',
    'common chord',
    'iou',
    'where do two circles intersect',
  ],
  equation:
    'a = (d² + r₁² − r₂²) ÷ 2d\nh = √(r₁² − a²)\noverlap = r₁² acos(a/r₁) + r₂² acos((d − a)/r₂) − d·h\nunion = πr₁² + πr₂² − overlap',
  sources: [
    {
      title: 'MathWorld: Circle-Circle Intersection',
      url: 'https://mathworld.wolfram.com/Circle-CircleIntersection.html',
    },
  ],
  inputs: {
    x1: coord('Center x of circle 1'),
    y1: coord('Center y of circle 1'),
    r1: length('Radius of circle 1'),
    x2: coord('Center x of circle 2'),
    y2: coord('Center y of circle 2'),
    r2: length('Radius of circle 2'),
  },
  outputs: {
    overlap: out('Overlap area'),
    relation: f.text({ label: 'Relation' }),
    point1: maybeText('First intersection'),
    point2: maybeText('Second intersection'),
    union: out('Union area'),
    share1: f.percent({ label: 'Share of circle 1 covered' }),
    share2: f.percent({ label: 'Share of circle 2 covered' }),
    jaccard: out('Jaccard index (IoU)'),
    distance: out('Distance between centers'),
    chord: maybe('Common chord length'),
    ix1: maybe('First intersection x'),
    iy1: maybe('First intersection y'),
    ix2: maybe('Second intersection x'),
    iy2: maybe('Second intersection y'),
  },
  compute: ({ x1, y1, r1, x2, y2, r2 }) => {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const A1 = Math.PI * r1 * r1;
    const A2 = Math.PI * r2 * r2;
    const tol = 1e-12 * (r1 + r2);
    const s = Math.max(r1, r2, Math.abs(x1), Math.abs(y1), Math.abs(x2), Math.abs(y2));
    const ux = d > 0 ? (x2 - x1) / d : 1;
    const uy = d > 0 ? (y2 - y1) / d : 0;
    const place = (a: number, h: number) => [
      clean(x1 + a * ux - h * uy, s) || 0,
      clean(y1 + a * uy + h * ux, s) || 0,
    ];
    let overlap = 0;
    let relation: string;
    let p: number[] | null = null;
    let q: number[] | null = null;
    let chord: number | null = null;
    if (d <= tol && Math.abs(r1 - r2) <= tol) {
      overlap = Math.min(A1, A2);
      relation = 'Identical circles';
    } else if (Math.abs(d - (r1 + r2)) <= tol) {
      relation = 'Touching from outside';
      p = place(r1, 0);
    } else if (d > r1 + r2) relation = 'Separate';
    else if (d <= Math.abs(r1 - r2) + tol) {
      overlap = Math.min(A1, A2);
      const inner = r1 < r2 ? 'Circle 1 inside circle 2' : 'Circle 2 inside circle 1';
      if (Math.abs(d - Math.abs(r1 - r2)) <= tol) {
        relation = `${inner}, touching`;
        p = place(r1 > r2 ? r1 : -r1, 0);
      } else relation = inner;
    } else {
      relation = 'Intersecting at two points';
      const a = (d * d + (r1 - r2) * (r1 + r2)) / (2 * d);
      const h = Math.sqrt(Math.max(0, (r1 - a) * (r1 + a)));
      overlap = Math.min(Math.min(A1, A2), Math.max(0, segment(r1, a) + segment(r2, d - a)));
      p = place(a, h);
      q = place(a, -h);
      chord = 2 * h;
    }
    const union = A1 + A2 - overlap;
    return {
      overlap,
      relation,
      point1: p && tuple(p),
      point2: q && tuple(q),
      union,
      share1: (100 * overlap) / A1,
      share2: (100 * overlap) / A2,
      jaccard: overlap / union,
      distance: d,
      chord,
      ix1: p ? p[0] : null,
      iy1: p ? p[1] : null,
      ix2: q ? q[0] : null,
      iy2: q ? q[1] : null,
    };
  },
  examples: [
    {
      title: 'Two overlapping coverage areas',
      inputs: { x1: 0, y1: 0, r1: 5, x2: 6, y2: 0, r2: 5 },
      outputs: {
        overlap: 22.3647609,
        union: 134.7148718,
        jaccard: 0.1660155305,
        ix1: 3,
        iy1: 4,
        iy2: -4,
        chord: 8,
      },
    },
    {
      title: 'Different sizes, centers close',
      inputs: { x1: 1, y1: 1, r1: 10, x2: 4, y2: 5, r2: 6 },
      outputs: { overlap: 106.568797, union: 320.6878039, jaccard: 0.3323132208 },
    },
    {
      title: 'One inside the other',
      inputs: { x1: 0, y1: 0, r1: 4, x2: 1, y2: 0, r2: 2 },
      outputs: {
        overlap: 12.56637061,
        share1: 25,
        share2: 100,
        relation: 'Circle 2 inside circle 1',
      },
    },
    {
      title: 'Touching from outside',
      inputs: { x1: 0, y1: 0, r1: 2, x2: 0, y2: 5, r2: 3 },
      outputs: { overlap: 0, ix1: 0, iy1: 2, ix2: null },
    },
    {
      title: 'Apart',
      inputs: { x1: 0, y1: 0, r1: 1, x2: 5, y2: 0, r2: 1 },
      outputs: { overlap: 0, relation: 'Separate' },
    },
  ],
});
