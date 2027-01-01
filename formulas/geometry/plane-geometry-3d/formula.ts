import { check, defineFormula, f } from 'formulast';
import {
  along,
  cross,
  dot,
  linear,
  maybe,
  maybeText,
  minus,
  norm,
  readV3,
  scale,
  tidy,
  tidyV,
  type V3,
} from '../_shared/analytic';
import { clean, MAX, need, out, show, tuple } from '../_shared/geo';

const vec = (label: string, when?: Record<string, string>) =>
  f.optional(f.text({ label, help: 'x, y, z', maxLength: 100, when }));
const co = (label: string) =>
  f.optional(f.number({ label, min: -MAX, max: MAX, when: { given: 'coefficients' } }));

export default defineFormula({
  title: 'Plane in 3D',
  summary: 'Finds a plane’s equation, its distance from a point, and where a line crosses it.',
  about:
    'Define a plane by three points, by one point and a normal vector, or by the coefficients of ax + by + cz = d. With three points, the normal follows the right-hand rule in the order given. Add a point P to measure its distance from the plane and find its projection; the signed distance is positive on the side the normal points to. Add a direction as well to treat P as the start of a line and find where that line meets the plane. A negative t means the crossing lies behind P.',
  tags: [
    'plane equation',
    'plane from three points',
    'point to plane distance',
    'line plane intersection',
    'normal vector',
    '3d geometry',
    'ray plane intersection',
    'projection onto plane',
    'where does a line meet a plane',
  ],
  equation:
    'n = (B − A) × (C − A)\nn · (X − A) = 0 ⇔ ax + by + cz = d\ndistance = (n · P − d) ÷ |n|\nt = (d − n · P) ÷ (n · v); crossing = P + t v\nsin θ = |n · v| ÷ (|n| |v|)',
  sources: [
    {
      title: 'OpenStax Calculus Volume 3, 2.5 Equations of Lines and Planes in Space',
      url: 'https://openstax.org/books/calculus-volume-3/pages/2-5-equations-of-lines-and-planes-in-space',
    },
  ],
  inputs: {
    given: f.choice({
      label: 'Define the plane by',
      default: 'points',
      options: {
        points: 'Three points',
        normal: 'A point and a normal',
        coefficients: 'Coefficients ax + by + cz = d',
      },
    }),
    pointA: vec('Point A', { given: 'points' }),
    pointB: vec('Point B', { given: 'points' }),
    pointC: vec('Point C', { given: 'points' }),
    base: vec('Point on the plane', { given: 'normal' }),
    normalIn: vec('Normal vector', { given: 'normal' }),
    coefA: co('a'),
    coefB: co('b'),
    coefC: co('c'),
    coefD: co('d'),
    point: f.optional(
      f.text({
        label: 'Point P',
        help: 'Optional. x, y, z of a point to measure from.',
        maxLength: 100,
      }),
    ),
    direction: f.optional(
      f.text({
        label: 'Line direction from P',
        help: 'Optional. x, y, z of the direction vector.',
        maxLength: 100,
      }),
    ),
  },
  outputs: {
    equation: f.text({ label: 'Plane equation' }),
    normal: f.text({ label: 'Unit normal' }),
    general: f.text({ label: 'General form' }),
    origin: out('Distance from origin'),
    distance: maybe('Distance from P'),
    signed: maybe('Signed distance from P'),
    projection: maybeText('Projection of P on the plane'),
    relation: maybeText('Line and plane'),
    intersection: maybeText('Intersection point'),
    t: maybe('Parameter t', 'Intersection = P + t × direction.'),
    angle: f.optional(f.number({ label: 'Angle between line and plane', unit: '°', decimals: 2 })),
  },
  compute: (i) => {
    const get = (
      k: 'pointA' | 'pointB' | 'pointC' | 'base' | 'normalIn' | 'point' | 'direction',
      what: string,
    ) => {
      const s = i[k];
      check(s !== null && s.trim() !== '', `Enter ${what}.`, k);
      return readV3(s, k);
    };
    let n: V3;
    let d: number;
    let size = 1;
    if (i.given === 'points') {
      const A = get('pointA', 'point A');
      const u = minus(get('pointB', 'point B'), A);
      const v = minus(get('pointC', 'point C'), A);
      n = cross(u, v);
      check(
        norm(n) > 1e-12 * norm(u) * norm(v) && norm(n) > 0,
        'The three points lie on one line or coincide, so they don’t fix a plane.',
        'pointC',
      );
      d = dot(n, A);
      size = Math.max(1, norm(A), norm(u), norm(v));
    } else if (i.given === 'normal') {
      const A = get('base', 'a point on the plane');
      n = get('normalIn', 'the normal vector');
      check(norm(n) > 0, 'The normal vector can’t be zero.', 'normalIn');
      d = dot(n, A);
      size = Math.max(1, norm(A));
    } else {
      n = [
        need(i.coefA, 'coefA', 'coefficient a'),
        need(i.coefB, 'coefB', 'coefficient b'),
        need(i.coefC, 'coefC', 'coefficient c'),
      ];
      d = need(i.coefD, 'coefD', 'constant d');
      check(norm(n) > 0, 'a, b, and c can’t all be 0.', 'coefA');
    }
    const L = norm(n);
    d = clean(d, L * size);
    const u = scale(n, 1 / L);
    const d0 = d / L;
    // Keep the given orientation of the normal.
    const lead = n.find((c) => c !== 0)!;
    const flip = lead < 0 ? -1 : 1;
    const [a, b, c, e] = tidy([...n, d]).map((x) => x * flip || 0);
    const res = {
      equation: `${linear([
        [a, 'x'],
        [b, 'y'],
        [c, 'z'],
      ])} = ${show(e)}`,
      normal: tuple(tidyV(u, 1)),
      general: `${linear([
        [a, 'x'],
        [b, 'y'],
        [c, 'z'],
        [-e, ''],
      ])} = 0`,
      origin: Math.abs(d0),
      distance: null as number | null,
      signed: null as number | null,
      projection: null as string | null,
      relation: null as string | null,
      intersection: null as string | null,
      t: null as number | null,
      angle: null as number | null,
    };
    const hasDir = i.direction !== null && i.direction.trim() !== '';
    if (i.point === null || !i.point.trim()) {
      check(!hasDir, 'Enter point P as the start of the line.', 'point');
      return res;
    }
    const P = get('point', 'point P');
    const s = Math.max(size, norm(P), Math.abs(d0));
    const sd = clean(dot(u, P) - d0, s) || 0;
    res.distance = Math.abs(sd);
    res.signed = sd;
    res.projection = tuple(tidyV(along(P, u, -sd), s));
    if (hasDir) {
      const v = get('direction', 'the direction');
      const lv = norm(v);
      check(lv > 0, 'The direction vector can’t be zero.', 'direction');
      const cosang = clean(dot(u, v) / lv) || 0;
      res.angle = (Math.asin(Math.min(1, Math.abs(cosang))) * 180) / Math.PI;
      if (cosang === 0)
        res.relation = sd === 0 ? 'The line lies in the plane' : 'Parallel, no intersection';
      else {
        const t = -sd / (cosang * lv) || 0;
        res.relation = 'Intersects at one point';
        res.t = t;
        res.intersection = tuple(tidyV(along(P, v, t), s));
      }
    }
    return res;
  },
  examples: [
    {
      title: 'Slanted plane through three points',
      inputs: {
        pointA: '1, 0, 0',
        pointB: '0, 2, 0',
        pointC: '0, 0, 3',
        point: '3, 3, 3',
        direction: '-1, -1, -2',
      },
      outputs: {
        distance: 3.857142857,
        angle: 49.30360785,
        intersection: '(0.923077, 0.923077, -1.15385)',
        equation: '6x + 3y + 2z = 6',
      },
    },
    {
      title: 'Point and normal',
      inputs: {
        given: 'normal',
        base: '0, 0, 2',
        normalIn: '0, 0, 1',
        point: '4, 5, 7',
        direction: '1, 0, -1',
      },
      outputs: {
        equation: 'z = 2',
        distance: 5,
        projection: '(4, 5, 2)',
        intersection: '(9, 5, 2)',
        t: 5,
        angle: 45,
      },
    },
    {
      title: 'Line parallel to the plane',
      inputs: {
        given: 'coefficients',
        coefA: 2,
        coefB: -1,
        coefC: 2,
        coefD: 6,
        point: '0, 0, 0',
        direction: '1, 2, 0',
      },
      outputs: {
        signed: -2,
        relation: 'Parallel, no intersection',
        general: '2x - y + 2z - 6 = 0',
      },
    },
  ],
  refusals: [
    { inputs: { pointA: '0,0,0', pointB: '1,1,1', pointC: '2,2,2' }, message: 'one line' },
  ],
});
