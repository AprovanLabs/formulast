import { lgamma } from 'formulast/lib/stats';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { compare, post } from './beta';
import formula from './formula';

const lbeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);

// Evan Miller's closed forms for whole-number shapes.
function beats(aA: number, bA: number, aB: number, bB: number) {
  let t = 0;
  for (let i = 0; i < aB; i++)
    t += Math.exp(lbeta(aA + i, bA + bB) - Math.log(bB + i) - lbeta(1 + i, bB) - lbeta(aA, bA));
  return t;
}
function best3(aA: number, bA: number, aB: number, bB: number, aC: number, bC: number) {
  let t = 0;
  for (let i = 0; i < aA; i++)
    for (let j = 0; j < aB; j++)
      t += Math.exp(
        lbeta(aC + i + j, bA + bB + bC) -
          Math.log((bA + i) * (bB + j)) -
          lbeta(1 + i, bA) -
          lbeta(1 + j, bB) -
          lbeta(aC, bC),
      );
  return 1 - beats(aC, bC, aA, bA) - beats(aC, bC, aB, bB) + t;
}
// E[max(B − A, 0)].
const loss2 = (aA: number, bA: number, aB: number, bB: number) =>
  (aB / (aB + bB)) * beats(aA, bA, aB + 1, bB) - (aA / (aA + bA)) * beats(aA + 1, bA, aB, bB);

const row = (name: string, visitors: number, conversions: number) => ({
  name,
  visitors,
  conversions,
});

