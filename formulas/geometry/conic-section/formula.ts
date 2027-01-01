import { check, defineFormula, f, steps } from 'formulast';
import { linear, maybe, maybeText } from '../_shared/analytic';
import { clean, out, show, tuple } from '../_shared/geo';

type P = [number, number];
const coef = (label: string) => f.number({ label, min: -1e6, max: 1e6, default: 0 });
const go = (p: P, d: P, t: number): P => [p[0] + d[0] * t, p[1] + d[1] * t];
const lineText = (p: P, d: P, s: number) => {
  let [a, b] = [d[1], -d[0]];
  if (clean(a) < 0 || (clean(a) === 0 && b < 0)) [a, b] = [-a, -b];
  return `${linear([
    [clean(a), 'x'],
    [clean(b), 'y'],
  ])} = ${show(clean(a * p[0] + b * p[1], s))}`;
};
const deg = (d: P) => {
  let t = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  if (t < 0) t += 360;
  return t >= 360 - 1e-10 ? 0 : t;
};

export default defineFormula({
  title: 'Conic section',
  summary:
    'Identifies the conic described by Ax² + Bxy + Cy² + Dx + Ey + F = 0 and finds its foci and axes.',
  about:
    'Move every term to one side so the equation equals 0, then enter the six coefficients. The curve is analyzed by rotating to its principal axes, so tilted conics with an xy term work too. For an ellipse or hyperbola the axis angle is that of the major or transverse axis, between 0° and 180°; for a parabola it is the direction the curve opens. Degenerate cases, such as a single point or a pair of lines, are named as well. The reduced equation is written in coordinates X and Y along the curve’s own axes.',
  tags: [
    'conic sections',
    'conic',
    'ellipse',
    'parabola',
    'hyperbola',
    'eccentricity',
    'focus and directrix',
    'general conic equation',
    'rotated conic',
    'what conic is this equation',
  ],
  equation:
    'Δ = B² − 4AC: < 0 ellipse, = 0 parabola, > 0 hyperbola\nrotation θ = ½ atan2(B, A − C)\nellipse: c² = a² − b²; hyperbola: c² = a² + b²; e = c/a\nparabola: Y² = 4pX',
  sources: [
    {
      title: 'OpenStax Precalculus 2e, 10.4 Rotation of Axes',
      url: 'https://openstax.org/books/precalculus-2e/pages/10-4-rotation-of-axes',
    },
    {
      title:
        'J. W. Harris and H. Stocker, Handbook of Mathematics and Computational Science (1998), section 8.5',
    },
  ],
  inputs: {
    coefA: coef('A (x²)'),
    coefB: coef('B (xy)'),
    coefC: coef('C (y²)'),
    coefD: coef('D (x)'),
    coefE: coef('E (y)'),
    coefF: coef('F (constant)'),
  },
  outputs: {
    kind: f.text({ label: 'Conic' }),
    eccentricity: maybe('Eccentricity'),
    center: maybeText('Center'),
    vertex: maybeText('Vertices'),
    foci: maybeText('Foci'),
    semiMajor: maybe(
      'Semi-major axis (a)',
      'Semi-transverse axis for a hyperbola, radius for a circle.',
    ),
    semiMinor: maybe('Semi-minor axis (b)', 'Semi-conjugate axis for a hyperbola.'),
    focal: maybe(
      'Focal distance',
      'From the center to a focus, or from the vertex for a parabola.',
    ),
    latus: maybe('Latus rectum length'),
    rotation: f.optional(f.number({ label: 'Axis angle', unit: '°', decimals: 2 })),
    lines: maybeText('Directrices'),
    asymptotes: maybeText('Asymptotes'),
    canonical: maybeText(
      'Reduced equation',
      'In the curve’s own axes X and Y, or the lines of a degenerate conic.',
    ),
    discriminant: out('Discriminant B² − 4AC'),
    points: f.table({
      label: 'Key points',
      columns: { name: f.text({ label: 'Point' }), x: out('x'), y: out('y') },
    }),
    curve: f.table({
      label: 'Curve points',
      columns: { part: f.integer({ label: 'Part' }), x: out('x'), y: out('y') },
    }),
  },
  compute: ({ coefA: A, coefB: B, coefC: C, coefD: D, coefE: E, coefF: F }) => {
    const S = Math.max(Math.abs(A), Math.abs(B), Math.abs(C));
    check(S > 0, 'At least one of A, B, and C must be nonzero for a conic.', 'coefA');
    check(
      [A, B, C, D, E, F].every((v) => v === 0 || Math.abs(v) >= 1e-9),
      'Keep nonzero coefficients at least 1e-9 in size.',
    );
    // Eigen-decomposition of [[A, B/2], [B/2, C]].
    const th = 0.5 * Math.atan2(B, A - C);
    const u: P = [clean(Math.cos(th)), clean(Math.sin(th))];
    const v: P = [-u[1] || 0, u[0]];
    const mean = (A + C) / 2;
    const rad = Math.hypot((A - C) / 2, B / 2);
    const big = mean >= 0 ? mean + rad : mean - rad;
    const small = (A * C - (B * B) / 4) / big;
    let l1 = mean >= 0 ? big : small;
    let l2 = mean >= 0 ? small : big;
    const eps = 1e-10 * Math.abs(big);
    if (Math.abs(l1) < eps) l1 = 0;
    if (Math.abs(l2) < eps) l2 = 0;
    const d1 = D * u[0] + E * u[1];
    const d2 = D * v[0] + E * v[1];

    const r = {
      kind: '',
      eccentricity: null as number | null,
      center: null as string | null,
      vertex: null as string | null,
      foci: null as string | null,
      semiMajor: null as number | null,
      semiMinor: null as number | null,
      focal: null as number | null,
      latus: null as number | null,
      rotation: null as number | null,
      lines: null as string | null,
      asymptotes: null as string | null,
      canonical: null as string | null,
      discriminant: clean(B * B - 4 * A * C, S * S) || 0,
      points: [] as { name: string; x: number; y: number }[],
      curve: [] as { part: number; x: number; y: number }[],
    };
    let s = 1;
    const fix = (p: P): P => [clean(p[0], s) || 0, clean(p[1], s) || 0];
    const mark = (name: string, ps: P[]) => {
      for (const p of ps) {
        const [x, y] = fix(p);
        r.points.push({ name, x, y });
      }
      return ps.map((p) => tuple(fix(p))).join(' and ');
    };
    const draw = (part: number, ps: P[]) => {
      for (const [x, y] of ps) r.curve.push({ part, x, y });
    };
    const seg = (part: number, p: P, d: P, len: number) =>
      draw(part, [go(p, d, -len), go(p, d, len)]);

    if (l1 === 0 || l2 === 0) {
      // Parabolic family: l Y² + g X + h Y + F = 0.
      const [l, ax, ay, g, h] = l1 === 0 ? [l2, u, v, d1, d2] : [l1, v, u, d2, d1];
      const y0 = -h / (2 * l);
      const k = F - (h * h) / (4 * l);
      const base = go([0, 0], ay, y0);
      if (Math.abs(g) <= 1e-10 * Math.max(Math.abs(D), Math.abs(E), Math.abs(l) * 1e-3)) {
        const w2 = -k / l;
        const tol = 1e-10 * (Math.abs(F) + Math.abs((h * h) / (4 * l)) + Math.abs(l) * 1e-6);
        s = Math.max(1, Math.abs(y0));
        if (Math.abs(k) <= tol) {
          r.kind = 'Degenerate: a single line';
          r.canonical = lineText(base, ax, s);
          seg(1, base, ax, 5);
        } else if (w2 > 0) {
          const w = Math.sqrt(w2);
          r.kind = 'Degenerate: two parallel lines';
          const ps = [go(base, ay, w), go(base, ay, -w)];
          r.canonical = ps.map((p) => lineText(p, ax, s)).join('; ');
          ps.forEach((p, n) => {
            seg(n + 1, p, ax, Math.max(5, 3 * w));
          });
        } else r.kind = 'Degenerate: no real points';
        return r;
      }
      const V = go(base, ax, -k / g);
      const p = Math.abs(g / (4 * l));
      const dir: P = -g / l > 0 ? ax : [-ax[0], -ax[1]];
      s = Math.max(p, Math.abs(V[0]), Math.abs(V[1]));
      r.kind = 'Parabola';
      r.eccentricity = 1;
      r.vertex = mark('Vertex', [V]);
      r.foci = mark('Focus', [go(V, dir, p)]);
      r.focal = p;
      r.latus = 4 * p;
      r.rotation = deg(dir);
      r.lines = lineText(go(V, dir, -p), ay, s);
      r.canonical = `Y² = ${linear([[4 * p, 'X']])}`;
      draw(
        1,
        steps(-5 * p, 5 * p, 61).map((y) => go(go(V, dir, (y * y) / (4 * p)), ay, y)),
      );
      return r;
    }

    const c1 = -d1 / (2 * l1);
    const c2 = -d2 / (2 * l2);
    const O = go(go([0, 0], u, c1), v, c2);
    const shift = (d1 * d1) / (4 * l1) + (d2 * d2) / (4 * l2);
    const K = shift - F; // l1 X² + l2 Y² = K
    const zero =
      Math.abs(K) <= 1e-10 * Math.max(Math.abs(F), Math.abs(shift), Math.abs(big) * 1e-6);
    s = Math.max(1, Math.abs(O[0]), Math.abs(O[1]));
    r.center = mark('Center', [O]);
    const ellipse = l1 * l2 > 0;
    if (zero) {
      if (ellipse) {
        r.kind = 'Degenerate: a single point';
        return r;
      }
      r.kind = 'Degenerate: two intersecting lines';
      const m = Math.sqrt(-l1 / l2);
      const ds: P[] = [go(u, v, m), go(u, v, -m)].map((d) => {
        const n = Math.hypot(d[0], d[1]);
        return [d[0] / n, d[1] / n];
      });
      r.canonical = ds.map((d) => lineText(O, d, s)).join('; ');
      ds.forEach((d, n) => {
        seg(n + 1, O, d, 5);
      });
      return r;
    }
    const q1 = K / l1;
    const q2 = K / l2;
    if (ellipse && q1 < 0) {
      r.kind = 'Imaginary ellipse (no real points)';
      return r;
    }
    const first = q1 >= q2;
    let ax: P = first ? u : v;
    if (ax[1] < -1e-12 || (Math.abs(ax[1]) <= 1e-12 && ax[0] < 0)) ax = [-ax[0], -ax[1]];
    const ay: P = [-ax[1], ax[0]];
    const a = Math.sqrt(first ? q1 : q2);
    const b = Math.sqrt(Math.abs(first ? q2 : q1));
    s = Math.max(a, Math.abs(O[0]), Math.abs(O[1]));
    const at = (x: number, y: number) => go(go(O, ax, x), ay, y);
    const pair = (t: number) => [at(t, 0), at(-t, 0)];
    if (ellipse && Math.abs(a - b) <= 1e-9 * a) {
      r.kind = 'Circle';
      r.eccentricity = 0;
      r.semiMajor = a;
      r.canonical = `X² + Y² = ${show(a * a)}`;
      draw(
        1,
        steps(0, 2 * Math.PI, 73).map((t) => at(a * Math.cos(t), a * Math.sin(t))),
      );
      return r;
    }
    const c = Math.sqrt(ellipse ? a * a - b * b : a * a + b * b);
    r.kind = ellipse ? 'Ellipse' : 'Hyperbola';
    r.eccentricity = c / a;
    r.semiMajor = a;
    r.semiMinor = b;
    r.focal = c;
    r.latus = (2 * b * b) / a;
    const rot = deg(ax);
    r.rotation = rot >= 180 - 1e-9 ? 0 : rot;
    r.vertex = mark('Vertex', pair(a));
    r.foci = mark('Focus', pair(c));
    r.lines = pair((a * a) / c)
      .map((p) => lineText(p, ay, s))
      .join('; ');
    r.canonical = `X²/${show(a * a)} ${ellipse ? '+' : '-'} Y²/${show(b * b)} = 1`;
    if (ellipse)
      draw(
        1,
        steps(0, 2 * Math.PI, 73).map((t) => at(a * Math.cos(t), b * Math.sin(t))),
      );
    else {
      const ds: P[] = [1, -1].map((sg) => {
        const d = go([ax[0] * a, ax[1] * a], ay, sg * b);
        return [d[0] / c, d[1] / c];
      });
      r.asymptotes = ds.map((d) => lineText(O, d, s)).join('; ');
      const T = Math.acosh(Math.max(2.5, (1.6 * c) / a));
      [1, -1].forEach((sg, n) => {
        draw(
          n + 1,
          steps(-T, T, 41).map((t) => at(sg * a * Math.cosh(t), b * Math.sinh(t))),
        );
      });
      ds.forEach((d, n) => {
        seg(n + 3, O, d, c * Math.cosh(T));
      });
    }
    return r;
  },
  examples: [
    {
      title: 'Tilted ellipse',
      inputs: { coefA: 5, coefB: -6, coefC: 5, coefD: 2, coefE: -14, coefF: 5 },
      outputs: {
        kind: 'Ellipse',
        semiMajor: 2,
        semiMinor: 1,
        focal: 1.732050808,
        eccentricity: 0.8660254038,
        rotation: 45,
        center: '(1, 2)',
      },
    },
    {
      title: 'Hyperbola',
      inputs: { coefA: 16, coefC: -9, coefD: -32, coefE: 18, coefF: -137 },
      outputs: {
        kind: 'Hyperbola',
        semiMajor: 3,
        semiMinor: 4,
        focal: 5,
        eccentricity: 1.666666667,
        rotation: 0,
        center: '(1, 1)',
        foci: '(6, 1) and (-4, 1)',
      },
    },
    {
      title: 'Rectangular hyperbola xy = 1',
      inputs: { coefB: 1, coefF: -1 },
      outputs: {
        kind: 'Hyperbola',
        semiMajor: 1.414213562,
        semiMinor: 1.414213562,
        focal: 2,
        eccentricity: 1.414213562,
        rotation: 45,
        center: '(0, 0)',
      },
    },
    {
      title: 'Parabola opening downward',
      inputs: { coefA: 1, coefD: -4, coefE: 8, coefF: -20 },
      outputs: {
        kind: 'Parabola',
        vertex: '(2, 3)',
        foci: '(2, 1)',
        focal: 2,
        rotation: 270,
        lines: 'y = 5',
      },
    },
    {
      title: 'Rotated parabola',
      inputs: { coefA: 9, coefB: -24, coefC: 16, coefD: -80, coefE: -60 },
      outputs: { kind: 'Parabola', vertex: '(0, 0)', foci: '(0.8, 0.6)', focal: 1 },
    },
    {
      title: 'Circle',
      inputs: { coefA: 1, coefC: 1, coefD: -6, coefE: 4, coefF: -12 },
      outputs: { kind: 'Circle', center: '(3, -2)', semiMajor: 5 },
    },
    {
      title: 'Two crossing lines',
      inputs: { coefA: 1, coefC: -1 },
      outputs: { kind: 'Degenerate: two intersecting lines' },
    },
  ],
  refusals: [{ inputs: { coefD: 1, coefE: 2 }, message: 'nonzero' }],
});
