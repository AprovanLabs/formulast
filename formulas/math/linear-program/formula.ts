import { check, defineFormula, f, seeded } from 'formulast';
import { MAX_ROWS, MAX_VARS, readModel } from './model';
import { type Row, simplex } from './simplex';

/** Drops floating-point dust. */
const tidy = (v: number, scale = 1) =>
  Math.abs(v) <= 1e-9 * Math.abs(scale) ? 0 : Number(v.toPrecision(12));

const STATUS = {
  optimal: 'Optimal solution found',
  infeasible: 'Infeasible: no solution meets every constraint',
  unbounded: 'Unbounded: the objective can improve forever',
  limit: 'Stopped at the step limit',
};

const dot = (a: number[], x: number[]) => a.reduce((t, v, j) => t + v * x[j], 0);

function matrix(objective: string, constraints: string) {
  const { obj, rows, vars } = readModel(objective, constraints);
  const vec = (t: Map<string, number>) => vars.map((v) => t.get(v) ?? 0);
  return {
    obj,
    rows,
    vars,
    c: vec(obj.t),
    A: rows.map((r): Row => ({ a: vec(r.t), op: r.op, b: r.b })),
  };
}

/** A dense model of the largest size, to test the work budget. */
function largest(free: boolean) {
  const r = seeded(7);
  const names = Array.from({ length: MAX_VARS }, (_, i) => `x${i}`);
  const line = () => names.map((v) => `${(r() * 9 + 1).toFixed(1)}${v}`).join('+');
  return {
    objective: line(),
    constraints: Array.from(
      { length: MAX_ROWS },
      (_, i) => `${line()} ${i % 6 ? '<=' : '>='} ${i % 6 ? 300 + i * 10 : 60}`,
    ).join('\n'),
    nonNegative: !free,
  };
}

