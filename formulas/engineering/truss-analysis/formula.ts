import { check, defineFormula, f, refuse } from 'formulast';
import {
  CAUTION,
  clean,
  conv,
  input,
  output,
  type Quantity,
  TIE,
  unitsInput,
} from '../_shared/w3-engineering-structure';
import { analyze, generate, type Hold, MAX_BARS, MAX_JOINTS, type Truss } from './truss';

const HOLDS = {
  free: 'None',
  pin: 'Pin',
  roller: 'Roller on floor',
  wall: 'Roller on wall',
} as const;
const preset = { shape: { not: 'custom' } };
const custom = { shape: 'custom' };
const name = (label: string) => f.text({ label, maxLength: 12 });
const coord = (label: string) => input(label, 'length', -1000, 1000);
const load = (label: string) => input(label, 'force', -1e6, 1e6, { default: 0 });
const outName = (label: string) => f.text({ label, maxLength: 30 });

function build(i: {
  joints: { name: string; x: number; y: number; support: Hold }[];
  members: string;
  loads: { joint: string; down: number; right: number }[];
}): Truss {
  const at = new Map<string, number>();
  const t: Truss = { joints: [], bars: [] };
  for (const j of i.joints) {
    const n = j.name.trim();
    check(n, 'Give every joint a name.', 'joints');
    check(
      !/[-–—,;\s]/.test(n),
      `Joint name “${n}” can’t contain spaces, dashes, or commas.`,
      'joints',
    );
    check(!at.has(n), `Two joints are named ${n}. Give each its own name.`, 'joints');
    at.set(n, t.joints.length);
    t.joints.push({ name: n, x: j.x, y: j.y, hold: j.support, fx: 0, fy: 0 });
  }
  const xs = t.joints.map((j) => j.x);
  const ys = t.joints.map((j) => j.y);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  check(size >= 0.01, 'The joints are all in nearly the same place. Spread them out.', 'joints');
  for (let a = 0; a < xs.length; a++)
    for (let b = a + 1; b < xs.length; b++)
      check(
        Math.hypot(xs[a] - xs[b], ys[a] - ys[b]) >= size / 1000,
        `Joints ${t.joints[a].name} and ${t.joints[b].name} are in the same place. Merge them or move one.`,
        'joints',
      );
  const find = (s: string, field: string) =>
    at.get(s.trim()) ?? refuse(`There is no joint named “${s.trim().slice(0, 20)}”.`, field);
  const seen = new Set<number>();
  const list = i.members
    .replace(/\s*[-–—]\s*/g, '-')
    .split(/[,;\s]+/)
    .filter(Boolean);
  check(list.length > 0, 'List the members, such as A-B, B-C.', 'members');
  check(list.length <= MAX_BARS, `Use at most ${MAX_BARS} members.`, 'members');
  for (const m of list) {
    const ends = m.split('-');
    check(
      ends.length === 2 && ends[0] && ends[1],
      `Write “${m.slice(0, 30)}” as two joint names joined by a dash, such as A-B.`,
      'members',
    );
    const a = find(ends[0], 'members');
    const b = find(ends[1], 'members');
    check(a !== b, `A member can’t start and end at joint ${t.joints[a].name}.`, 'members');
    const key = Math.min(a, b) * 100 + Math.max(a, b);
    check(
      !seen.has(key),
      `The member between ${t.joints[a].name} and ${t.joints[b].name} is listed twice.`,
      'members',
    );
    seen.add(key);
    t.bars.push([a, b]);
  }
  for (const l of i.loads) {
    const j = t.joints[find(l.joint, 'loads')];
    j.fx += l.right;
    j.fy -= l.down;
  }
  return t;
}

const J = (n: string, x: number, y: number, support: Hold = 'free') => ({
  name: n,
  x,
  y,
  support,
});
const M = (s: string) => s.split(' ').join(', ');

function worst() {
  const joints = [];
  const members = [];
  for (let k = 0; k < 15; k++) {
    joints.push(J(`a${k}`, k * 2, 0, k === 0 ? 'pin' : k === 14 ? 'roller' : 'free'));
    joints.push(J(`b${k}`, k * 2, 2));
    members.push(`a${k}-b${k}`);
    if (k) {
      members.push(`a${k - 1}-a${k}`, `b${k - 1}-b${k}`);
      members.push(`b${k - 1}-a${k}`);
    }
  }
  members.push('a1-b2', 'a2-b3', 'a3-b4');
  return {
    shape: 'custom' as const,
    joints,
    members: members.join(', '),
    loads: Array.from({ length: 15 }, (_, k) => ({ joint: `a${k}`, down: 10, right: 1 })),
  };
}

