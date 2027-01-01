import { check, clamp, defineFormula, f } from 'formulast';
import { along, cross, dot, maybe, minus, norm, tidyV, type V3 } from '../_shared/analytic';
import { clean, coord, MAX, need, out, tuple } from '../_shared/geo';

const z = (label: string) =>
  f.optional(f.number({ label, min: -MAX, max: MAX, when: { dims: '3d' } }));

export default defineFormula({
  title: 'Point-to-line distance',
  summary: 'Finds the shortest distance from a point to a line, ray, or segment in 2D or 3D.',
  about:
    'Define the line by two points A and B on it. For an infinite line, the distance is measured perpendicular to the line. For a segment, the nearest point stops at A or B, and for a ray it stops only at A, the starting end. The position t says where the perpendicular foot falls: 0 at A, 1 at B, and outside that range beyond the ends. In 2D the result also says which side of the line the point lies on when looking from A toward B.',
  tags: [
    'point to line distance',
    'distance from point to line',
    'point to segment distance',
    'closest point on line',
    'perpendicular distance',
    'projection',
    '3d distance',
    'how far is a point from a line',
  ],
  equation:
    't = ((P − A) · (B − A)) ÷ |B − A|²\nnearest = A + t(B − A)\ndistance to line = |(P − A) × (B − A)| ÷ |B − A|',
  sources: [{ title: 'C. Ericson, Real-Time Collision Detection (2005), section 5.1.2' }],
  inputs: {
    dims: f.choice({ label: 'Dimensions', default: '2d', options: { '2d': '2D', '3d': '3D' } }),
    shape: f.choice({
      label: 'Measure to',
      default: 'line',
      options: { line: 'Infinite line', segment: 'Segment A–B', ray: 'Ray from A through B' },
    }),
    px: coord('Point x'),
    py: coord('Point y'),
    pz: z('Point z'),
    ax: coord('A x'),
    ay: coord('A y'),
    az: z('A z'),
    bx: coord('B x'),
    by: coord('B y'),
    bz: z('B z'),
  },
  outputs: {
    distance: out('Distance'),
    nearest: f.text({ label: 'Nearest point' }),
    nx: out('Nearest x'),
    ny: out('Nearest y'),
    nz: maybe('Nearest z'),
    t: out('Position t', '0 at A and 1 at B, before clamping to a segment or ray.'),
    where: f.text({ label: 'Location' }),
    side: f.optional(f.text({ label: 'Side of the line' })),
    length: out('Length of A–B'),
  },
  compute: (i) => {
    const three = i.dims === '3d';
    const P: V3 = [i.px, i.py, three ? need(i.pz, 'pz', 'z of the point') : 0];
    const A: V3 = [i.ax, i.ay, three ? need(i.az, 'az', 'z of A') : 0];
    const B: V3 = [i.bx, i.by, three ? need(i.bz, 'bz', 'z of B') : 0];
    const d = minus(B, A);
    const L = norm(d);
    check(L > 0, 'A and B are the same point. Give two different points on the line.', 'bx');
    const w = minus(P, A);
    const t = dot(w, d) / (L * L);
    const tc = i.shape === 'segment' ? clamp(t, 0, 1) : i.shape === 'ray' ? Math.max(t, 0) : t;
    const s = Math.max(L, norm(w), ...A.map(Math.abs), ...P.map(Math.abs));
    const N = tidyV(tc === 1 ? B : along(A, d, tc), s) as V3;
    const c = cross(d, w);
    const perp = clean(norm(c) / L, Math.max(L, norm(w)));
    const distance = tc === t ? perp : norm(minus(P, N));
    return {
      distance,
      nearest: tuple(three ? N : N.slice(0, 2)),
      nx: N[0],
      ny: N[1],
      nz: three ? N[2] : null,
      t: t || 0,
      where: t < 0 ? 'Before A' : t > 1 ? 'Beyond B' : 'Between A and B',
      side: three
        ? null
        : perp === 0
          ? 'On the line'
          : c[2] > 0
            ? 'Left of A → B'
            : 'Right of A → B',
      length: L,
    };
  },
  examples: [
    {
      title: 'Distance to a diagonal line',
      inputs: { px: 2, py: 6, ax: 0, ay: 0, bx: 8, by: 4 },
      outputs: { distance: 4.472135955, nx: 4, ny: 2, t: 0.5 },
    },
    {
      title: 'Beyond the end of a segment',
      inputs: { shape: 'segment', px: 7, py: 5, ax: 0, ay: 1, bx: 4, by: 1 },
      outputs: { distance: 5, nx: 4, ny: 1, t: 1.75, where: 'Beyond B' },
    },
    {
      title: 'Behind the start of a ray',
      inputs: { shape: 'ray', px: -3, py: -4, ax: 0, ay: 0, bx: 5, by: 0 },
      outputs: { distance: 5, side: 'Right of A → B' },
    },
    {
      title: 'In three dimensions',
      inputs: { dims: '3d', px: 3, py: -1, pz: 4, ax: 1, ay: 0, az: 0, bx: 2, by: 2, bz: 2 },
      outputs: {
        distance: 3.726779962,
        nx: 1.888888889,
        ny: 1.777777778,
        t: 0.8888888889,
        nz: 1.777777778,
      },
    },
  ],
  refusals: [{ inputs: { px: 1, py: 1, ax: 0, ay: 0, bx: 0, by: 0 }, message: 'same point' }],
});
