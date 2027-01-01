import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

type Hold = 'free' | 'pin' | 'roller' | 'wall';
const near = (a: number | null, b: number, tol = 1e-8) =>
  expect(Math.abs((a ?? Number.NaN) - b)).toBeLessThanOrEqual(tol * Math.max(Math.abs(b), 1e-12));

function truss(
  joints: [string, number, number, Hold?][],
  members: string,
  loads: [string, number, number?][],
) {
  return {
    shape: 'custom' as const,
    joints: joints.map(([name, x, y, support]) => ({ name, x, y, support: support ?? 'free' })),
    members,
    loads: loads.map(([joint, down, right]) => ({ joint, down, right: right ?? 0 })),
  };
}
const square = (a: Hold, b: Hold): [string, number, number, Hold?][] => [
  ['A', 0, 0, a],
  ['B', 2, 0, b],
  ['C', 2, 2],
  ['D', 0, 2],
];

it('solves every standard truss and panel count', () => {
  for (const shape of ['pratt', 'howe', 'warren', 'roof'] as const)
    for (const chord of ['bottom', 'top'] as const)
      for (let panels = 2; panels <= 12; panels++) {
        const o = run(formula, { shape, chord, panels, span: 20, depth: 3, totalLoad: 100 });
        expect(o.determinacy).toBe('Statically determinate');
        near(o.reactions[0].up + o.reactions[1].up, 100);
      }
});

it('matches the method of sections on a Pratt truss', () => {
  const o = run(formula, { span: 24, depth: 4, panels: 6, totalLoad: 240 });
  // Moment about B3: (120 − 20)·12 − 40·8 − 40·4 = 720, over a depth of 4.
  near(o.maxCompression, 720 / 4);
  near(o.memberForces.find((m: { member: string }) => m.member === 'T1–T2')?.force ?? 0, -160);
  expect(o.maxStress).toBeNull();
  expect(o.maxDeflection).toBeNull();
});

it('gives the same answer in US units', () => {
  const ft = 1 / 0.3048;
  const kip = 1 / 4.4482216152605;
  const a = run(formula, { span: 10, depth: 2, totalLoad: 100, area: 20, modulus: 200 });
  const b = run(formula, {
    units: 'us',
    span: 10 * ft,
    depth: 2 * ft,
    totalLoad: 100 * kip,
    area: 20 / 6.4516,
    modulus: 200000 / 6.894757293168,
  });
  near(b.maxForce, a.maxForce * kip);
  near(b.maxDeflection, (a.maxDeflection ?? 0) / 25.4);
  near(b.maxStress, (a.maxStress ?? 0) / 6.894757293168);
});

it('finds the deflection of two symmetric bars', () => {
  const o = run(formula, {
    ...truss(
      [
        ['A', 0, 0, 'pin'],
        ['B', 6, 0, 'pin'],
        ['C', 3, -4],
      ],
      'A-C B-C',
      [['C', 80]],
    ),
    area: 10,
    modulus: 200,
  });
  near(o.maxForce, 50);
  expect(o.maxCompression).toBeNull();
  // Each bar stretches 50·5/200000 m along its axis, at a slope of 0.8.
  near(o.maxDeflection, ((50 * 5) / 200000 / 0.8) * 1000);
});