export default defineFormula({
  title: 'Linear program',
  summary: 'Finds the best mix of variables for a linear objective under constraints you write.',
  about:
    'Write an objective such as 40 chairs + 90 tables and one constraint per line, such as wood: 2 chairs + 5 tables <= 100. Use <=, >=, =, or a range like 5 <= chairs <= 20. The two-phase simplex method finds the optimum or reports that the model is infeasible or unbounded. Slack is the unused room in a constraint. A shadow price is how much the objective changes when that constraint’s limit rises by one. Reduced cost is the change from forcing one unit of an unused variable into the plan. Names such as e and tau are variables here; pi keeps its usual value. Variables are continuous and, unless you allow otherwise, zero or more. Models can have up to 12 variables and 24 constraints.',
  tags: [
    'linear programming',
    'simplex method',
    'linear optimization',
    'lp solver',
    'shadow price',
    'maximize profit',
    'product mix',
    'how to solve a linear program',
    'optimization with constraints',
  ],
  equation:
    'maximize or minimize c·x\nsubject to A·x ≤ b (or ≥, =) and x ≥ 0\nshadow price = ∂(objective) ÷ ∂b',
  sources: [
    { title: 'Dantzig, Linear Programming and Extensions (1963)' },
    {
      title:
        'Bland, New finite pivoting rules for the simplex method, Math. of Operations Research 2 (1977)',
    },
    { title: 'Hillier and Lieberman, Introduction to Operations Research, chapters 3–4' },
  ],
  inputs: {
    goal: f.choice({
      label: 'Goal',
      options: { max: 'Maximize', min: 'Minimize' },
      default: 'max',
    }),
    objective: f.text({
      label: 'Objective',
      maxLength: 500,
      help: 'A linear expression such as 3x + 5y.',
    }),
    constraints: f.bulk({
      label: 'Constraints',
      maxLength: 4000,
      help: 'One per line, such as labor: 2x + y <= 40. Use <=, >=, =, or 1 <= x <= 9.',
    }),
    nonNegative: f.boolean({ label: 'Variables must be zero or more', default: true }),
  },
  outputs: {
    best: f.optional(
      f.number({
        label: 'Maximum objective',
        follows: { goal: { min: { label: 'Minimum objective' } } },
      }),
    ),
    status: f.choice({ label: 'Outcome', options: STATUS }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    solution: f.table({
      label: 'Solution',
      columns: {
        variable: f.text({ label: 'Variable' }),
        value: f.number({ label: 'Value' }),
        contribution: f.number({ label: 'Contribution' }),
        reducedCost: f.number({ label: 'Reduced cost' }),
      },
    }),
    limits: f.table({
      label: 'Constraints at the solution',
      columns: {
        constraint: f.text({ label: 'Constraint' }),
        used: f.number({ label: 'Left side' }),
        slack: f.number({ label: 'Slack' }),
        shadowPrice: f.number({ label: 'Shadow price' }),
        binding: f.boolean({ label: 'Binding' }),
      },
    }),
    pivots: f.integer({ label: 'Simplex pivots' }),
  },
  compute: ({ goal, objective, constraints, nonNegative }) => {
    const { obj, rows, vars, c, A } = matrix(objective, constraints);
    const sign = goal === 'max' ? 1 : -1;
    const n = vars.length;
    const widen = (a: number[]) => (nonNegative ? a : [...a, ...a.map((v) => -v)]);
    const s = simplex(
      widen(c.map((v) => sign * v)),
      A.map((r) => ({ ...r, a: widen(r.a) })),
    );
    if (s.status !== 'optimal')
      return {
        best: null,
        status: s.status,
        optimal: false,
        solution: [],
        limits: [],
        pivots: s.pivots,
      };
    const x = vars.map((_, j) => s.x[j] - (nonNegative ? 0 : s.x[n + j]));
    const big = Math.max(1, ...x.map(Math.abs));
    const value = obj.k + dot(c, x);
    const cbig = Math.max(...c.map(Math.abs), 1e-9);
    check(Math.abs(value) < 1e100, 'The solution is too large to report.');
    return {
      best: tidy(value, cbig * big),
      status: 'optimal' as const,
      optimal: true,
      solution: vars.map((variable, j) => ({
        variable,
        value: tidy(x[j], big),
        contribution: tidy(c[j] * x[j], cbig * big),
        reducedCost: nonNegative ? tidy(sign * s.reduced[j], cbig) : 0,
      })),
      limits: rows.map((r, i) => {
        const act = dot(A[i].a, x);
        const size = Math.max(Math.abs(r.b), ...A[i].a.map((v, j) => Math.abs(v * x[j])), 1e-9);
        const gap = r.op === '<=' ? r.b - act : r.op === '>=' ? act - r.b : 0;
        const slack = gap <= 1e-7 * size ? 0 : tidy(gap, 0);
        const price = sign * s.dual[i];
        return {
          constraint: r.label,
          used: tidy(act + r.shift, size),
          slack,
          shadowPrice:
            Math.abs(price) * Math.max(...A[i].a.map(Math.abs)) <= 1e-8 * cbig ? 0 : tidy(price, 0),
          binding: slack === 0,
        };
      }),
      pivots: s.pivots,
    };
  },
  checks: {
    'Only an optimum has a value': (o) =>
      (o.status === 'optimal') === o.optimal && o.optimal === (o.best !== null),
    'Every constraint holds': (o, i) => {
      if (!o.optimal) return true;
      const { A } = matrix(i.objective, i.constraints);
      const x = o.solution.map((s) => s.value);
      if (i.nonNegative && x.some((v) => v < 0)) return 'negative variable';
      return A.every((r) => {
        const d = dot(r.a, x) - r.b;
        const tol = 1e-5 * Math.max(1, Math.abs(r.b), dot(r.a.map(Math.abs), x.map(Math.abs)));
        return r.op === '<=' ? d <= tol : r.op === '>=' ? d >= -tol : Math.abs(d) <= tol;
      });
    },
    'Dual prices reproduce the objective': (o, i) => {
      if (!o.optimal) return true;
      const { A, obj } = matrix(i.objective, i.constraints);
      const dual =
        dot(
          A.map((r) => r.b),
          o.limits.map((l) => l.shadowPrice),
        ) + obj.k;
      const size = dot(
        A.map((r) => Math.abs(r.b)),
        o.limits.map((l) => Math.abs(l.shadowPrice)),
      );
      return (
        Math.abs(dual - o.best!) <= 1e-5 * Math.max(1, Math.abs(o.best!), size) ||
        `dual ${dual} vs ${o.best}`
      );
    },
  },
  probes: [largest(false), largest(true)],
  examples: [
    {
      title: 'Furniture workshop product mix',
      inputs: {
        objective: '45 chairs + 80 tables + 110 desks',
        constraints:
          'Wood: 5 chairs + 20 tables + 25 desks <= 400\nLabor: 2 chairs + 8 tables + 4 desks <= 120\nStorage: chairs + tables + desks <= 30\nChair orders: chairs >= 10\nTable orders: tables >= 4',
      },
      outputs: {
        best: 2107.5,
        status: 'optimal',
        optimal: true,
        solution: [{ value: 16.5 }, { value: 4 }, { value: 9.5 }],
        limits: [
          { slack: 0, shadowPrice: 3.25 },
          { slack: 17, shadowPrice: 0 },
          { slack: 0, shadowPrice: 28.75 },
          { slack: 6.5, shadowPrice: 0 },
          { slack: 0, shadowPrice: -13.75 },
        ],
      },
    },
    {
      title: 'Wyndor Glass textbook problem',
      inputs: { objective: '3x + 5y', constraints: 'x <= 4\n2y <= 12\n3x + 2y <= 18' },
      outputs: {
        best: 36,
        solution: [{ value: 2 }, { value: 6 }],
        limits: [{ slack: 2, shadowPrice: 0 }, { shadowPrice: 1.5 }, { shadowPrice: 1 }],
      },
    },
    {
      title: 'Cheapest feed mix',
      inputs: {
        goal: 'min',
        objective: '0.6 bran + 0.35 oats + 0.5 soy',
        constraints:
          'Energy: 5 bran + 7 oats + 6 soy >= 40\nProtein: 4 bran + 2 oats + 9 soy >= 30\nFiber: 2 bran + oats + 1.5 soy <= 30\nBatch: bran + oats + soy >= 10',
      },
      outputs: {
        best: 3.714285714285714,
        solution: [
          { value: 0, reducedCost: 0.20714285714285713 },
          { value: 8.571428571428571 },
          { value: 1.4285714285714286 },
        ],
        limits: [
          { slack: 28.57142857142857 },
          { shadowPrice: 0.021428571428571432 },
          { slack: 19.285714285714285 },
          { shadowPrice: 0.3071428571428571 },
        ],
      },
    },
    {
      title: 'Blend with an equality',
      inputs: {
        goal: 'min',
        objective: '2a + 3b + 2.5c',
        constraints: 'a + b + c = 100\na <= 0.6 (a + b + c)\n0.1a + 0.4b >= 0.1c',
      },
      outputs: { best: 220, limits: [{ shadowPrice: 2.2 }, { shadowPrice: -0.5 }, { slack: 2 }] },
    },
    {
      title: 'Variables allowed below zero',
      inputs: {
        objective: 'x - 2y',
        constraints: 'x + y <= 10\n-5 <= y <= 5\nx - y <= 8',
        nonNegative: false,
      },
      outputs: {
        best: 13,
        solution: [{ value: 3 }, { value: -5 }],
        limits: [{ slack: 12 }, { shadowPrice: -1 }, { slack: 10 }, { shadowPrice: 1 }],
      },
    },
    {
      title: 'Conflicting constraints',
      inputs: { objective: 'x + y', constraints: 'x + y <= 4\nx >= 6' },
      outputs: { status: 'infeasible', optimal: false, best: null },
    },
    {
      title: 'No upper limit',
      inputs: { objective: 'x + y', constraints: 'x - y <= 4\ny >= 1' },
      outputs: { status: 'unbounded', optimal: false },
    },
  ],
  refusals: [
    { inputs: { objective: 'x * y', constraints: 'x <= 1' }, message: 'linear' },
    { inputs: { objective: 'x', constraints: 'x < 3' }, message: '<=' },
  ],
});