export default defineFormula({
  title: 'Truss analysis',
  summary: 'Finds the tension or compression in every member of a 2D truss, and its reactions.',
  about:
    'Solves a pin-jointed plane truss by the direct stiffness method. Pick a standard bridge or roof truss, which rests on a pin at the left and a roller at the right, or enter your own joints, members, and loads. On a standard truss the total load is shared among the joints of one chord by tributary width; bottom joints are B0, B1, … and top joints T1, T2, … from the left. Tension is positive and compression negative. Unstable trusses, such as mechanisms or those on rollers alone, are refused. Determinate results follow from statics alone. With redundant members or supports, every member is assumed to have the same axial stiffness EA. Crossing members are not joined unless a joint is placed there. Loads act only at joints; self-weight, buckling, and bending are left out. Ties go to the first member listed.',
  tags: [
    'truss calculator',
    'method of joints',
    'tension and compression',
    'bridge truss',
    'roof truss',
    'pratt truss',
    'warren truss',
    'statics',
    'structural',
    'find forces in truss members',
  ],
  equation:
    'Determinate when m + r = 2j\nAt each joint ΣFx = 0, ΣFy = 0\nK·u = F\nN = (EA ÷ L)·ΔL\nσ = N ÷ A',
  sources: [
    { title: 'Hibbeler, Structural Analysis, analysis of trusses and the stiffness method' },
    { title: 'Kassimali, Matrix Analysis of Structures, plane trusses' },
  ],
  caution: CAUTION,
  inputs: {
    units: unitsInput(),
    shape: f.choice({
      label: 'Truss',
      default: 'pratt',
      options: {
        pratt: 'Pratt',
        howe: 'Howe',
        warren: 'Warren',
        roof: 'Pitched roof (Pratt)',
        custom: 'Custom',
      },
    }),
    span: input('Span', 'length', 0.1, 1000, { when: preset }),
    depth: input('Depth', 'length', 0.01, 500, {
      when: preset,
      help: 'Height from the bottom chord to the top chord or ridge.',
    }),
    panels: f.integer({
      label: 'Panels',
      min: 2,
      max: 12,
      default: 6,
      when: preset,
      help: 'Bays along the bottom chord. An odd count leaves one off-center diagonal.',
    }),
    totalLoad: input('Total load', 'force', 0.001, 1e6, {
      when: preset,
      help: 'Downward load on this one truss, shared among its joints.',
    }),
    chord: f.choice({
      label: 'Loaded chord',
      default: 'bottom',
      options: { bottom: 'Bottom chord', top: 'Top chord' },
      when: { shape: ['pratt', 'howe', 'warren'] },
    }),
    joints: f.table({
      label: 'Joints',
      min: 2,
      max: MAX_JOINTS,
      when: custom,
      columns: {
        name: name('Name'),
        x: coord('x'),
        y: coord('y'),
        support: f.choice({ label: 'Support', options: HOLDS, default: 'free' }),
      },
    }),
    members: f.text({
      label: 'Members',
      maxLength: 1800,
      multiline: true,
      when: custom,
      help: `Pairs of joint names, such as A-B, B-C, C-A. Up to ${MAX_BARS}.`,
    }),
    loads: f.table({
      label: 'Loads',
      min: 1,
      max: MAX_JOINTS,
      when: custom,
      help: 'Forces at joints. Negative values act upward or to the left.',
      columns: { joint: name('Joint'), down: load('Down'), right: load('Right') },
    }),
    area: f.optional(
      input('Member cross-section area', 'area', 0.01, 1e5, {
        help: 'Optional, the same for every member. Adds stress and deflection.',
      }),
    ),
    modulus: input('Young’s modulus E', 'modulus', 0.1, 1500, {
      default: 200,
      when: { area: { not: null } },
      help: 'Steel 200 GPa (29,000 ksi), aluminum 69, softwood about 11.',
    }),
  },
  outputs: {
    maxForce: output('Largest member force', 'force', 'Tension is positive, compression negative.'),
    maxForceMember: outName('In member'),
    maxTension: f.optional(output('Largest tension', 'force')),
    maxCompression: f.optional(output('Largest compression', 'force')),
    zeroForce: f.integer({ label: 'Zero-force members' }),
    determinacy: f.text({ label: 'Determinacy', maxLength: 80 }),
    maxStress: f.optional(output('Largest axial stress', 'stress')),
    maxDeflection: f.optional(output('Largest joint movement', 'sag')),
    memberForces: f.table({
      label: 'Member forces',
      columns: {
        member: outName('Member'),
        force: output('Force', 'force'),
        state: f.choice({
          label: 'State',
          options: { tension: 'Tension', compression: 'Compression', zero: 'Zero force' },
        }),
        length: output('Length', 'length'),
        stress: f.optional(output('Stress', 'stress')),
        from: outName('From'),
        to: outName('To'),
      },
    }),
    reactions: f.table({
      label: 'Support reactions',
      columns: {
        joint: outName('Joint'),
        right: output('Horizontal (right +)', 'force'),
        up: output('Vertical (up +)', 'force'),
      },
    }),
    geometry: f.hidden(
      f.table({
        label: 'Joint positions and loads',
        columns: {
          joint: outName('Joint'),
          x: output('x', 'length'),
          y: output('y', 'length'),
          support: f.choice({ label: 'Support', options: HOLDS }),
          loadRight: output('Load right', 'force'),
          loadUp: output('Load up', 'force'),
          moveRight: f.optional(output('Movement right', 'sag')),
          moveUp: f.optional(output('Movement up', 'sag')),
        },
      }),
    ),
  },
  chart: {
    type: 'bar',
    table: 'memberForces',
    title: 'Member forces (tension +, compression −)',
    x: 'member',
    y: ['force'],
    open: true,
  },
  compute: (i) => {
    const out = (q: Quantity, x: number) => conv(i.units, q, x, true);
    const met = (q: Quantity, x: number) => conv(i.units, q, x);
    let t: Truss;
    if (i.shape === 'custom') t = build(i);
    else {
      const bay = i.span / i.panels;
      check(
        i.depth >= (bay / 20) * (1 - TIE) && i.depth <= bay * 20 * (1 + TIE),
        'Keep the depth between a twentieth and twenty times the width of one panel.',
        'depth',
      );
      t = generate(i.shape, i.span, i.depth, i.panels, i.totalLoad, i.chord === 'top');
    }
    const scale = t.joints.reduce((s, j) => s + Math.abs(j.fx) + Math.abs(j.fy), 0);
    check(
      scale >= 1e-6,
      'Add at least one nonzero load.',
      i.shape === 'custom' ? 'loads' : 'totalLoad',
    );
    const s = analyze(t);
    const big = Math.max(scale, ...s.forces.map(Math.abs));
    const tidy = (x: number) => clean(x, big * 10) + 0;
    const forces = s.forces.map(tidy);

    let hi = 0;
    let lo = 0;
    const hardest = Math.max(...forces.map(Math.abs));
    const top = Math.max(
      0,
      forces.findIndex((v) => Math.abs(v) >= hardest - big * TIE),
    );
    forces.forEach((v) => {
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    });
    const label = (k: number) => `${t.joints[t.bars[k][0]].name}–${t.joints[t.bars[k][1]].name}`;

    // kN per cm² is 10 MPa. E in GPa × A in cm² is 100 kN.
    const A = i.area === null ? null : met('area', i.area);
    const stress = (v: number) => (A === null ? null : out('stress', (met('force', v) * 10) / A));
    const toSag =
      A === null
        ? null
        : out(
            'sag',
            (met('length', met('force', 1)) / (met('modulus', i.modulus) * 100 * A)) * 1000,
          );
    const moves = s.ux.map((u, k) => Math.hypot(u, s.uy[k]));
    const most = Math.max(...moves);
    const move = (u: number) => (toSag === null ? null : clean(u, most) * toSag + 0);

    return {
      maxForce: forces[top],
      maxForceMember: forces[top] === 0 ? 'None' : label(top),
      maxTension: hi > 0 ? hi : null,
      maxCompression: lo < 0 ? -lo : null,
      zeroForce: forces.filter((v) => v === 0).length,
      determinacy:
        s.redundant === 0
          ? 'Statically determinate'
          : `Indeterminate to degree ${s.redundant}; equal EA assumed`,
      maxStress: stress(Math.abs(forces[top])),
      maxDeflection: move(most),
      memberForces: forces.map((v, k) => ({
        member: label(k),
        force: v,
        state: v > 0 ? ('tension' as const) : v < 0 ? ('compression' as const) : ('zero' as const),
        length: s.lengths[k],
        stress: stress(v),
        from: t.joints[t.bars[k][0]].name,
        to: t.joints[t.bars[k][1]].name,
      })),
      reactions: t.joints.flatMap((j, k) =>
        j.hold === 'free' ? [] : [{ joint: j.name, right: tidy(s.rx[k]), up: tidy(s.ry[k]) }],
      ),
      geometry: t.joints.map((j, k) => ({
        joint: j.name,
        x: j.x,
        y: j.y,
        support: j.hold,
        loadRight: j.fx + 0,
        loadUp: j.fy + 0,
        moveRight: move(s.ux[k]),
        moveUp: move(s.uy[k]),
      })),
    };
  },
  checks: {
    'Every joint is in equilibrium': (o) => {
      const at = new Map(o.geometry.map((g) => [g.joint, { ...g, fx: g.loadRight, fy: g.loadUp }]));
      let scale = 1e-9;
      for (const r of o.reactions) {
        const g = at.get(r.joint)!;
        g.fx += r.right;
        g.fy += r.up;
      }
      for (const m of o.memberForces) {
        const a = at.get(m.from)!;
        const b = at.get(m.to)!;
        const c = ((b.x - a.x) / m.length) * m.force;
        const d = ((b.y - a.y) / m.length) * m.force;
        a.fx += c;
        a.fy += d;
        b.fx -= c;
        b.fy -= d;
        scale = Math.max(scale, Math.abs(m.force));
      }
      for (const g of o.geometry)
        scale = Math.max(scale, Math.abs(g.loadRight), Math.abs(g.loadUp));
      for (const g of at.values())
        if (Math.hypot(g.fx, g.fy) > 1e-5 * scale) return `joint ${g.joint} is out of balance`;
      return true;
    },
  },
  probes: [worst(), { panels: 12, shape: 'howe', chord: 'top' }, { panels: 11, shape: 'roof' }],
  examples: [
    {
      title: 'Pratt bridge truss',
      inputs: { span: 24, depth: 4, panels: 6, totalLoad: 240, area: 40 },
      outputs: {
        maxForce: -180,
        maxForceMember: 'T2–T3',
        maxTension: 160,
        maxCompression: 180,
        zeroForce: 1,
        maxStress: 45,
        maxDeflection: 9.7138,
        reactions: [{ up: 120 }, { up: 120 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Howe truss loaded on top, in US units',
      inputs: {
        units: 'us',
        shape: 'howe',
        span: 40,
        depth: 8,
        panels: 4,
        totalLoad: 40,
        chord: 'top',
      },
      outputs: { maxForce: 25, maxCompression: 24.0117, zeroForce: 1 },
      tolerance: 0.001,
    },
    {
      title: 'Warren truss',
      inputs: { shape: 'warren', span: 16, depth: 3, panels: 4, totalLoad: 120 },
      outputs: { maxForce: -80, maxTension: 70, zeroForce: 0 },
      tolerance: 0.001,
    },
    {
      title: 'Pitched roof truss',
      inputs: { shape: 'roof', span: 12, depth: 3, panels: 4, totalLoad: 60 },
      outputs: { maxForce: -50.3115, maxTension: 45, zeroForce: 1 },
      tolerance: 0.001,
    },
    {
      title: 'Custom truss with a side load',
      inputs: {
        shape: 'custom',
        joints: [J('A', 0, 0, 'pin'), J('B', 4, 0), J('C', 4, 3), J('D', 8, 0, 'roller')],
        members: M('A-B B-D A-C B-C C-D'),
        loads: [
          { joint: 'B', down: 30 },
          { joint: 'C', right: 10 },
        ],
      },
      outputs: {
        maxForce: -31.25,
        maxForceMember: 'C–D',
        memberForces: [
          { force: 25 },
          { force: 25 },
          { force: -18.75 },
          { force: 30 },
          { force: -31.25 },
        ],
        reactions: [
          { right: -10, up: 11.25 },
          { right: 0, up: 18.75 },
        ],
      },
    },
    {
      title: 'Cantilever from a wall',
      inputs: {
        shape: 'custom',
        joints: [
          J('A', 0, 0, 'wall'),
          J('B', 0, 3, 'pin'),
          J('C', 4, 0),
          J('D', 4, 3),
          J('E', 8, 0),
        ],
        members: M('A-B A-C C-E B-D B-C C-D D-E'),
        loads: [
          { joint: 'E', down: 12 },
          { joint: 'C', down: 6 },
        ],
      },
      outputs: {
        maxForce: -40,
        maxTension: 30,
        zeroForce: 1,
        reactions: [
          { right: 40, up: 0 },
          { right: -40, up: 18 },
        ],
      },
    },
    {
      title: 'Cross-braced panel',
      inputs: {
        shape: 'custom',
        joints: [J('A', 0, 0, 'pin'), J('B', 3, 0, 'pin'), J('C', 3, 3), J('D', 0, 3)],
        members: M('A-B B-C C-D D-A A-C B-D'),
        loads: [{ joint: 'D', right: 20 }],
      },
      outputs: {
        maxForce: -15.7758,
        maxTension: 12.5085,
        reactions: [{ right: -8.8448 }, { right: -11.1552 }],
      },
      tolerance: 0.001,
    },
  ],
});
