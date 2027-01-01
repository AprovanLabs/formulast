import { check, defineFormula, f } from 'formulast';
import { clean, coefficient, complex, out, quadraticRoots, show } from '../_shared/num';
import { solveCubic } from './solve';

export default defineFormula({
  title: 'Cubic equation',
  summary: 'Finds all three roots of ax³ + bx² + cx + d = 0, real or complex.',
  about:
    'Every cubic has at least one real root. The other two are either real or a complex pair. The solver shifts the cubic to remove its squared term, applies Cardano’s formula or the trigonometric method, and polishes each real root with Newton steps. It also reports the inflection point and any local maximum and minimum. Nearly repeated roots are the hardest case and may carry fewer correct digits.',
  tags: [
    'cubic formula',
    'cardano',
    'roots',
    'polynomial',
    'depressed cubic',
    'algebra',
    'solve for x',
    'inflection point',
    'how to solve a cubic equation',
  ],
  equation:
    'substitute x = t − b ÷ 3a → t³ + pt + q = 0\np = (3ac − b²) ÷ 3a²\nq = (2b³ − 9abc + 27a²d) ÷ 27a³\nΔ = 18abcd − 4b³d + b²c² − 4ac³ − 27a²d²',
  sources: [
    {
      title:
        'R. W. D. Nickalls, A new approach to solving the cubic: Cardan’s solution revealed, Mathematical Gazette 77 (1993)',
    },
  ],
  inputs: { a: coefficient('a'), b: coefficient('b'), c: coefficient('c'), d: coefficient('d') },
  outputs: {
    solution: f.text({ label: 'Solution' }),
    nature: f.text({ label: 'Kind of roots' }),
    realRoots: f.list({ label: 'Real roots', of: out('Root') }),
    discriminant: out('Discriminant'),
    inflectionX: out('Inflection point x'),
    inflectionY: out('Inflection point y'),
    turning: f.text({ label: 'Turning points' }),
  },
  compute: ({ a, b, c, d }) => {
    check(
      Math.abs(a) >= 1e-9,
      'Use an a with magnitude of at least 1e-9. With a = 0, use the quadratic solver.',
      'a',
    );
    const F = (x: number) => ((a * x + b) * x + c) * x + d;
    const { real, pair, nature, discriminant, shift, q, qScale } = solveCubic(a, b, c, d);
    const crit = b * b - 3 * a * c;
    let turning = 'None';
    if (clean(crit, Math.max(b * b, Math.abs(3 * a * c))) > 0) {
      const [[x1], [x2]] = quadraticRoots(3 * a, 2 * b, c);
      const pt = (x: number) => `(${show(x, 6)}, ${show(clean(F(x), qScale * Math.abs(a)), 6)})`;
      turning = a > 0 ? `Max ${pt(x1)}, min ${pt(x2)}` : `Min ${pt(x1)}, max ${pt(x2)}`;
    }
    return {
      solution: `x = ${[...real.map((x) => show(x)), ...pair.map((z) => complex(...z))].join(', ')}`,
      nature,
      realRoots: real,
      discriminant,
      inflectionX: -shift || 0,
      inflectionY: clean(q * a, qScale * Math.abs(a)),
      turning,
    };
  },
  examples: [
    {
      title: 'Three real roots',
      inputs: { a: 1, b: -6, c: 11, d: -6 },
      outputs: { realRoots: [1, 2, 3], discriminant: 4, inflectionX: 2, inflectionY: 0 },
    },
    {
      title: 'One real root',
      inputs: { a: 1, b: 0, c: 0, d: -8 },
      outputs: {
        realRoots: [2],
        solution: 'x = 2, -1 - 1.732050808i, -1 + 1.732050808i',
        discriminant: -1728,
      },
    },
    {
      title: 'A repeated root',
      inputs: { a: 1, b: -3, c: 0, d: 4 },
      outputs: { realRoots: [-1, 2], discriminant: 0, nature: 'Three real roots, two equal' },
    },
    {
      title: 'Triple root',
      inputs: { a: 2, b: -6, c: 6, d: -2 },
      outputs: { realRoots: [1], turning: 'None' },
    },
    {
      title: 'Irrational roots',
      inputs: { a: 2, b: 3, c: -11, d: 4 },
      outputs: { realRoots: [-3.331254431, 0.427776048, 1.403478383], discriminant: 4825 },
    },
    {
      title: 'Negative leading coefficient',
      inputs: { a: -1, b: 2, c: -5, d: 10 },
      outputs: { realRoots: [2], solution: 'x = 2, -2.236067977i, 2.236067977i' },
    },
    {
      title: 'One root far from the others',
      inputs: { a: 1, b: 10000, c: 1, d: 0 },
      outputs: {
        nature: 'Three distinct real roots',
        realRoots: [-9999.9999, -0.000100000001, 0],
        discriminant: 99999996,
      },
    },
    {
      title: 'Nearly a quadratic',
      inputs: { a: 1e-8, b: 1, c: 1, d: 1 },
      outputs: {
        nature: 'One real and two complex roots',
        realRoots: [-99999999],
        discriminant: -2.99999986,
      },
    },
    {
      title: 'Double root at zero',
      inputs: { a: 1, b: -5, c: 0, d: 0 },
      outputs: { realRoots: [0, 5], nature: 'Three real roots, two equal' },
    },
  ],
});
