import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const I = (expression: string, lower: number, upper: number, more = {}) =>
  run(formula, { expression, mode: 'integral', lower, upper, ...more });
const D = (expression: string, at: number) => run(formula, { expression, mode: 'derivative', at });
const near = (got: number | null, want: number, tol = 1e-8) =>
  expect(Math.abs((got ?? NaN) - want)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(want)));

describe('integrals agree with scipy.integrate.quad', () => {
  it.each([
    ['ln(x)', 0, 1, -1],
    ['sqrt(1 - x^2)', -1, 1, Math.PI / 2],
    ['abs(x - 0.3)', 0, 1, 0.29],
    ['sin(1/x)', 0.01, 1, 0.5039818931754153],
    ['sin(x)/x', -5, 5, 3.0998624898893476],
    ['1/sqrt(x - 2)', 2, 3, 2],
    ['x^-0.9', 0, 1, 10],
  ])('%s', (e, a, b, want) => near(I(e, a, b).integral, want, 1e-6));

  it('handles infinite ranges', () => {
    near(I('exp(-x)/sqrt(x)', 0, 1, { limits: 'up' }).integral, Math.sqrt(Math.PI));
    near(I('1/(1 + x^2)', 0, 1, { limits: 'whole' }).integral, Math.PI);
    near(I('1/x^2', 1, 1, { limits: 'up' }).integral, 1);
  });
});

it('keeps relative accuracy at extreme scales', () => {
  expect((I('1e-20 x', 0, 1).integral ?? 0) / 5e-21).toBeCloseTo(1, 10);
  expect((I('1e20 x', 0, 1).integral ?? 0) / 5e19).toBeCloseTo(1, 10);
});

it('gives zero over an empty interval', () => expect(I('x', 2, 2).integral).toBe(0));

it('flags results that fall short', () => {
  const o = I('floor(x)', 0, 10);
  near(o.integral, 45, 1e-4);
  expect(o.converged).toBe(false);
  expect(o.note).toContain('short');
});

it.each([
  ['1/x', 0, 1],
  ['1/x', -1, 1],
  ['1/(x - 0.3)', 0, 1],
  ['tan(x)', 0, 3],
  ['1/(1 - x)', 0, 1],
])('refuses the divergent %s', (expression, lower, upper) =>
  expect(refusal(formula, { expression, mode: 'integral', lower, upper })).toContain('diverge'),
);

it('refuses hopeless infinite integrals', () => {
  for (const expression of ['1/x', '1', 'sin(x)/x'])
    expect(refusal(formula, { expression, mode: 'integral', limits: 'up', lower: 1 })).toMatch(
      /diverge|settle/,
    );
});

describe('derivatives agree with scipy and closed forms', () => {
  it.each([
    ['asin(x)', 0.5, 1.1547005383789353],
    ['exp(x)', 10, 22026.46579480643],
    ['sin(1000x)', 1, 1000 * Math.cos(1000)],
    ['ln(x)', 1e-5, 1e5],
    ['sqrt(x)', 1e-3, 0.5 / Math.sqrt(1e-3)],
    ['1/(x - 1)', 1.0001, -1 / (1.0001 - 1) ** 2],
    ['cos(x)', 0, 0],
  ])('%s at %d', (e, x, want) => near(D(e, x).slope, want, 1e-7));

  it('finds the second derivative', () => near(D('exp(x)', 1).curvature, Math.E, 1e-7));
});

it('handles domain edges, corners, and vertical tangents', () => {
  const edge = D('sqrt(x) + x', 4);
  near(edge.slope, 1.25);
  const side = D('if(x >= 0, exp(x), ln(-1))', 0);
  near(side.slope, 1, 1e-6);
  expect(side.method).toContain('One-sided');
  expect(D('abs(x)', 0).note).toContain('corner');
  expect(refusal(formula, { expression: 'sqrt(x)', mode: 'derivative', at: 0 })).toContain(
    'vertical',
  );
  expect(refusal(formula, { expression: 'ln(x)', mode: 'derivative', at: -1 })).toContain(
    'no finite value',
  );
});

it('shades only the integrated stretch', () => {
  const o = run(formula, { expression: 'x', lower: 0, upper: 1, at: 1.5 });
  for (const r of o.curve) expect(r.high === null).toBe(r.x > 1);
  expect(o.mark).toBe(1.5);
});
