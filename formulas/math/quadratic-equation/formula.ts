import { check, defineFormula, f } from 'formulast';
import { clean, coefficient, complex, out, quadraticRoots, show } from '../_shared/num';

export default defineFormula({
  title: 'Quadratic equation',
  summary: 'Solves ax² + bx + c = 0 and finds the vertex of its parabola.',
  about:
    'Enter the three coefficients of a quadratic. The discriminant b² − 4ac tells you what to expect: two real roots when positive, one repeated root at zero, and a pair of complex roots when negative. The roots are computed in a rearranged form of the quadratic formula that stays accurate when one root is much smaller than the other.',
  tags: [
    'quadratic formula',
    'roots',
    'discriminant',
    'parabola',
    'vertex',
    'polynomial',
    'algebra',
    'solve for x',
    'how to find the roots',
  ],
  equation: 'x = (−b ± √(b² − 4ac)) ÷ 2a\nvertex = (−b ÷ 2a, c − b² ÷ 4a)',
  inputs: { a: coefficient('a'), b: coefficient('b'), c: coefficient('c') },
  outputs: {
    solution: f.text({ label: 'Solution' }),
    nature: f.text({ label: 'Kind of roots' }),
    discriminant: out('Discriminant'),
    root1: f.optional(out('Smaller real root')),
    root2: f.optional(out('Larger real root')),
    vertexX: out('Vertex x'),
    vertexY: out('Vertex y'),
    vertexForm: f.text({ label: 'Vertex form' }),
  },
  compute: ({ a, b, c }) => {
    check(a !== 0, 'a can’t be zero in a quadratic. With a = 0 the equation is linear.', 'a');
    check(Math.abs(a) >= 1e-12, 'Use an a with magnitude of at least 1e-12.', 'a');
    const discriminant = clean(b * b - 4 * a * c, Math.max(b * b, Math.abs(4 * a * c)));
    const [r1, r2] = quadraticRoots(a, b, c);
    const h = -b / (2 * a) || 0;
    const k = clean(c - (b * b) / (4 * a), Math.max(Math.abs(c), (b * b) / (4 * Math.abs(a))));
    const lead = a === 1 ? '' : a === -1 ? '-' : show(a);
    const inner = h === 0 ? 'x' : `(x ${h > 0 ? '-' : '+'} ${show(Math.abs(h))})`;
    const tail = k === 0 ? '' : ` ${k > 0 ? '+' : '-'} ${show(Math.abs(k))}`;
    const real = discriminant >= 0;
    return {
      solution:
        discriminant === 0 ? `x = ${show(r1[0])}` : `x = ${complex(...r1)}, ${complex(...r2)}`,
      nature:
        discriminant > 0
          ? 'Two real roots'
          : discriminant === 0
            ? 'One repeated real root'
            : 'Two complex roots',
      discriminant,
      root1: real ? r1[0] : null,
      root2: real ? r2[0] : null,
      vertexX: h,
      vertexY: k,
      vertexForm: `y = ${lead}${inner}²${tail}`,
    };
  },
  examples: [
    {
      title: 'Two real roots',
      inputs: { a: 2, b: -4, c: -6 },
      outputs: {
        root1: -1,
        root2: 3,
        discriminant: 64,
        vertexX: 1,
        vertexY: -8,
        vertexForm: 'y = 2(x - 1)² - 8',
      },
    },
    {
      title: 'Repeated root',
      inputs: { a: 1, b: 6, c: 9 },
      outputs: { solution: 'x = -3', vertexForm: 'y = (x + 3)²' },
    },
    {
      title: 'Complex roots',
      inputs: { a: 1, b: 2, c: 5 },
      outputs: { solution: 'x = -1 - 2i, -1 + 2i', root1: null, discriminant: -16 },
    },
    {
      title: 'Golden ratio',
      inputs: { a: 1, b: -1, c: -1 },
      outputs: { root1: -0.6180339887, root2: 1.618033989 },
    },
  ],
  refusals: [{ inputs: { a: 0, b: 1, c: 1 }, message: 'linear' }],
});
