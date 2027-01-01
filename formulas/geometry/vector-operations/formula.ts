import { check, defineFormula, degrees, f } from 'formulast';
import { angle, clean, out, tuple } from '../_shared/geo';

const vec = (label: string) =>
  f.list({
    label,
    help: 'Two or three components.',
    of: f.number({ label: 'Component', min: -1e9, max: 1e9 }),
    min: 2,
    max: 3,
  });
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export default defineFormula({
  title: 'Vector operations',
  summary: 'Computes the dot and cross products, angle, lengths, and sum of two vectors.',
  about:
    'Enter two vectors with two or three components each. The dot product is positive when they point roughly the same way and zero when perpendicular. The cross product of 3D vectors is perpendicular to both; for 2D vectors only its z component exists. The projection is the part of u that lies along v. The parallelogram area equals the length of the cross product.',
  tags: [
    'dot product',
    'cross product',
    'angle between vectors',
    'magnitude',
    'unit vector',
    'vector projection',
    'normalize',
    'linear algebra',
    'how to find vector magnitude',
  ],
  equation:
    'u · v = Σ uᵢvᵢ\n|u| = √(u · u)\nθ = acos(u · v ÷ (|u||v|))\nu × v = (u_y v_z − u_z v_y, u_z v_x − u_x v_z, u_x v_y − u_y v_x)\nproj = (u · v ÷ |v|²) v',
  inputs: { u: vec('Vector u'), v: vec('Vector v') },
  outputs: {
    dot: out('Dot product'),
    angle: angle('Angle between'),
    cross: f.text({ label: 'Cross product u × v' }),
    lengthU: out('Length of u'),
    lengthV: out('Length of v'),
    sum: f.text({ label: 'u + v' }),
    difference: f.text({ label: 'u − v' }),
    unitU: f.text({ label: 'Unit vector of u' }),
    unitV: f.text({ label: 'Unit vector of v' }),
    projection: f.text({ label: 'Projection of u onto v' }),
    area: out('Parallelogram area'),
    relation: f.text({ label: 'Relationship' }),
  },
  compute: ({ u, v }) => {
    check(u.length === v.length, 'Give both vectors the same number of components.', 'v');
    const n = u.length;
    const a = [u[0], u[1], u[2] ?? 0];
    const b = [v[0], v[1], v[2] ?? 0];
    const la = Math.hypot(...a);
    const lb = Math.hypot(...b);
    check(la > 0, 'u can’t be the zero vector.', 'u');
    check(lb > 0, 'v can’t be the zero vector.', 'v');
    const d = clean(dot(a, b), la * lb);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map(
      (x) => clean(x, la * lb),
    );
    const area = Math.hypot(...c);
    const w = (xs: number[]) => tuple(xs.slice(0, n));
    const k = d / (lb * lb);
    return {
      dot: d,
      angle: degrees(Math.atan2(area, d)),
      cross: n === 2 ? tuple([c[2]]).slice(1, -1) : tuple(c),
      lengthU: la,
      lengthV: lb,
      sum: w(a.map((x, i) => x + b[i])),
      difference: w(a.map((x, i) => x - b[i])),
      unitU: w(a.map((x) => x / la)),
      unitV: w(b.map((x) => x / lb)),
      projection: w(b.map((x) => x * k)),
      area,
      relation:
        d === 0
          ? 'Perpendicular'
          : area === 0
            ? d > 0
              ? 'Parallel'
              : 'Opposite'
            : d > 0
              ? 'Acute angle'
              : 'Obtuse angle',
    };
  },
  examples: [
    {
      title: 'Two 3D vectors',
      inputs: { u: [1, 2, 3], v: [4, -5, 6] },
      outputs: {
        dot: 12,
        cross: '(27, 6, -13)',
        angle: 68.56244697,
        lengthU: 3.741657387,
        area: 30.56141358,
        sum: '(5, -3, 9)',
      },
    },
    {
      title: 'Perpendicular in 2D',
      inputs: { u: [3, 4], v: [-4, 3] },
      outputs: { dot: 0, angle: 90, cross: '25', unitU: '(0.6, 0.8)', relation: 'Perpendicular' },
    },
    {
      title: 'Projection onto the x axis',
      inputs: { u: [2, 2], v: [5, 0] },
      outputs: { projection: '(2, 0)', angle: 45 },
    },
  ],
  refusals: [{ inputs: { u: [0, 0], v: [1, 1] }, message: 'zero vector' }],
});
