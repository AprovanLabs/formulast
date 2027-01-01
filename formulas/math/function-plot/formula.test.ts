import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const plot = (expressions: string[], from: number, to: number, more = {}) =>
  run(formula, { expressions, from, to, ...more });
const of = (o: any, kind: string) => o.points.filter((p: any) => p.kind === kind);
const near = (got: number[], want: number[], tol = 1e-7) => {
  expect(got).toHaveLength(want.length);
  for (let i = 0; i < want.length; i++) expect(Math.abs(got[i] - want[i])).toBeLessThan(tol);
};
const xs = (o: any, kind: string) => of(o, kind).map((p: any) => p.x);

it('matches crossings and extrema from scipy', () => {
  near(
    xs(plot(['x^3 - 3x', 'x + 1'], -3, 3), 'crossing'),
    [-1.8608058531117035, -0.2541016883650524, 2.114907541476756],
  );
  near(
    xs(plot(['exp(-0.3x) cos(2x)', '0.2'], -0.5, 6, { extrema: false }), 'crossing'),
    [0.6621787763818299, 2.580521035219209, 3.6109230582605782],
  );
  near(xs(plot(['x ln(x)'], 0.01, 2), 'min'), [0.36787944117144233], 1e-6);
});

it('names both curves of a crossing unambiguously', () => {
  const o = plot(['x^3/3 - x', 'y = 1 - x^2/2'], -2.8, 2.8);
  expect(of(o, 'crossing').map((p: any) => p.curve)).toEqual(
    Array(3).fill('(x^3/3 - x) and (1 - x^2/2)'),
  );
  expect(of(o, 'root')[0].curve).toBe('x^3/3 - x');
});

it('breaks curves at poles on and off the grid', () => {
  for (const [e, at] of [
    ['1/x', [0]],
    ['1/(x-0.3)', [0.3]],
    ['1/(x-1)^2', [1]],
    ['1/(x-0.7)^2', [0.7]],
    ['1/(x^2-4)', [-2, 2]],
  ] as [string, number[]][]) {
    const o = plot([e], -5, 5);
    near(xs(o, 'pole'), at, 1e-5);
    expect(o.rootCount).toBe(0);
    expect(o.drawing.pieces[0]).toHaveLength(at.length + 1);
    expect(o.drawing.y[1]).toBeLessThan(50);
  }
});

it('keeps smooth steep curves whole', () => {
  for (const e of ['exp(x)', '1/(1+exp(-20x))', 'x^9', 'atan(30x)'])
    expect(plot([e], -3, 3).drawing.pieces[0]).toHaveLength(1);
});

it('finds tangent crossings and reports coinciding curves', () => {
  near(xs(plot(['x^2', '2x - 1'], -3, 3.1), 'crossing'), [1], 1e-6);
  const o = plot(['2x', 'x + x'], -1, 1);
  expect(o.crossingCount).toBe(0);
  expect(o.note).toContain('(2x) and (x + x) coincide');
});

it('handles flat curves, partial domains, and one-sided windows', () => {
  const o = plot(['5'], -1, 1, { yFrom: 10 });
  expect(o.drawing.y[1]).toBeGreaterThan(10);
  expect(o.curves[0]).toMatchObject({ intercept: 5, lowest: 5, highest: 5 });
  const s = plot(['sqrt(x)', 'ln(x - 10)'], -2, 4);
  expect(s.curves[1].lowest).toBeNull();
  near(xs(s, 'root'), [0]);
});

it('refuses bad input', () => {
  expect(refusal(formula, { expressions: ['x'], from: 1, to: 1 })).toContain('above');
  expect(refusal(formula, { expressions: ['f(x)=x', 'g(t)=t'], from: 0, to: 1 })).toContain(
    'same variable',
  );
  expect(refusal(formula, { expressions: ['x'], from: 0, to: 1, yFrom: 2, yTo: 1 })).toContain(
    'above',
  );
});