it('refuses unstable trusses', () => {
  const box = 'A-B B-C C-D D-A';
  expect(refusal(formula, truss(square('pin', 'roller'), box, [['D', 0, 5]]))).toContain(
    'unstable',
  );
  expect(refusal(formula, truss(square('roller', 'roller'), box, [['D', 0, 5]]))).toContain(
    'unstable',
  );
  // Enough members and restraints by count, but all restraints are parallel.
  expect(
    refusal(
      formula,
      truss(
        [
          ['A', 0, 0, 'roller'],
          ['B', 2, 0, 'roller'],
          ['C', 4, 0, 'roller'],
          ['D', 2, 2],
        ],
        'A-B B-C A-D B-D C-D',
        [['D', 5]],
      ),
    ),
  ).toContain('unstable');
  // Count is sufficient, yet one panel has two diagonals and the other none.
  expect(
    refusal(
      formula,
      truss([...square('pin', 'pin'), ['E', 4, 0], ['F', 4, 2]], `${box} A-C B-D B-E E-F F-C`, [
        ['F', 5],
      ]),
    ),
  ).toContain('move freely');
  // A joint on a straight line.
  expect(
    refusal(
      formula,
      truss(
        [
          ['A', 0, 0, 'pin'],
          ['B', 2, 0],
          ['C', 4, 0, 'pin'],
          ['D', 2, 2],
          ['E', 4, 2],
        ],
        'A-B B-C A-D D-E C-E A-E',
        [['B', 5]],
      ),
    ),
  ).toContain('unstable');
  expect(
    refusal(
      formula,
      truss(
        [
          ['A', 0, 0, 'pin'],
          ['B', 2, 0],
          ['C', 4, 0, 'pin'],
        ],
        'A-B B-C',
        [['B', 5]],
      ),
    ),
  ).toContain('unstable');
});

it('handles loads that go straight into supports', () => {
  const o = run(
    formula,
    truss(
      [
        ['A', 0, 0, 'pin'],
        ['B', 4, 0, 'roller'],
        ['C', 2, 2],
      ],
      'A-B B-C C-A',
      [['A', 10]],
    ),
  );
  expect(o.maxForce).toBe(0);
  expect(o.zeroForce).toBe(3);
  expect(o.maxTension).toBeNull();
});

it('accepts odd names and refuses bad ones', () => {
  const t = (a: string, b: string, c: string) =>
    truss(
      [
        [a, 0, 0, 'pin'],
        [b, 4, 0, 'roller'],
        [c, 2, 2],
      ],
      `${a}-${b} ${b}-${c} ${c}-${a}`,
      [[c, 10]],
    );
  near(run(formula, t('__proto__', 'constructor', 'toString')).maxTension, 5);
  expect(refusal(formula, t('A', 'A', 'C'))).toContain('Two joints');
  expect(refusal(formula, t('A', ' ', 'C'))).toBeTruthy();
  const base = t('A', 'B', 'C');
  expect(refusal(formula, { ...base, loads: [{ joint: 'valueOf', down: 1 }] })).toContain(
    'no joint',
  );
  expect(refusal(formula, { ...base, loads: [{ joint: 'C', down: 0 }] })).toContain('nonzero');
  expect(refusal(formula, { ...base, members: `${base.members}, B-A` })).toContain('twice');
  expect(refusal(formula, { ...base, members: 'A-A' })).toContain('start and end');
  expect(
    refusal(formula, { ...base, joints: [...base.joints, { name: 'D', x: 9, y: 9 }] }),
  ).toContain('no members');
  expect(
    refusal(formula, { ...base, joints: [...base.joints, { name: 'D', x: 0, y: 0 }] }),
  ).toContain('same place');
  expect(refusal(formula, { ...base, members: 'AB' })).toContain('joined by a dash');
  expect(refusal(formula, { ...base, members: ',' })).toContain('List the members');
  expect(refusal(formula, { ...base, members: 'A-B '.repeat(61) })).toContain('at most');
  expect(refusal(formula, t('A-1', 'B', 'C'))).toContain('dashes');
  expect(refusal(formula, { span: 100, depth: 0.1, totalLoad: 5 })).toContain('depth');
});

it('keeps the first of tied members when converted inputs are rounded', () => {
  const truss = (x: number) =>
    run(formula, {
      shape: 'custom',
      joints: [
        { name: 'A', x: 0, y: 0, support: 'pin' },
        { name: 'B', x, y: 3, support: 'free' },
        { name: 'C', x: 8, y: 0, support: 'roller' },
      ],
      members: 'A-B, B-C, A-C',
      loads: [{ joint: 'B', down: 10 }],
    });
  expect(truss(4.00001).maxForceMember).toBe(truss(4).maxForceMember);
  expect(truss(3.99999).maxForceMember).toBe(truss(4).maxForceMember);
});
