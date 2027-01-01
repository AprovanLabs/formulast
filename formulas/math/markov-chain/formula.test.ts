import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const chain = (rows: (number | null)[][], more: object = {}) => ({
  units: 'probability',
  transitions: { columns: rows.map((_, i) => String.fromCharCode(65 + i)), rows },
  ...more,
});
const near = (a: number, b: number, tol = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

it('splits long-run shares between two end groups, one periodic', () => {
  // Checked against 4000 steps of iteration in numpy.
  const o = run(
    formula,
    chain([
      [0.2, 0.4, 0.3, 0.1, 0],
      [0, 0, 1, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 0, 0, 0.5, 0.5],
      [0, 0, 0, 0.25, 0.75],
    ]),
  );
  [0, 43.75, 43.75, 4.166666667, 8.333333333].forEach((v, i) => {
    near(o.states[i].longRun, v, 1e-8);
  });
  expect(o.period).toBe(2);
  const g = run(
    formula,
    chain(
      [
        [0.2, 0.4, 0.3, 0.1, 0],
        [0, 0, 1, 0, 0],
        [0, 1, 0, 0, 0],
        [0, 0, 0, 0.5, 0.5],
        [0, 0, 0, 0.25, 0.75],
      ],
      { target: 'c' },
    ),
  );
  near(g.givenHit, 1.25 + 4 / 7);
  near(g.hitChance, 87.5);
});

it('keeps precision with very rare transitions', () => {
  const e = 1e-9;
  const o = run(
    formula,
    chain([
      [1 - e, e, 0],
      [e, 1 - 3 * e, 2 * e],
      [0, 2 * e, 1 - 2 * e],
    ]),
  );
  // Reversible birth-death chain: equal shares.
  for (const s of o.states) near(s.longRun, 100 / 3, 1e-6);
  near(o.hittingTimes.rows[0][1], 1e9, 1e-6);
  near(o.hittingTime, 2e9, 1e-6);
});

it('matches brute-force iteration for hitting chances and times', () => {
  const p = [
    [0.1, 0.5, 0.2, 0.2, 0],
    [0.3, 0.2, 0.3, 0, 0.2],
    [0, 0.4, 0.4, 0.1, 0.1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 0, 1],
  ];
  const o = run(formula, chain(p, { start: 'A', target: 'E' }));
  let x = [1, 0, 0, 0, 0];
  let [mass, time] = [0, 0];
  for (let k = 1; k < 500; k++) {
    const y = [0, 0, 0, 0, 0];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) y[j] += x[i] * p[i][j];
    mass += y[4];
    time += k * y[4];
    x = y;
  }
  near(o.hitChance, mass * 100);
  near(o.givenHit, time / mass);
});

it('handles ties, unreachable targets, and the start as target', () => {
  const two = chain([
    [0, 1],
    [1, 0],
  ]);
  const o = run(formula, { ...two, ahead: 99999 });
  expect(o.likeliest).toBe('A, B (50% each)');
  expect(o.states[1].now).toBe(100);
  expect(o.path.rows.at(-1)).toEqual([100, 100, 0]);
  expect(run(formula, { ...two, target: 'A' }).hittingTime).toBe(0);
  const apart = run(
    formula,
    chain([
      [1, null],
      [null, 1],
    ]),
  );
  expect(apart.hittingTime).toBeNull();
  expect(apart.hitChance).toBe(0);
  expect(apart.givenHit).toBeNull();
});

it('scales rounded rows and accepts odd names', () => {
  const o = run(formula, {
    transitions: {
      columns: ['__proto__', 'constructor', 'toString'],
      rows: [
        [33.3, 33.3, 33.3],
        [33.3, 33.3, 33.3],
        [33.3, 33.3, 33.3],
      ],
    },
    start: 'constructor',
  });
  expect(o.note).toContain('scaled');
  near(o.hittingTime, 3);
});

it('refuses bad tables', () => {
  expect(
    refusal(
      formula,
      chain([
        [1, 0],
        [0, 0],
      ]),
    ),
  ).toContain('empty');
  expect(
    refusal(
      formula,
      chain([
        [0.5, 0.2],
        [0, 1],
      ]),
    ),
  ).toContain('adds up to');
  expect(
    refusal(formula, {
      transitions: {
        columns: ['a', 'A'],
        rows: [
          [100, 0],
          [0, 100],
        ],
      },
    }),
  ).toContain('Two states');
  expect(
    refusal(
      formula,
      chain([
        [1 - 1e-12, 1e-12],
        [0, 1],
      ]),
    ),
  ).toContain('ten billion');
});

it('keeps swings visible on long paths', () => {
  const turns = (rows: number[][], j: number) => {
    let t = 0;
    for (let i = 2; i < rows.length; i++)
      if ((rows[i][j] - rows[i - 1][j]) * (rows[i - 1][j] - rows[i - 2][j]) < 0) t++;
    return t;
  };
  const flip = chain([
    [0, 1],
    [1, 0],
  ]);
  for (const ahead of [101, 200, 300, 100000]) {
    const o = run(formula, { ...flip, ahead });
    o.path.rows.forEach((r: number[], i: number) => {
      expect(r).toEqual(i % 2 ? [i, 0, 100] : [i, 100, 0]);
    });
    expect(o.note).toContain('every step from 0 to 100');
  }
  const three = run(formula, {
    ...chain([
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ]),
    ahead: 300,
  });
  expect(three.path.rows[4]).toEqual([4, 0, 100, 0]);
  // A damped swing in an aperiodic chain.
  const damped = run(formula, {
    ...chain([
      [0.01, 0.99],
      [0.99, 0.01],
    ]),
    ahead: 200,
  });
  expect(turns(damped.path.rows, 1)).toBeGreaterThan(50);
  // A smooth path still spans the whole horizon.
  const smooth = run(formula, {
    ...chain([
      [0.99, 0.01],
      [0, 1],
    ]),
    ahead: 500,
  });
  expect(smooth.path.rows[0][0]).toBe(0);
  expect(smooth.path.rows.at(-1)[0]).toBe(500);
  expect(smooth.note).toBeNull();
});
