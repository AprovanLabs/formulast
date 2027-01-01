import { defineFormula, f, steps } from 'formulast';
import { COBB_SOURCE, cobb, technology } from '../_shared/cobb';
import { near, num, text } from '../_shared/fields';

export default defineFormula({
  title: 'Cobb-Douglas production',
  summary:
    'Computes output, marginal products, and returns to scale for a Cobb-Douglas production function.',
  about:
    'The Cobb-Douglas function Q = A × Lᵅ × Kᵝ links output to labor and capital. Each exponent is the percent rise in output from a 1% rise in that input. Their sum gives returns to scale: above 1, doubling both inputs more than doubles output. Marginal products are the extra output from a little more of one input. The chart varies labor while holding capital fixed.',
  tags: [
    'cobb douglas',
    'production function',
    'returns to scale',
    'marginal product of labor',
    'marginal product of capital',
    'how to find output from inputs',
    'mrts',
    'total factor productivity',
    'output elasticity',
  ],
  equation:
    'Q = A Lᵅ Kᵝ\nMPL = α Q ÷ L; MPK = β Q ÷ K\nMRTS = MPL ÷ MPK\nreturns to scale: α + β compared with 1',
  sources: [COBB_SOURCE],
  inputs: {
    labor: f.number({ label: 'Labor (L)', min: 1e-6, max: 1e9 }),
    capital: f.number({ label: 'Capital (K)', min: 1e-6, max: 1e9 }),
    ...technology,
  },
  outputs: {
    output: num('Output'),
    returns: text('Returns to scale'),
    scaleSum: num('Sum of exponents'),
    mpl: num('Marginal product of labor', 3),
    mpk: num('Marginal product of capital', 3),
    apl: num('Average product of labor', 3),
    apk: num('Average product of capital', 3),
    mrts: num(
      'Marginal rate of technical substitution',
      3,
      'Capital that one more unit of labor can replace.',
    ),
    curve: f.table({ label: 'Output by labor', columns: { l: num('Labor'), q: num('Output') } }),
  },
  chart: { type: 'line', table: 'curve', x: 'l', y: ['q'], title: 'Output as labor varies' },
  compute: ({ labor: L, capital: K, scale: A, alpha: a, beta: b }) => {
    const q = cobb(A, L, K, a, b);
    const s = a + b;
    return {
      output: q,
      returns: near(s, 1) ? 'Constant' : s > 1 ? 'Increasing' : 'Decreasing',
      scaleSum: s,
      mpl: (a * q) / L,
      mpk: (b * q) / K,
      apl: q / L,
      apk: q / K,
      mrts: (a * K) / (b * L),
      curve: steps(0, 2 * L, 21).map((l) => ({ l, q: cobb(A, l, K, a, b) })),
    };
  },
  examples: [
    {
      title: 'Constant returns',
      inputs: { labor: 100, capital: 50, scale: 2, alpha: 0.75, beta: 0.25 },
      outputs: { output: 168.1793, returns: 'Constant', mpl: 1.26134, mpk: 0.840896, mrts: 1.5 },
      tolerance: 0.001,
    },
    {
      title: 'Increasing returns',
      inputs: { labor: 16, capital: 16, alpha: 0.75, beta: 0.5 },
      outputs: { output: 32, returns: 'Increasing', mpl: 1.5, mpk: 1 },
    },
    {
      title: 'Decreasing returns',
      inputs: { labor: 8, capital: 8, scale: 10, alpha: 0.5, beta: 0.25 },
      outputs: { output: 47.5683, returns: 'Decreasing' },
      tolerance: 0.001,
    },
  ],
});
