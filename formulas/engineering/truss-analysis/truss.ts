import { check, refuse } from 'formulast';
import { solveLinear } from '../_shared/w3-engineering-structure';

export type Hold = 'free' | 'pin' | 'roller' | 'wall';
export interface Joint {
  name: string;
  x: number;
  y: number;
  hold: Hold;
  fx: number;
  fy: number;
}
export interface Truss {
  joints: Joint[];
  bars: [number, number][];
}

export const MAX_JOINTS = 30;
export const MAX_BARS = 60;

const held = (h: Hold, d: number) => h === 'pin' || (d === 0 ? h === 'wall' : h === 'roller');

export type Shape = 'pratt' | 'howe' | 'warren' | 'roof';

/** A generated truss on a pin at the left and a roller at the right. */
export function generate(
  shape: Shape,
  span: number,
  depth: number,
  panels: number,
  load: number,
  onTop: boolean,
): Truss {
  const joints: Joint[] = [];
  const bars: [number, number][] = [];
  const add = (name: string, x: number, y: number) =>
    joints.push({ name, x, y, hold: 'free', fx: 0, fy: 0 }) - 1;
  const w = span / panels;
  const B: number[] = [];
  for (let i = 0; i <= panels; i++) B.push(add(`B${i}`, i === panels ? span : i * w, 0));
  joints[0].hold = 'pin';
  joints[panels].hold = 'roller';
  for (let i = 0; i < panels; i++) bars.push([B[i], B[i + 1]]);
  let top: number[];
  if (shape === 'warren') {
    top = [];
    for (let i = 0; i < panels; i++) {
      top.push(add(`T${i + 1}`, (i + 0.5) * w, depth));
      bars.push([B[i], top[i]], [top[i], B[i + 1]]);
      if (i) bars.push([top[i - 1], top[i]]);
    }
  } else {
    const T: number[] = [B[0]];
    for (let i = 1; i < panels; i++) {
      const y = shape === 'roof' ? depth * (1 - Math.abs((2 * i) / panels - 1)) : depth;
      T.push(add(`T${i}`, i * w, y));
    }
    T.push(B[panels]);
    top = T;
    for (let i = 0; i < panels; i++) bars.push([T[i], T[i + 1]]);
    for (let i = 1; i < panels; i++) bars.push([B[i], T[i]]);
    for (let i = 1; i < panels - 1; i++) {
      const left = 2 * i + 1 < panels;
      // Diagonals that descend toward midspan carry tension in a Pratt truss.
      const down = shape === 'pratt' ? left : !left;
      bars.push(down ? [T[i], B[i + 1]] : [B[i], T[i + 1]]);
    }
  }
  const chord = onTop || shape === 'roof' ? top : B;
  const first = joints[chord[0]].x;
  const last = joints[chord[chord.length - 1]].x;
  chord.forEach((j, i) => {
    const a = i ? joints[chord[i - 1]].x : first;
    const b = i < chord.length - 1 ? joints[chord[i + 1]].x : last;
    joints[j].fy = (-load * (b - a)) / 2 / (last - first);
  });
  return { joints, bars };
}

export interface Solved {
  forces: number[];
  lengths: number[];
  rx: number[];
  ry: number[];
  /** Displacements per unit axial rigidity EA. */
  ux: number[];
  uy: number[];
  redundant: number;
}

export function analyze({ joints, bars }: Truss): Solved {
  const n = joints.length;
  const dof = new Int32Array(2 * n).fill(-1);
  let free = 0;
  let r = 0;
  joints.forEach((j, i) => {
    for (let d = 0; d < 2; d++)
      if (held(j.hold, d)) r++;
      else dof[2 * i + d] = free++;
  });
  const geo = bars.map(([a, b]) => {
    const dx = joints[b].x - joints[a].x;
    const dy = joints[b].y - joints[a].y;
    const L = Math.hypot(dx, dy);
    return { L, c: dx / L, s: dy / L, ids: [2 * a, 2 * a + 1, 2 * b, 2 * b + 1] };
  });
  const degree = new Array<number>(n).fill(0);
  for (const [a, b] of bars) {
    degree[a]++;
    degree[b]++;
  }
  const loose = degree.indexOf(0);
  if (loose >= 0)
    refuse(`Joint ${joints[loose].name} has no members. Connect it or remove it.`, 'members');
  check(
    r >= 3,
    'The truss is unstable: it needs at least three restraints, such as one pin and one roller.',
    'joints',
  );
  const redundant = bars.length + r - 2 * n;
  check(
    redundant >= 0,
    `The truss is unstable: ${bars.length} members and ${r} restraints can’t hold ${n} joints. Add at least ${-redundant} more member${redundant < -1 ? 's' : ''} or restraint${redundant < -1 ? 's' : ''}.`,
    'members',
  );

  const mean = geo.reduce((t, g) => t + g.L, 0) / geo.length;
  const assemble = (unit: boolean) => {
    const K = new Float64Array(free * free);
    for (const g of geo) {
      const k = unit ? 1 : mean / g.L;
      const v = [g.c, g.s, -g.c, -g.s];
      for (let p = 0; p < 4; p++) {
        const i = dof[g.ids[p]];
        if (i < 0) continue;
        for (let q = 0; q < 4; q++) {
          const j = dof[g.ids[q]];
          if (j >= 0) K[i * free + j] += k * v[p] * v[q];
        }
      }
    }
    return K;
  };
  check(
    free > 0,
    'Every joint is pinned in place, so no member can carry load. Free at least one joint.',
    'joints',
  );
  const stuck = { at: 0 };
  if (!solveLinear(assemble(true), new Float64Array(free), free, 1e-6, stuck)) {
    const at = dof.indexOf(stuck.at);
    const j = joints[at >> 1];
    refuse(
      `The truss is unstable: part of it can move freely${at >= 0 ? ` near joint ${j.name}` : ''}. Add a diagonal to any four-sided panel, brace joints where members meet in a straight line, and check that the supports stop sliding and rotation.`,
      'members',
    );
  }
  const F = new Float64Array(free);
  joints.forEach((j, i) => {
    if (dof[2 * i] >= 0) F[dof[2 * i]] = j.fx;
    if (dof[2 * i + 1] >= 0) F[dof[2 * i + 1]] = j.fy;
  });
  const u = solveLinear(assemble(false), F, free, 0);
  check(u, 'The truss is unstable or too ill-conditioned to solve.', 'members');
  const disp = (id: number) => (dof[id] >= 0 ? u[dof[id]] : 0);
  const rx = joints.map((j) => -j.fx);
  const ry = joints.map((j) => -j.fy);
  const forces = geo.map((g, m) => {
    const [a, b] = bars[m];
    const e = (disp(2 * b) - disp(2 * a)) * g.c + (disp(2 * b + 1) - disp(2 * a + 1)) * g.s;
    const t = (e * mean) / g.L;
    rx[a] -= t * g.c;
    ry[a] -= t * g.s;
    rx[b] += t * g.c;
    ry[b] += t * g.s;
    return t;
  });
  return {
    forces,
    lengths: geo.map((g) => g.L),
    rx: rx.map((v, i) => (held(joints[i].hold, 0) ? v : 0)),
    ry: ry.map((v, i) => (held(joints[i].hold, 1) ? v : 0)),
    ux: joints.map((_, i) => disp(2 * i) * mean),
    uy: joints.map((_, i) => disp(2 * i + 1) * mean),
    redundant,
  };
}
