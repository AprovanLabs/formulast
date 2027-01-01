import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { simplex } from './simplex';

// [goal, objective, constraints, nonNegative, status, objective value] from scipy linprog.
const cases: [string, string, string, boolean, string, number][] = [
  [
    'min',
    '+ 1v0 + 4v1 + 1v2',
    '+ 3v1 + 3v2 = 3; + 1v0 + 7v1 - 2v2 >= 5; + 7v0 + 4v1 + 6v2 <= 29; + 4v0 + 2v1 + 7v2 = 14; + 7v0 + 6v1 + 1v2 >= 23; - 1v0 - 1v1 - 1v2 <= 1',
    true,
    'optimal',
    5.763636364,
  ],
  [
    'max',
    '+ 8v0 + 1v1 - 5v2',
    '+ 7v0 - 3v1 + 6v2 <= 28; + 2v0 + 4v1 + 5v2 = 28; + 4v0 + 1v1 - 3v2 <= 9; + 5v0 - 2v1 - 1v2 <= 11',
    true,
    'optimal',
    17.569395018,
  ],
  [
    'min',
    '+ 5v0 + 3v1 + 2v2',
    '+ 5v0 - 2v1 + 2v2 >= -2; - 2v1 - 3v2 <= -10; + 4v0 + 7v1 - 3v2 >= 27; + 3v0 + 7v1 + 1v2 <= 36; + 6v0 - 1v1 + 3v2 >= 5',
    true,
    'optimal',
    17.777777778,
  ],
  [
    'max',
    '+ 4v0 + 4v1',
    '+ 4v0 + 2v1 <= 22; + 3v0 + 4v1 <= 20; + 7v0 - 1v1 <= 28',
    true,
    'optimal',
    24.258064516,
  ],
  [
    'min',
    '- 4v0 - 1v1',
    '+ 6v0 + 4v1 >= 19; + 4v0 + 5v1 <= 21; - 2v0 - 3v1 <= -7; + 3v0 + 6v1 = 21; + 3v0 <= 6; - 2v0 + 1v1 <= 3',
    true,
    'optimal',
    -10.5,
  ],
  [
    'max',
    '+ 6v0 + 2v1 + 8v2',
    '- 2v0 + 5v1 + 5v2 >= 31; + 6v0 - 2v1 + 6v2 >= 20; + 3v1 + 6v2 <= 34; + 1v0 + 4v1 + 4v2 >= 29',
    false,
    'unbounded',
    0,
  ],
  [
    'min',
    '+ 7v0 + 1v1 - 5v2 + 9v3 + 9v4',
    '+ 6v0 - 1v1 + 7v2 + 3v3 + 5v4 <= 49; + 4v0 - 3v1 + 7v2 + 5v4 = 32; + 7v0 + 1v1 + 3v3 + 5v4 = 31; - 3v0 + 5v1 + 7v2 - 3v4 <= 19; - 2v0 - 1v1 + 3v2 - 1v3 + 2v4 = 2',
    true,
    'optimal',
    20.91198044,
  ],
  [
    'max',
    '+ 5v0 + 3v1',
    '+ 5v1 = 5; + 5v0 + 3v1 >= 5; - 3v1 <= 1; + 5v0 + 3v1 >= 3',
    true,
    'unbounded',
    0,
  ],
  [
    'min',
    '+ 5v0 + 1v1 + 1v2 + 7v3',
    '+ 2v0 + 4v2 + 5v3 <= 28; + 4v0 + 2v1 + 5v2 + 4v3 <= 46; + 6v0 - 3v1 + 1v2 + 4v3 <= 30',
    true,
    'optimal',
    0.0,
  ],
  [
    'max',
    '- 5v0 - 2v1 - 5v2',
    '+ 3v0 + 5v1 + 5v2 <= 27; + 4v0 + 1v1 + 5v2 >= 12; + 5v0 - 1v1 + 3v2 <= 6; + 3v0 + 7v1 + 1v2 >= 33',
    true,
    'optimal',
    -17.384615385,
  ],
  [
    'min',
    '+ 6v0 + 1v1 + 1v2',
    '+ 4v0 + 3v1 + 2v2 <= 23; + 7v0 + 5v2 <= 29; + 7v1 - 2v2 <= 7',
    true,
    'optimal',
    0.0,
  ],
  [
    'max',
    '- 2v0 - 4v1 - 1v2 - 1v3',
    '+ 1v0 + 5v1 - 3v2 <= -3; - 3v0 + 3v1 + 6v2 + 3v3 <= 16; + 7v0 + 4v1 + 2v2 + 5v3 >= 17; + 1v0 + 6v1 + 5v2 - 2v3 <= 4; + 5v0 - 3v1 + 1v2 - 2v3 <= -4',
    false,
    'unbounded',
    0,
  ],
  [
    'min',
    '- 5v0 + 4v1 + 1v2',
    '+ 4v0 + 2v1 + 7v2 = 13; - 1v0 + 3v1 + 2v2 = 4; + 4v0 + 1v1 - 1v2 <= 5; + 2v0 + 7v1 + 5v2 >= 11',
    true,
    'optimal',
    -0.402061856,
  ],
  [
    'max',
    '- 1v0 + 5v1 + 6v2 - 3v3',
    '- 2v1 - 1v2 + 7v3 <= 20; + 3v0 - 3v2 - 2v3 <= -6; + 4v0 - 1v1 + 7v3 <= 34',
    true,
    'unbounded',
    0,
  ],
  [
    'min',
    '+ 2v0 + 8v1',
    '- 1v0 + 5v1 >= 9; + 7v0 + 7v1 >= 39; - 1v0 + 3v1 = 6',
    true,
    'optimal',
    28.5,
  ],
  [
    'max',
    '+ 6v0 - 2v1 - 1v2 + 1v3 + 2v4',
    '- 3v0 + 3v1 + 6v2 + 3v3 - 1v4 <= 15; + 4v0 + 6v1 + 1v2 + 5v3 + 2v4 <= 46; + 3v1 - 2v2 + 2v3 + 5v4 = 22',
    true,
    'optimal',
    64.6,
  ],
  [
    'min',
    '- 5v0 + 1v1',
    '+ 6v0 - 2v1 <= 10; - 3v0 + 4v1 <= -7; - 1v0 + 2v1 <= -2; + 7v0 + 2v1 = 14',
    true,
    'infeasible',
    0,
  ],
  [
    'max',
    '+ 5v0 - 2v1',
    '- 3v0 + 7v1 = 28; - 3v0 + 1v1 <= 7; + 2v1 <= 13; - 1v0 + 1v1 <= 6',
    false,
    'optimal',
    16.166666667,
  ],
  [
    'min',
    '+ 1v0 + 4v1 + 1v2 - 3v3',
    '- 1v0 + 3v1 + 1v2 - 1v3 <= 4; + 6v0 + 5v1 + 6v2 + 3v3 <= 58; + 1v0 + 2v2 + 5v3 >= 29; + 1v1 + 5v2 + 3v3 = 29; - 3v0 + 4v1 + 5v2 - 3v3 >= -3; + 5v0 + 5v1 + 1v2 + 6v3 <= 55; + 1v0 + 2v1 - 2v2 = 1',
    true,
    'optimal',
    -9.266666667,
  ],
  [
    'max',
    '+ 6v0 - 1v1 - 4v2 + 7v3',
    '+ 3v0 + 5v1 + 2v2 + 7v3 >= 6; + 5v0 + 6v1 - 1v2 + 4v3 >= 5; + 3v0 + 3v1 + 1v2 + 2v3 = 7; + 7v0 + 5v1 + 7v2 + 7v3 <= 26; + 7v0 + 5v1 + 6v2 + 7v3 = 20',
    true,
    'optimal',
    18.714285714,
  ],
  [
    'min',
    '+ 6v0 - 2v1',
    '+ 4v0 + 3v1 >= 17; + 6v0 + 6v1 = 24; + 4v0 + 5v1 = 16',
    true,
    'infeasible',
    0,
  ],
  [
    'max',
    '- 4v0 + 1v1',
    '+ 4v0 = 8; + 6v1 >= 2; - 2v1 <= 0; - 3v0 + 2v1 <= -3; - 3v0 + 7v1 >= -3; - 1v0 + 4v1 >= 1; + 2v0 + 2v1 >= 5',
    true,
    'optimal',
    -6.5,
  ],
  [
    'min',
    '+ 2v0 + 7v1',
    '- 1v0 - 2v1 <= -4; + 6v0 + 2v1 = 18; + 2v0 = 6; - 1v0 - 2v1 <= 2; + 4v0 - 3v1 <= 12; + 4v1 >= -3',
    true,
    'infeasible',
    0,
  ],
  [
    'min',
    '+ 9v0 + 2v1 + 7v2',
    '+ 5v0 + 7v1 - 2v2 = 1; - 2v0 + 7v2 <= 21; + 2v0 + 3v1 - 3v2 <= -6; - 2v1 <= -4',
    true,
    'infeasible',
    0,
  ],
];

