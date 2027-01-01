import { check, defineFormula, f } from 'formulast';
import { COBB_SOURCE, cobb, technology } from '../_shared/cobb';
import { money, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Least-cost inputs',
  summary: 'Finds the cheapest labor and capital mix that produces a target output.',
  about:
    'For a Cobb-Douglas technology, cost is lowest where the isoquant just touches an isocost line, so the last dollar spent on either input adds the same output. Spending then splits between labor and capital in proportion to their exponents. The result assumes both inputs can be adjusted freely and their prices do not depend on how much is bought.',
  tags: [
    'cost minimization',
    'least cost combination',
    'isocost',
    'isoquant',
    'cobb douglas',
    'conditional factor demand',
    'input mix',
    'cheapest labor and capital mix',
  ],
  equation:
    'Q = A Lᵅ Kᵝ\nK ÷ L = (β ÷ α)(w ÷ r)\nL = (Q ÷ A)^(1/(α+β)) × (α r ÷ β w)^(β/(α+β))\ncost = wL + rK',
  sources: [COBB_SOURCE],
  inputs: {
    target: f.number({ label: 'Target output', min: 1e-6, max: 1e9 }),
    wage: f.money({ label: 'Wage per unit of labor (w)', min: 1e-6, max: 1e9 }),
    rental: f.money({ label: 'Rental price of capital (r)', min: 1e-6, max: 1e9 }),
    ...technology,
  },
  outputs: {
    cost: money('Minimum cost'),
    labor: num('Labor'),
    capital: num('Capital'),
    laborCost: money('Spending on labor'),
    capitalCost: money('Spending on capital'),
    laborShare: pct('Labor share of cost', 1),
    average: money('Average cost'),
    marginal: money('Marginal cost'),
    curve: f.table({
      label: 'Isoquant and isocost',
      columns: { l: num('Labor'), isoquant: num('Isoquant'), isocost: f.optional(num('Isocost')) },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'l',
    y: ['isoquant', 'isocost'],
    title: 'Capital against labor',
  },
  compute: ({ target: Q, wage: w, rental: r, scale: A, alpha: a, beta: b }) => {
    const s = a + b;
    const ratio = (b * w) / (a * r);
    const L = Math.exp((Math.log(Q / A) - b * Math.log(ratio)) / s);
    const K = ratio * L;
    const cost = w * L + r * K;
    check(
      Number.isFinite(cost) && cost < 1e30 && L > 1e-30 && K > 1e-30,
      'These exponents and prices give an implausibly extreme mix. Check the inputs.',
      'alpha',
    );
    const curve = [];
    for (let i = -6; i <= 6; i++) {
      const l = L * 2 ** (i / 6);
      const iso = (cost - w * l) / r;
      curve.push({
        l,
        isoquant: Math.exp((Math.log(Q) - Math.log(cobb(A, l, 1, a, b))) / b),
        isocost: iso >= 0 ? iso : null,
      });
    }
    check(
      curve.every((p) => Number.isFinite(p.isoquant)),
      'These exponents give an implausibly steep isoquant. Raise the exponents.',
      'beta',
    );
    return {
      cost,
      labor: L,
      capital: K,
      laborCost: w * L,
      capitalCost: r * K,
      laborShare: (a / s) * 100,
      average: cost / Q,
      marginal: cost / (s * Q),
      curve,
    };
  },
  examples: [
    {
      title: 'Labor dearer than capital',
      inputs: { target: 100, wage: 40, rental: 10, alpha: 0.5, beta: 0.5 },
      outputs: { labor: 50, capital: 200, cost: 4000, average: 40, marginal: 40 },
    },
    {
      title: 'Unequal exponents',
      inputs: { target: 64, wage: 20, rental: 30, scale: 2, alpha: 0.6, beta: 0.4 },
      outputs: { labor: 44.2612, capital: 19.6716, cost: 1475.37, laborShare: 60 },
      tolerance: 0.01,
    },
    {
      title: 'Decreasing returns to scale',
      inputs: { target: 4, wage: 9, rental: 1, alpha: 0.25, beta: 0.25 },
      outputs: { labor: 5.33333, capital: 48, cost: 96, average: 24, marginal: 48 },
      tolerance: 0.001,
    },
  ],
});
