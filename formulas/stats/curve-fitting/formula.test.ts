import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const pts = (rows: number[][]) => rows.map(([x, y]) => ({ x, y }));
const near = (got: number, want: number, rel = 1e-6) =>
  expect(Math.abs(got - want)).toBeLessThanOrEqual(rel * Math.abs(want));
const coefs = (o: Record<string, any>) => o.coefficients.map((c: any) => c.value);

// NIST StRD certified data sets.
// biome-ignore format: compact data
const norris = pts([
  [0.2, 0.1],
  [337.4, 338.8],
  [118.2, 118.1],
  [884.6, 888.0],
  [10.1, 9.2],
  [226.5, 228.1],
  [666.3, 668.5],
  [996.3, 998.5],
  [448.6, 449.1],
  [777.0, 778.9],
  [558.2, 559.2],
  [0.4, 0.3],
  [0.6, 0.1],
  [775.5, 778.1],
  [666.9, 668.8],
  [338.0, 339.3],
  [447.5, 448.9],
  [11.6, 10.8],
  [556.0, 557.7],
  [228.1, 228.3],
  [995.8, 998.0],
  [887.6, 888.8],
  [120.2, 119.6],
  [0.3, 0.3],
  [0.3, 0.6],
  [556.8, 557.6],
  [339.1, 339.3],
  [887.2, 888.0],
  [999.0, 998.5],
  [779.0, 778.9],
  [11.1, 10.2],
  [118.3, 117.6],
  [229.2, 228.9],
  [669.1, 668.4],
  [448.9, 449.2],
  [0.5, 0.2],
]);
// biome-ignore format: compact data
const pontius = pts([
  [150000.0, 0.11019],
  [300000.0, 0.21956],
  [450000.0, 0.32949],
  [600000.0, 0.43899],
  [750000.0, 0.54803],
  [900000.0, 0.65694],
  [1050000.0, 0.76562],
  [1200000.0, 0.87487],
  [1350000.0, 0.98292],
  [1500000.0, 1.09146],
  [1650000.0, 1.20001],
  [1800000.0, 1.30822],
  [1950000.0, 1.41599],
  [2100000.0, 1.52399],
  [2250000.0, 1.63194],
  [2400000.0, 1.73947],
  [2550000.0, 1.84646],
  [2700000.0, 1.95392],
  [2850000.0, 2.06128],
  [3000000.0, 2.16844],
  [150000.0, 0.11052],
  [300000.0, 0.22018],
  [450000.0, 0.32939],
  [600000.0, 0.43886],
  [750000.0, 0.54798],
  [900000.0, 0.65739],
  [1050000.0, 0.76596],
  [1200000.0, 0.87474],
  [1350000.0, 0.983],
  [1500000.0, 1.0915],
  [1650000.0, 1.20004],
  [1800000.0, 1.30818],
  [1950000.0, 1.41613],
  [2100000.0, 1.52408],
  [2250000.0, 1.63159],
  [2400000.0, 1.73965],
  [2550000.0, 1.84696],
  [2700000.0, 1.95445],
  [2850000.0, 2.06177],
  [3000000.0, 2.16829],
]);