describe('quadrature', () => {
  it.each([
    [1, 1, 1, 1],
    [3, 8, 5, 6],
    [20, 180, 28, 170],
    [150, 20, 140, 25],
    [2, 5000, 6, 4800],
    [400, 9600, 430, 9500],
  ])('matches the closed form for Beta(%i, %i) and Beta(%i, %i)', (a, b, c, d) => {
    const [A, B] = compare([post(a, b), post(c, d)], 0.025, false);
    expect(B.best).toBeCloseTo(beats(a, b, c, d), 6);
    expect(B.beats).toBeCloseTo(beats(a, b, c, d), 6);
    expect(A.loss).toBeCloseTo(loss2(a, b, c, d), 7);
    expect(B.loss).toBeCloseTo(loss2(c, d, a, b), 7);
    const [L] = compare([post(a, b), post(c, d)], 0.025, true);
    expect(L.best).toBeCloseTo(beats(a, b, c, d), 6);
    expect(L.loss).toBeCloseTo(loss2(c, d, a, b), 7);
  });

  it('matches the three-variant closed form', () => {
    const r = compare([post(4, 10), post(6, 9), post(7, 12)], 0.025, false);
    expect(r[0].best).toBeCloseTo(best3(6, 9, 7, 12, 4, 10), 6);
    expect(r[1].best).toBeCloseTo(best3(4, 10, 7, 12, 6, 9), 6);
    expect(r[2].best).toBeCloseTo(best3(4, 10, 6, 9, 7, 12), 6);
  });

  // scipy.stats.beta with fine quadrature: low, high, best, loss, beats, ratio low, ratio high.
  // biome-ignore format: compact data
  const reference: [number[][], number, boolean, number[][]][] = [
  [[[121, 1881], [151, 1851], [131, 1901]], 0.025, false, [[0.050426674, 0.071283893, 0.022572468, 0.0153654, 0, 0, 0], [0.064267897, 0.08738445, 0.89599436, 0.00038038516, 0.97053333, 0.99167513, 1.575636], [0.054205888, 0.075542817, 0.081433172, 0.011336457, 0.70190235, 0.83969822, 1.3566843]]],
  [[[3, 8], [5, 6]], 0.025, false, [[0.066739511, 0.55609546, 0.1749226, 0.20067549, 0, 0, 0], [0.18708603, 0.73762192, 0.8250774, 0.018857304, 0.8250774, 0.54401638, 7.2953494]]],
  [[[4, 10], [6, 9], [7, 12]], 0.05, false, [[0.11266578, 0.49464973, 0.14447395, 0.17725408, 0, 0, 0], [0.20607334, 0.60958513, 0.49862265, 0.062968364, 0.75087719, 0.60004588, 3.8383101], [0.1989533, 0.55404556, 0.3569034, 0.094547312, 0.70259386, 0.57085856, 3.514004]]],
  [[[0.5, 20.5], [2.5, 18.5], [0.5, 0.5]], 0.025, false, [[2.4246478e-05, 0.11663898, 0.013090968, 0.496603, 0, 0, 0], [0.021372488, 0.28385326, 0.20567742, 0.4013649, 0.92975108, 0.53840992, 4498.3277], [0.0015413331, 0.99845867, 0.78123161, 0.02041252, 0.92051611, 0.10037855, 16712.873]]],
  [[[1, 1], [1, 1]], 0.025, false, [[0.025, 0.975, 0.5, 0.16666667, 0, 0, 0], [0.025, 0.975, 0.5, 0.16666667, 0.5, 0.05, 19.999718]]],
  [[[50001, 950001], [50801, 949201]], 0.005, false, [[0.049441198, 0.050563983, 0.0048581487, 0.00080047227, 0, 0, 0], [0.050236959, 0.051368213, 0.99514185, 4.7386835e-07, 0.99514185, 1.000061, 1.0321934]]],
  [[[2001, 1000000], [30, 15000], [2100, 990000]], 0.025, false, [[0.0019105377, 0.0020853532, 0.018655793, 0.00021634949, 0, 0, 0], [0.0013471806, 0.0027700651, 0.35047709, 0.0002173455, 0.47524765, 0.67313391, 1.3914852], [0.0020272404, 0.0022081051, 0.63086712, 9.6631381e-05, 0.96898051, 0.99707298, 1.1268415]]],
  [[[11, 991], [501, 501], [900, 100]], 0.025, false, [[0.0054980836, 0.018295025, 0.0, 0.88902218, 0, 0, 0], [0.46906314, 0.53093686, 9.4398447e-91, 0.4, 1.0, 27.214599, 91.145252], [0.88067354, 0.91781171, 1.0, 5.5604938e-109, 1.0, 49.17053, 163.73445]]],
  [[[990, 10], [995, 5], [9990.5, 0.5]], 0.025, false, [[0.98296725, 0.99518967, 6.7800854e-12, 0.0099499551, 0, 0, 0], [0.98978015, 0.99837295, 1.5748317e-06, 0.0049499551, 0.91098328, 0.9976409, 1.0131585], [0.99974859, 0.99999995, 0.99999843, 1.4359269e-10, 1.0, 1.0047807, 1.0172805]]],
  [[[41, 961], [31, 971], [36, 966]], 0.025, true, [[0.029550458, 0.054019075, 0.06825736, 0.011492813, 0, 0, 0], [0.021136939, 0.042509169, 0.69005139, 0.0015127736, 0.88666655, 0.47255297, 1.190806], [0.025313475, 0.048294422, 0.24169125, 0.0065027935, 0.7205053, 0.56219578, 1.3620495]]],
  [[[1, 100001], [3, 100000], [2, 50000]], 0.025, false, [[2.5317552e-07, 3.6887745e-05, 0.042511111, 3.8201124e-05, 0, 0, 0], [6.1866402e-06, 7.2243545e-05, 0.38480741, 1.8201824e-05, 0.875, 0.41323479, 117.99205], [4.8441254e-06, 0.00011142555, 0.57268148, 8.2025239e-06, 0.88888889, 0.37562118, 156.98905]]],
  [[[0.5, 1000000.0], [1.5, 1000000.0]], 0.025, false, [[4.9103468e-10, 2.5119406e-06, 0.18169019, 1.1366177e-06, 0, 0, 0], [1.0789761e-07, 4.6741897e-06, 0.81830981, 1.3661966e-07, 0.81830981, 0.17198443, 2592.485]]],
  [[[5000000.0, 5000000.0], [5001000.0, 5000000.0]], 0.025, false, [[0.4996901, 0.5003099, 0.41153817, 0.00011642199, 0, 0, 0], [0.49974011, 0.50035988, 0.58846185, 6.6426994e-05, 0.58846185, 0.99922383, 1.0009769]]],
  [[[2, 3], [400, 600]], 0.025, false, [[0.067585986, 0.80587955, 0.47537242, 0.083150992, 0, 0, 0], [0.36984782, 0.43053106, 0.52462758, 0.083150992, 0.52462758, 0.49362073, 5.9221772]]],
  ];
  it.each(reference)('matches scipy for %j', (ds, tail, lower, want) => {
    const got = compare(
      ds.map(([a, b]) => post(a, b)),
      tail,
      lower,
    );
    const rel = (g: number, w: number, tol: number) =>
      expect(Math.abs(g / w - 1)).toBeLessThan(tol);
    want.forEach(([low, high, best, loss, bt, rl, rh], i) => {
      const g = got[i];
      rel(g.low, low, 1e-4);
      rel(g.high, high, 1e-4);
      expect(Math.abs(g.best - best)).toBeLessThan(1e-6);
      expect(Math.abs(g.loss - loss)).toBeLessThan(1e-5 * Math.max(loss, 1e-3 * g.mean));
      if (i) {
        expect(Math.abs(g.beats - bt)).toBeLessThan(1e-6);
        rel(g.ratioLow, rl, 2e-3);
        rel(g.ratioHigh, rh, 2e-3);
      }
    });
  });

  // scipy.stats.beta with fine quadrature, for rates near 100% and far tails.
  it.each([
    [4999, 3, 5001, 1, 0.0005, 0.998896597819, 1.0022675823],
    [5001, 1, 5001, 1, 0.0005, 0.99861967872, 1.0013822374],
    [10000000, 0.5, 10000000, 2.5, 0.0005, 0.999998930729, 1.00000043635],
    [10000000, 100, 10000000, 90, 0.0005, 0.999996435307, 1.00000559805],
    [1000000, 50, 1000000, 50, 0.25, 0.999993298186, 1.00000670186],
    [0.5, 0.5, 0.5, 0.5, 0.0005, 1.52201653262e-6, 657186.909871],
    [0.5, 10000000, 0.5, 10000000, 0.0005, 6.16850559589e-7, 1621138.18408],
    [20, 1, 1000, 10, 0.0005, 0.982184625791, 1.44800631079],
    [1000, 10, 20, 1, 0.0005, 0.690604724957, 1.01813851871],
    [3, 8, 5, 6, 0.25, 1.16069410426, 2.65803016926],
    [0.5, 20.5, 2.5, 18.5, 0.0005, 0.0879368309814, 11250352.5724],
    [1000000, 0.5, 500, 0.5, 0.0005, 0.987951947548, 1.00000255445],
    [10, 0.5, 0.5, 10, 0.0005, 2.11635489748e-8, 0.499647220347],
  ])('finds the lift interval for Beta(%f, %f) and Beta(%f, %f)', (a, b, c, d, tail, lo, hi) => {
    const [, B] = compare([post(a, b), post(c, d)], tail, false);
    const tol = 5e-4 * Math.log(hi / lo);
    expect(Math.abs(Math.log(B.ratioLow / lo))).toBeLessThan(tol);
    expect(Math.abs(Math.log(B.ratioHigh / hi))).toBeLessThan(tol);
  });
});

