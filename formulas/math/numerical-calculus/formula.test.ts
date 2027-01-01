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

describe('derivatives on narrow features', () => {
  const g = Math.exp(-0.25);
  it.each([
    ['exp(-(x-100)^2)', 100.5, -g, -g],
    ['max(0,1-(x-100)^2)', 100.5, -1, -2],
    ['exp(-(x+5000)^2)', -4999.5, -g, -g],
    ['exp(-((x-1e6)*10)^2)', 1000000.05, -10 * g, -100 * g],
    ['exp(-((x+0.0005)*1000)^2)', 0, -1000 * g, -1e6 * g],
    ['1/(1+(x-1000)^2)', 1001, -0.5, 0.5],
    ['mod(x,1)', 100.5, 1, 0],
  ])('%s at %d', (e, x, slope, curvature) => {
    const o = D(e, x);
    near(o.slope, slope, 1e-7);
    near(o.curvature, curvature, 1e-4);
    expect(o.note).toBeNull();
  });

  it('works alongside tight limits and at a domain edge', () => {
    const o = run(formula, { expression: 'exp(-(x-100)^2)', lower: 95, upper: 105, at: 100.5 });
    near(o.slope, -g);
    const edge = D('if(x >= 1000, exp(-50*(x-1000)), ln(-1))', 1000);
    near(edge.slope, -50, 1e-6);
    expect(edge.method).toContain('One-sided');
  });

  it('still spots corners and vertical tangents far from zero', () => {
    expect(D('abs(x-100)', 100).note).toContain('corner');
    expect(refusal(formula, { expression: 'cbrt(x-100)', mode: 'derivative', at: 100 })).toContain(
      'vertical',
    );
    near(D('1e8+sin(x)', 1000000.05).slope, Math.cos(1000000.05), 1e-5);
  });
});

it('evaluates constants in the chosen angle unit', () => {
  const o = run(formula, {
    expression: 'k*x',
    mode: 'derivative',
    at: 1,
    constants: 'k=sin(30)',
    angles: 'degrees',
  });
  near(o.slope, 0.5);
});

describe('total area', () => {
  const damped = (0.5 * (1 + Math.exp(-Math.PI))) / (1 - Math.exp(-Math.PI));
  it.each([
    ['sin(x)', 0, 9.42477796076938, 6],
    ['sin(x)', 7, 0, 5 - Math.cos(7)],
    ['cos(x)', 0, 10, 6 - Math.sin(10)],
    ['x-0.0001', 0, 1, 0.49990001],
    ['(x-0.37)^2-1e-4', 0, 1, 0.100136],
    ['sin(30x)', 0, 5, (95 + Math.cos(150)) / 30],
    ['1/sqrt(x)-2', 0, 1, 1],
  ])('%s from %d to %d', (e, a, b, want) => {
    for (const accuracy of ['normal', 'tight']) near(I(e, a, b, { accuracy }).area, want, 1e-9);
  });

  it('holds over infinite ranges', () => {
    near(I('exp(-x)*sin(x)', 0, 1, { limits: 'up' }).area, damped, 1e-9);
    near(I('exp(x)*sin(x)', 0, 0, { limits: 'down' }).area, damped, 1e-9);
    near(I('(1-x^2)*exp(-x^2)', 0, 1, { limits: 'whole' }).area, 1.3431802225149807, 1e-9);
  });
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
