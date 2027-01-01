import { check, defineFormula, f } from 'formulast';
import { cosSin, norm, readV3, tidyV, type V3 } from '../_shared/analytic';
import { clean, need, show } from '../_shared/geo';

type M = number[][];
const mul = (A: M, B: M): M =>
  A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const eye = (): M => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

function about(axis: number, deg: number): M {
  const [c, s] = cosSin(deg);
  const R = eye();
  const i = (axis + 1) % 3;
  const j = (axis + 2) % 3;
  R[i][i] = c;
  R[i][j] = -s;
  R[j][i] = s;
  R[j][j] = c;
  return R;
}
function axisAngle(u: V3, deg: number): M {
  const [c, s] = cosSin(deg);
  const t = 1 - c;
  const [x, y, z] = u;
  return [
    [c + x * x * t, x * y * t - z * s, x * z * t + y * s],
    [y * x * t + z * s, c + y * y * t, y * z * t - x * s],
    [z * x * t - y * s, z * y * t + x * s, c + z * z * t],
  ];
}
const fromQuat = ([w, x, y, z]: number[]): M => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
];
/** [w, x, y, z] with w ≥ 0. */
function toQuat(R: M): number[] {
  const tr = R[0][0] + R[1][1] + R[2][2];
  const cand = [tr, R[0][0], R[1][1], R[2][2]];
  const k = cand.indexOf(Math.max(...cand));
  let q: number[];
  if (k === 0) q = [1 + tr, R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]];
  else {
    const i = k - 1;
    const j = (i + 1) % 3;
    const l = (j + 1) % 3;
    q = [0, 0, 0, 0];
    q[i + 1] = 1 - tr + 2 * R[i][i];
    q[j + 1] = R[j][i] + R[i][j];
    q[l + 1] = R[l][i] + R[i][l];
    q[0] = R[l][j] - R[j][l];
  }
  const n = Math.hypot(...q);
  q = q.map((v) => clean(v / n) || 0);
  const lead = q.find((v) => v !== 0)!;
  return lead < 0 ? q.map((v) => -v || 0) : q;
}

/** Intrinsic angles in radians for axes i, j, k. */
function toEuler(R: M, [i, j, k]: number[]) {
  const sym = i === k;
  const l = sym ? 3 - i - j : k;
  const sign = (j - i + 3) % 3 === 1 ? 1 : -1;
  let a: number;
  let b: number;
  let c: number;
  let locked: boolean;
  if (sym) {
    b = Math.atan2(Math.hypot(R[i][j], R[i][l]), R[i][i]);
    locked = Math.hypot(R[i][j], R[i][l]) < 1e-7;
    if (locked) {
      a = Math.atan2(sign * R[l][j], R[j][j]);
      c = 0;
    } else {
      a = Math.atan2(R[j][i], -sign * R[l][i]);
      c = Math.atan2(R[i][j], sign * R[i][l]);
    }
  } else {
    const cb = Math.hypot(R[i][i], R[i][j]);
    b = Math.atan2(sign * R[i][l], cb);
    locked = cb < 1e-7;
    if (locked) {
      a = Math.atan2(sign * R[l][j], R[j][j]);
      c = 0;
    } else {
      a = Math.atan2(-sign * R[j][l], R[l][l]);
      c = Math.atan2(-sign * R[i][j], R[i][i]);
    }
  }
  return { angles: [a, b, c], locked };
}

const ORDERS = ['ZYX', 'XYZ', 'ZXY', 'YXZ', 'YZX', 'XZY', 'ZYZ', 'ZXZ', 'XYX', 'XZX', 'YXY', 'YZY'];
const options = Object.fromEntries(ORDERS.map((o) => [o.toLowerCase(), o.split('').join('-')]));

const num = (label: string, from: string, lim = 1e6, unit?: string) =>
  f.optional(f.number({ label, min: -lim, max: lim, unit, when: { from } }));

function readNums(text: string, count: number, field: string) {
  const parts = text
    .replace(/[[\]()]/g, ' ')
    .replace(/−/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  const v = parts.map((p) => (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(p) ? Number(p) : NaN));
  check(
    v.length === count && v.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e9),
    `Enter ${count} numbers.`,
    field,
  );
  return v;
}