// Noisy data with least-squares fits from scipy.optimize.curve_fit.
// biome-ignore format: compact data
const noisy: [string, number[][], number[], number][] = [
  [
    'exponential',
    [
      [1.48, 14.066],
      [1.58, 18.0],
      [1.81, 16.185],
      [2.34, 25.009],
      [3.22, 24.962],
      [5.0, 45.089],
      [5.45, 71.118],
      [5.48, 58.812],
      [6.01, 53.014],
      [6.44, 65.878],
      [7.19, 98.134],
      [7.25, 130.604],
      [8.95, 136.702],
      [8.99, 139.319],
      [9.71, 230.256],
    ],
    [10.653099706641267, 0.30401244100849134],
    15.604982165621387,
  ],
  [
    'exponential',
    [
      [1.54, 4.66],
      [2.88, 2.338],
      [3.02, 2.985],
      [3.93, 1.663],
      [4.8, 0.951],
      [5.43, 0.846],
      [7.75, 0.197],
      [8.06, 0.137],
      [8.1, 0.2],
      [8.35, 0.176],
      [8.8, 0.116],
      [9.03, 0.088],
      [9.93, 0.074],
      [10.04, 0.05],
      [11.21, 0.05],
    ],
    [9.51847467532358, -0.45047521706810395],
    0.17060172007103672,
  ],
  [
    'power',
    [
      [1.12, 16.946],
      [2.44, 31.99],
      [2.57, 54.171],
      [2.87, 44.299],
      [7.02, 371.181],
      [7.48, 304.282],
      [7.67, 289.554],
      [9.09, 243.097],
      [9.15, 612.13],
      [9.55, 550.672],
      [9.58, 553.708],
      [10.29, 675.819],
      [11.09, 649.734],
      [11.59, 541.151],
      [11.66, 520.529],
    ],
    [20.279845004377787, 1.4032103162415128],
    94.97375431045887,
  ],
  [
    'power',
    [
      [0.73, 12.08],
      [1.94, 7.088],
      [2.78, 3.537],
      [4.74, 2.977],
      [5.03, 2.67],
      [6.03, 2.698],
      [6.19, 2.457],
      [6.52, 3.654],
      [6.67, 3.012],
      [6.88, 2.937],
      [7.28, 1.001],
      [8.19, 1.701],
      [8.2, 1.575],
      [8.32, 2.081],
      [9.4, 0.716],
    ],
    [9.706877831667345, -0.750920065572164],
    0.7241383066172964,
  ],
  [
    'exponential',
    [
      [1.7, 10.364],
      [3.42, 9.451],
      [3.51, 16.403],
      [4.16, 14.336],
      [4.44, 11.533],
      [5.59, 11.729],
      [6.04, 15.164],
      [7.07, 11.743],
      [7.2, 10.999],
      [7.61, 16.39],
      [9.06, 25.417],
      [9.85, 15.357],
      [9.93, 14.146],
      [10.18, 11.765],
      [11.39, 11.775],
    ],
    [11.541237642002073, 0.02582803913994309],
    3.6281778280432513,
  ],
  [
    'power',
    [
      [1.11, 9.366],
      [1.95, 12.56],
      [2.15, 16.345],
      [2.5, 16.753],
      [5.27, 27.68],
      [6.67, 10.198],
      [6.68, 25.954],
      [7.27, 19.445],
      [8.18, 23.96],
      [9.33, 29.548],
      [10.63, 32.711],
      [10.67, 32.477],
      [11.27, 27.371],
      [11.28, 36.966],
      [12.0, 25.108],
    ],
    [9.780281134281598, 0.46027621609864405],
    5.045181422821071,
  ],
];