describe('bayesian a/b test', () => {
  it('splits identical variants evenly', () => {
    const o = run(formula, { variants: [row('A', 100, 10), row('B', 100, 10), row('C', 100, 10)] });
    for (const r of o.results) expect(r.chance).toBeCloseTo(100 / 3, 6);
    expect(o.versusControl[0].lift).toBe(0);
  });

  it('finds the lift interval when nearly everyone converts', () => {
    const o = run(formula, {
      variants: [row('A', 5000, 5000), row('B', 5000, 4998)],
      level: 99.9,
    });
    expect(o.versusControl[0].liftLow).toBeCloseTo(-0.2262, 3);
    expect(o.versusControl[0].liftHigh).toBeCloseTo(0.1105, 3);
  });

  it('decides on the loss threshold', () => {
    const variants = [row('A', 1000, 100), row('B', 1000, 105)];
    expect(run(formula, { variants, threshold: 0.001 }).decided).toBe(false);
    expect(run(formula, { variants, threshold: 5 }).decision).toContain('Choose B');
    expect(run(formula, { variants }).decision).toBeNull();
  });

  it('handles odd names', () => {
    const o = run(formula, { variants: [row('__proto__', 100, 10), row('constructor', 100, 30)] });
    expect(o.leader).toBe('constructor');
  });

  it('refuses bad rows', () => {
    expect(refusal(formula, { variants: [row('A', 10, 1), row('a ', 10, 2)] })).toContain(
      'Two variants',
    );
    expect(refusal(formula, { variants: [row('A', 10, 11), row('B', 10, 2)] })).toContain(
      'more conversions',
    );
  });
});
