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

it('keeps small values on fast-growing curves', () => {
  const o = plot(['2^x'], 0, 50);
  expect(o.curves[0]).toMatchObject({ intercept: 1, lowest: 1 });
  expect(of(o, 'intercept')[0].y).toBe(1);
  expect(plot(['2^x'], 10, 60).curves[0].intercept).toBe(1);
  expect(plot(['exp(-x)'], -40, 5).curves[0].intercept).toBe(1);
  const c = of(plot(['2^x', '2'], -1, 50), 'crossing');
  expect(c).toHaveLength(1);
  expect(c[0].y).toBeCloseTo(2, 9);
  near(
    of(plot(['exp(x)', 'exp(x)*(1+0.5*sin(x))'], 0, 40), 'crossing')
      .slice(0, 2)
      .map((p: any) => p.y),
    [1, Math.exp(Math.PI)],
    1e-6,
  );
  expect(of(plot(['(x-1)^2+1e-3+exp(x-20)'], -2, 60), 'min')[0].y).toBeCloseTo(0.001, 6);
  const dip = plot(['exp(x)*((x-1)^2-1e-4)'], -2, 40);
  near(xs(dip, 'root'), [0.99, 1.01], 1e-6);
  expect(of(dip, 'min')[0].y).toBeLessThan(-2e-4);
  near(xs(plot(['exp(x)*(x-1)^2', '0'], -2, 40), 'crossing'), [1], 1e-5);
  expect(plot(['exp(x)*((x-1)^2+0.001)', '0'], -2, 40).crossingCount).toBe(0);
  const both = plot(['if(x<10,sin(x),exp(x))', 'if(x<10,cos(x),exp(x))'], 0, 50);
  expect(both.crossingCount).toBe(3);
  expect(of(plot(['x', '1e-14'], -1, 2), 'crossing')[0].y).toBe(1e-14);
  expect(of(plot(['x', '1e-12'], -1, 2), 'crossing')[0].y).toBeCloseTo(1e-12, 18);
});

it('still drops rounding dust', () => {
  for (const e of ['sin(x+pi)', 'cos(x+pi/2)', '0.1+0.2-0.3+x', 'sum(0.1,0.2,-0.3)*2+x'])
    for (const from of [-3, 1]) expect(plot([e], from, 5).curves[0].intercept, e).toBe(0);
  expect(plot(['sin(x+180)'], 10, 200, { angles: 'degrees' }).curves[0].intercept).toBe(0);
  for (const e of ['sin(x)^2', '(x-0.3)^2', 'x^2-0.6x+0.09', '1-cos(x)'])
    for (const p of of(plot([e], -1, 7), 'min')) expect(p.y, e).toBe(0);
  for (const pair of [
    ['sin(x)', '-sin(x)'],
    ['sin(x)', '0'],
    ['(x-0.3)^2', '-(x-0.3)^2'],
    ['x^2-2', '2-x^2'],
  ])
    for (const p of of(plot(pair, -3, 7), 'crossing')) expect(p.y).toBe(0);
  const off = plot(['sin(x)', 'sin(pi)'], -3, 7);
  expect(off.curves[1].intercept).toBe(0);
  for (const p of of(off, 'crossing')) expect(p.y).toBe(0);
  expect(plot(['(x+0.1)-0.1', 'x'], -2, 9).note).toContain('coincide');
});

it('evaluates constants in the chosen angle unit', () => {
  const o = plot(['k*x+k'], 0, 10, { constants: 'k=sin(30)', angles: 'degrees' });
  expect(o.curves[0].intercept).toBeCloseTo(0.5, 12);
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