describe('curve fitting', () => {
  it('matches NIST Norris for a line', () => {
    const o = run(formula, { points: norris, model: 'linear' });
    const [a, b] = coefs(o);
    near(a, -0.262323073774029, 1e-9);
    near(b, 1.00211681802045, 1e-10);
    near(o.residualError, 0.884796396144373, 1e-9);
    near(o.rSquared, 0.999993745883712, 1e-10);
  });

  it('matches NIST Pontius for a quadratic', () => {
    const o = run(formula, { points: pontius, model: 'polynomial', degree: 2 });
    const [a, b, c] = coefs(o);
    near(a, 0.673565789473684e-3, 1e-8);
    near(b, 0.732059160401003e-6, 1e-9);
    near(c, -0.316081871345029e-14, 1e-8);
    near(o.residualError, 0.205177424076185e-3, 1e-8);
  });

  it('agrees with an independent nonlinear solver on noisy data', () => {
    for (const [model, rows, want, rmse] of noisy) {
      const o = run(formula, { points: pts(rows), model });
      for (const [i, v] of coefs(o).entries()) near(v, want[i], 1e-5);
      near(o.rmse, rmse, 1e-6);
      expect(o.converged).toBe(true);
    }
  });

  it('recovers exact curves and prefers the simplest', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const make = (g: (x: number) => number) => xs.map((x) => ({ x, y: g(x) }));
    expect(run(formula, { points: make((x) => 3 + 2 * x) }).chosen).toBe('Linear');
    expect(run(formula, { points: make((x) => 3 * Math.exp(0.4 * x)) }).chosen).toBe('Exponential');
    expect(run(formula, { points: make((x) => 3 + 2 * Math.log(x)) }).chosen).toBe('Logarithmic');
    expect(run(formula, { points: make((x) => 3 * x ** 1.5) }).chosen).toBe('Power');
    expect(run(formula, { points: make((x) => 5 + (x - 4) ** 2) }).chosen).toBe(
      'Polynomial, degree 2',
    );
  });

  it('writes a centered equation when x sits far from zero', () => {
    const points = Array.from({ length: 12 }, (_, i) => ({
      x: 2000 + i,
      y: 50 + 0.8 * (i - 5) ** 2 + 0.1 * (i - 5) ** 3 + (i % 2) * 0.3,
    }));
    const o = run(formula, { points, model: 'polynomial', degree: 3 });
    expect(o.curve).toContain('(x − 2005.5)');
  });

  describe('curves over calendar years', () => {
    const ys = [10, 16, 27, 44, 70, 120, 190, 310];
    const years = ys.map((y, i) => ({ x: 2018 + i, y }));
    // Reads the written equation back, as a person would.
    const read = (curve: string) => {
      const src = curve
        .slice(4)
        .replace(/−/g, '-')
        .replace(/·/g, '*')
        .replace(/e\^\(([^()]*(?:\([^()]*\))?)\)/, 'Math.exp($1)')
        .replace(/(\d)(?=x|\(x)/, '$1*')
        .replace(/ln\(/, 'Math.log(')
        .replace(/\^/g, '**');
      return (x: number) => new Function('x', `return ${src};`)(x) as number;
    };
    const faithful = (o: Record<string, any>) => {
      const at = read(o.curve);
      for (const r of o.residuals) expect(Math.abs(at(r.x) - r.fit)).toBeLessThan(1.5);
    };

    it('fits fast exponential growth', () => {
      const o = run(formula, { points: years, model: 'exponential', predictAt: 2026 });
      const [a, b, x0] = coefs(o);
      near(a, 10.25402322, 1e-6);
      near(b, 0.48707418, 1e-6);
      expect(x0).toBe(2018);
      near(o.rSquared, 0.999828877, 1e-8);
      expect(o.curve).toBe('y = 10.254·e^(0.48707(x − 2018))');
      near(o.predicted, a * Math.exp(8 * b), 1e-9);
      faithful(o);
      expect(
        run(formula, { points: years })
          .comparison.slice(0, 2)
          .map((r: any) => r.model),
      ).toContain('Exponential');
    });

    it('fits fast decay and gentler growth', () => {
      const down = run(formula, {
        points: years.map((p, i) => ({ x: p.x, y: ys[7 - i] })),
        model: 'exponential',
      });
      near(coefs(down)[0], 310.19136557, 1e-6);
      faithful(down);
      for (const rate of [0.02, 0.1, 0.3, 2])
        for (const start of [-5000, 300, 2020, 1e9]) {
          const points = years.map((p, i) => ({
            x: start + i,
            y: p.y * Math.exp((rate - 0.487) * i),
          }));
          const o = run(formula, { points, model: 'exponential' });
          expect(Math.abs(coefs(o)[1] - rate)).toBeLessThan(0.02);
          const at = read(o.curve);
          const span = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
          for (const r of o.residuals) expect(Math.abs(at(r.x) - r.fit)).toBeLessThan(0.02 * span);
        }
    });

    it('fits steep power and logarithmic curves', () => {
      const o = run(formula, { points: years, model: 'power' });
      const [a, b, x0] = coefs(o);
      near(a, 10.22093378, 1e-6);
      near(b, 985.53023056, 1e-6);
      expect(x0).toBe(2018);
      faithful(o);
      const logs = [10, 30, 41, 50, 56, 61, 66, 70].map((y, i) => ({ x: 2018 + i, y }));
      const l = run(formula, { points: logs, model: 'logarithmic' });
      near(coefs(l)[0], 20.23255977, 1e-6);
      near(coefs(l)[1], 16029.73446725, 1e-6);
      faithful(l);
    });
  });

  it('skips curves that need positive values', () => {
    const points = pts([
      [-2, 4],
      [-1, 1.2],
      [0, 0.1],
      [1, 0.9],
      [2, 4.1],
      [3, 9.2],
    ]);
    const o = run(formula, { points });
    expect(o.comparison.map((r: any) => r.model)).not.toContain('Power');
    expect(o.note).toContain('Left out');
    expect(
      refusal(formula, { points: points.map((p) => ({ x: p.x, y: -p.y })), model: 'exponential' }),
    ).toContain('every y above zero');
  });

  it('refuses unusable input', () => {
    const flat = pts([
      [1, 2],
      [2, 2],
      [3, 2],
    ]);
    expect(refusal(formula, { points: flat })).toContain('all the same');
    const dup = pts([
      [1, 2],
      [1, 3],
      [2, 5],
      [2, 6],
    ]);
    expect(refusal(formula, { points: dup, model: 'polynomial' })).toContain('different x');
    expect(refusal(formula, { points: dup, model: 'power', predictAt: 0 })).toContain('above zero');
    const steep = pts([
      [1, 1],
      [2, 10],
      [3, 101],
      [4, 990],
    ]);
    expect(refusal(formula, { points: steep, model: 'exponential', predictAt: 1000 })).toContain(
      'closer',
    );
  });
});