export default defineFormula({
  title: '3D rotation conversion',
  summary:
    'Converts a 3D rotation among Euler angles, a quaternion, axis and angle, and a rotation matrix.',
  about:
    'All forms describe the same active, right-handed rotation of a column vector, v′ = R v. Euler angles depend on the order of the axes and on whether each turn is about the object’s own moving axes (intrinsic) or the fixed world axes (extrinsic). Aerospace yaw, pitch, roll is intrinsic Z-Y-X, which equals extrinsic X-Y-Z with the angles reversed. The axis order and convention apply both to Euler input and to the Euler output. At gimbal lock the third angle is set to 0. Quaternions are normalized and reported with w ≥ 0, and the axis-angle form keeps the angle between 0° and 180°.',
  tags: [
    'euler angles',
    'quaternion',
    'rotation matrix',
    'axis angle',
    'roll pitch yaw',
    'quaternion to euler',
    'euler to quaternion',
    'rotation vector',
    'gimbal lock',
    'convert rotation',
  ],
  equation:
    'intrinsic ABC: R = R_A(α) R_B(β) R_C(γ)\nextrinsic ABC: R = R_C(γ) R_B(β) R_A(α)\nq = (cos(θ/2), u sin(θ/2))\nR = I cos θ + [u]× sin θ + u uᵀ(1 − cos θ)',
  sources: [
    {
      title:
        'J. Diebel, Representing Attitude: Euler Angles, Unit Quaternions, and Rotation Vectors (2006)',
    },
    {
      title: 'SciPy reference: scipy.spatial.transform.Rotation',
      url: 'https://docs.scipy.org/doc/scipy/reference/generated/scipy.spatial.transform.Rotation.html',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Convert from',
      default: 'euler',
      options: {
        euler: 'Euler angles',
        quaternion: 'Quaternion',
        axis: 'Axis and angle',
        matrix: 'Rotation matrix',
      },
    }),
    order: f.choice({ label: 'Euler axis order', default: 'zyx', options }),
    frame: f.choice({
      label: 'Euler convention',
      default: 'intrinsic',
      options: { intrinsic: 'Intrinsic (moving axes)', extrinsic: 'Extrinsic (fixed axes)' },
    }),
    angle1: num('First angle', 'euler', 1e6, '°'),
    angle2: num('Second angle', 'euler', 1e6, '°'),
    angle3: num('Third angle', 'euler', 1e6, '°'),
    qw: num('w', 'quaternion'),
    qx: num('x', 'quaternion'),
    qy: num('y', 'quaternion'),
    qz: num('z', 'quaternion'),
    axisIn: f.optional(
      f.text({ label: 'Axis', help: 'x, y, z', maxLength: 100, when: { from: 'axis' } }),
    ),
    turn: num('Angle', 'axis', 1e6, '°'),
    matrixIn: f.optional(
      f.text({
        label: 'Matrix',
        help: 'Three rows of three numbers.',
        multiline: true,
        maxLength: 400,
        when: { from: 'matrix' },
      }),
    ),
  },
  outputs: {
    euler: f.text({ label: 'Euler angles' }),
    quaternion: f.text({ label: 'Quaternion (w, x, y, z)' }),
    axisAngle: f.text({ label: 'Axis and angle' }),
    matrix: f.text({ label: 'Rotation matrix' }),
    e1: f.number({ label: 'First Euler angle', unit: '°' }),
    e2: f.number({ label: 'Second Euler angle', unit: '°' }),
    e3: f.number({ label: 'Third Euler angle', unit: '°' }),
    w: f.number({ label: 'w' }),
    x: f.number({ label: 'x' }),
    y: f.number({ label: 'y' }),
    z: f.number({ label: 'z' }),
    rotvec: f.text({ label: 'Rotation vector (rad)' }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const seq = [...i.order].map((ch) => 'xyz'.indexOf(ch));
    const ext = i.frame === 'extrinsic';
    let R: M;
    const notes: string[] = [];
    if (i.from === 'euler') {
      const a = [
        need(i.angle1, 'angle1', 'first angle'),
        need(i.angle2, 'angle2', 'second angle'),
        need(i.angle3, 'angle3', 'third angle'),
      ];
      R = eye();
      seq.forEach((ax, n) => {
        R = ext ? mul(about(ax, a[n]), R) : mul(R, about(ax, a[n]));
      });
    } else if (i.from === 'quaternion') {
      const q = [
        need(i.qw, 'qw', 'w'),
        need(i.qx, 'qx', 'x'),
        need(i.qy, 'qy', 'y'),
        need(i.qz, 'qz', 'z'),
      ];
      const n = Math.hypot(...q);
      check(n > 1e-12, 'The quaternion can’t be all zeros.', 'qw');
      if (Math.abs(n - 1) > 1e-4)
        notes.push(`The quaternion had length ${show(n)} and was normalized.`);
      R = fromQuat(q.map((v) => v / n));
    } else if (i.from === 'axis') {
      check(i.axisIn !== null, 'Enter the axis.', 'axisIn');
      const u = readV3(i.axisIn, 'axisIn');
      const n = norm(u);
      check(n > 1e-12, 'The axis can’t be the zero vector.', 'axisIn');
      R = axisAngle(u.map((v) => v / n) as V3, need(i.turn, 'turn', 'angle'));
    } else {
      check(i.matrixIn !== null, 'Enter the matrix.', 'matrixIn');
      const v = readNums(i.matrixIn, 9, 'matrixIn');
      R = [v.slice(0, 3), v.slice(3, 6), v.slice(6, 9)];
      let err = 0;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          err = Math.max(
            err,
            Math.abs(R[r][0] * R[c][0] + R[r][1] * R[c][1] + R[r][2] * R[c][2] - (r === c ? 1 : 0)),
          );
      const det =
        R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) -
        R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) +
        R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
      check(
        err < 0.01 && det > 0,
        'That isn’t a rotation matrix: its rows must be perpendicular unit vectors forming a right-handed frame.',
        'matrixIn',
      );
      R = fromQuat(toQuat(R));
    }
    const q = toQuat(R);
    // An extrinsic sequence is the intrinsic one on the inverse rotation, with signs flipped.
    const { angles, locked } = toEuler(ext ? R.map((_, r) => R.map((row) => row[r])) : R, seq);
    if (locked)
      notes.push(
        'Gimbal lock: only the combination of the outer angles is defined, so the third is set to 0.',
      );
    let g = ext ? angles.map((r) => -r) : angles;
    if (ext && seq[0] === seq[2]) {
      const wrapPi = (r: number) =>
        r > Math.PI ? r - 2 * Math.PI : r <= -Math.PI ? r + 2 * Math.PI : r;
      g = locked ? [g[0], -g[1], 0] : [wrapPi(g[0] + Math.PI), -g[1], wrapPi(g[2] + Math.PI)];
    }
    const e = g.map((r) => clean((r * 180) / Math.PI, 10) || 0);
    const s = Math.hypot(q[1], q[2], q[3]);
    const th = 2 * Math.atan2(s, q[0]);
    const u = s === 0 ? [1, 0, 0] : q.slice(1).map((v) => v / s);
    const list = (v: number[]) => `(${v.map((x) => show(clean(x) || 0)).join(', ')})`;
    return {
      euler: e.map((v, n) => `${'XYZ'[seq[n]]} ${show(v)}°`).join(', '),
      quaternion: list(q),
      axisAngle: `${show((th * 180) / Math.PI)}° about ${list(u)}`,
      matrix: R.map((r) => tidyV(r, 1).map(show).join('  ')).join('\n'),
      e1: e[0],
      e2: e[1],
      e3: e[2],
      w: q[0],
      x: q[1],
      y: q[2],
      z: q[3],
      rotvec: list(u.map((v) => v * th)),
      note: notes.length ? notes.join(' ') : null,
    };
  },
  examples: [
    {
      title: 'Yaw, pitch, and roll',
      inputs: { angle1: 30, angle2: 20, angle3: 10 },
      outputs: {
        e1: 30,
        e2: 20,
        e3: 10,
        w: 0.9515485246,
        x: 0.03813457647,
        y: 0.1893078574,
        z: 0.2392983377,
      },
    },
    {
      title: 'Extrinsic X-Y-Z',
      inputs: { order: 'xyz', frame: 'extrinsic', angle1: 15, angle2: -40, angle3: 70 },
      outputs: {
        e1: 15,
        e2: -40,
        e3: 70,
        w: 0.7375598677,
        x: 0.2949690774,
        y: -0.2074179055,
        z: 0.570943515,
      },
    },
    {
      title: 'Quaternion to classic Z-Y-Z',
      inputs: { from: 'quaternion', order: 'zyz', qw: 0.8, qx: 0.2, qy: -0.4, qz: 0.4 },
      outputs: { e1: -126.8698976, e2: 53.13010235, e3: 180, w: 0.8, x: 0.2, y: -0.4, z: 0.4 },
    },
    {
      title: 'Quarter turn about z',
      inputs: { from: 'axis', axisIn: '0, 0, 1', turn: 90 },
      outputs: { e1: 90, e2: 0, e3: 0, w: Math.SQRT1_2, x: 0, y: 0, z: Math.SQRT1_22 },
    },
    {
      title: 'Half turn from a matrix',
      inputs: {
        from: 'matrix',
        order: 'xzx',
        frame: 'extrinsic',
        matrixIn: '0 1 0\n1 0 0\n0 0 -1',
      },
      outputs: { e1: 180, e2: 90, e3: 0, w: 0, x: Math.SQRT1_2, y: Math.SQRT1_22, z: 0 },
    },
  ],
  refusals: [
    { inputs: { from: 'matrix', matrixIn: '1 0 0\n0 1 0\n0 0 -1' }, message: 'rotation matrix' },
  ],
});