it.each(cases)(
  'agrees with a reference solver: %s %s',
  (goal, objective, constraints, nonNegative, status, best) => {
    const o = run(formula, { goal, objective, constraints, nonNegative });
    expect(o.status).toBe(status);
    if (status === 'optimal') expect(o.best).toBeCloseTo(best, 6);
  },
);

const lp = (objective: string, constraints: string, more = {}) =>
  run(formula, { objective, constraints, ...more });
const values = (o: any) => o.solution.map((s: any) => s.value);

it('solves Beale’s cycling example', () => {
  const o = lp(
    '-0.75a + 20b - 0.5c + 6d',
    '0.25a - 8b - c + 9d <= 0\n0.5a - 12b - 0.5c + 3d <= 0\nc <= 1',
    { goal: 'min' },
  );
  expect(o.best).toBeCloseTo(-1.25, 9);
});
it('handles redundant and flipped rows', () => {
  expect(lp('x + y', 'x + y = 4\n2x + 2y = 8\n-x >= -3').best).toBe(4);
  const o = lp('2x + y', '10 >= x + y\n6 >= x');
  expect(o.limits[1]).toMatchObject({ used: 6, shadowPrice: 1, binding: true });
});
it('reads ranges, constants, and scaled terms', () => {
  const o = lp('100 + (x + y) / 2', '1 <= x <= 3; y = sqrt(16); x - 1 <= 5');
  expect(values(o)).toEqual([3, 4]);
  expect(o.best).toBe(103.5);
  expect(o.limits[3]).toMatchObject({ used: 2, slack: 3 });
});
it('copes with very different scales', () => {
  expect(lp('1e6x + 2e6y', '0.001x + 0.001y <= 0.01\nx <= 4').best).toBeCloseTo(2e7, 3);
});
it('accepts unusual variable names', () => {
  expect(values(lp('toString + valueOf', 'toString <= 2; valueOf <= 1'))).toEqual([2, 1]);
});
it('reads e and tau as variables', () => {
  const o = lp('3d + 5e', 'd + e <= 10');
  expect(o.best).toBe(50);
  expect(o.solution.map((s: any) => [s.variable, s.value])).toEqual([
    ['d', 0],
    ['e', 10],
  ]);
  expect(lp('e', '1 <= e <= 4').best).toBe(4);
  expect(lp('2(e + tau) - e/2', 'e = 2; tau ≤ 3').best).toBe(9);
  expect(lp('e(3) + 50% of tau', 'e <= 1; tau <= 2').best).toBe(4);
  expect(lp('pi * x', 'x <= 1').best).toBeCloseTo(Math.PI, 9);
});
it('tells terms with e from scientific notation', () => {
  const c = 'e <= 10; f <= 1';
  expect(values(lp('2e-3f', c))).toEqual([10, 0]);
  expect(lp('2e-3f', c).best).toBe(20);
  expect(lp('2e+3f', 'f <= 1; 2e-1f <= 19').best).toBe(23);
  for (const t of ['2e+3f', '2e+3 f', '2e+3.0f', '2e+3(f)', '2.0e+3[f]'])
    expect(lp(t, 'f <= 1; 10 >= e').best, t).toBe(23);
  expect(lp('2E+3f', 'f <= 1; E <= 10').best).toBe(23);
  expect(lp('2e+3', 'e <= 10').best).toBe(23);
  expect(lp('2e1 + x', 'e1 <= 2; x <= 1').best).toBe(5);
  expect(lp('2e-1*x + 1e+1', 'e: x <= 5 # e').best).toBe(11);
  expect(lp('x', 'x <= 3e2').best).toBe(300);
  expect(lp('x1e2', 'x1e2 <= 1.5e1').best).toBe(15);
  expect(refusal(formula, { objective: 'e + 2e3', constraints: 'e <= 1' })).toContain('unclear');
  expect(refusal(formula, { objective: 'e', constraints: 'e <= 2e3' })).toContain('Line 1');
});
it('gives the same answer whatever the variables are called', () => {
  let s = 5;
  const r = (n: number) => {
    s = (s * 48271) % 2147483647;
    return s % n;
  };
  for (let t = 0; t < 40; t++) {
    const k = Array.from({ length: 9 }, () => 1 + r(9));
    const gap = ['', ' ', '*'][t % 3];
    const build = (v: string[]) => {
      const sum = (o: number) => v.map((x, i) => `${k[o + i]}${gap}${x}`).join(t % 2 ? '+' : ' + ');
      return lp(sum(0), `${sum(3)} <= 40\n${sum(6)} <= 35\n${v[0]} <= 6`);
    };
    const want = build(['p', 'q', 'r']);
    const got = build(['d', 'e', 'f']);
    expect(got.best).toBeCloseTo(want.best, 6);
    expect(got.solution.map((x: any) => x.variable)).toEqual(['d', 'e', 'f']);
  }
});
it('reads constant parts and percentages as written', () => {
  expect(lp('x * (-2)^2', 'x <= 1').best).toBe(4);
  expect(lp('x * max((-3)^2, 1)', 'x <= 1').best).toBe(9);
  expect(lp('x * (7 % 4)', 'x <= 1').best).toBe(3);
  expect(lp('50%x + 20% (y)', 'x <= 2; y <= 5').best).toBe(2);
  expect(lp('x + y', 'x <= 3\ry <= 2').best).toBe(5);
  expect(lp('x', 'x ≦ 3').best).toBe(3);
});
it('stops at the step limit', () => {
  expect(
    simplex(
      [1, 2],
      [
        { a: [1, 1], op: '<=', b: 4 },
        { a: [0, 1], op: '<=', b: 2 },
      ],
      1,
    ).status,
  ).toBe('limit');
});
it('refuses what it cannot model', () => {
  const no = (objective: string, constraints: string) =>
    refusal(formula, { objective, constraints });
  expect(no('x^2', 'x <= 1')).toContain('linear');
  expect(no('max(x, 1)', 'x <= 1')).toContain('linear');
  expect(no('x', '1/x <= 1')).toContain('Line 1');
  expect(no('x', 'x != 1')).toContain('not equal');
  expect(no('x', 'x + 1')).toContain('write a constraint');
  expect(no('x', '1 <= x >= 0')).toContain('same way');
  expect(no('x', 'a: x <= 1\na: x <= 2')).toContain('twice');
  expect(no('x', '3 <= 4')).toContain('needs a variable');
  expect(no('5', '')).toContain('at least one variable');
  expect(no('__proto__', 'x <= 1')).toContain("can't be used");
  expect(no('x', Array(25).fill('x <= 1').join('\n'))).toContain('at most 24');
});
