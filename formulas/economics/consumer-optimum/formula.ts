import { check, defineFormula, f, steps } from 'formulast';
import { money, need, num, text } from '../_shared/fields';

const wide = {
  tastes: { substitutes: { max: 1e4 }, complements: { max: 1e4 }, quasi: { max: 1e4 } },
};

export default defineFormula({
  title: 'Consumer optimum',
  summary: 'Finds the bundle of two goods that gives the most utility within a budget.',
  about:
    'Choose how the consumer values the two goods. With Cobb-Douglas tastes a fixed share of income goes to each. Perfect substitutes are traded at a constant rate, so the consumer buys only the better bargain. Perfect complements are used in a fixed ratio. With quasilinear tastes, spending on the first good depends only on its price once income is high enough. Goods are treated as divisible and the whole budget is spent.',
  tags: [
    'utility maximization',
    'indifference curve',
    'budget constraint',
    'marshallian demand',
    'consumer choice',
    'what bundle maximizes utility',
    'perfect substitutes',
    'perfect complements',
    'optimal bundle',
    'cobb douglas utility',
  ],
  equation:
    'pₓx + pᵧy = M\nCobb-Douglas U = xᵃyᵇ: x = aM ÷ ((a + b)pₓ)\nsubstitutes U = ax + by: buy the good with more utility per dollar\ncomplements U = min(ax, by): ax = by\nquasilinear U = a ln x + y: x = a pᵧ ÷ pₓ',
  sources: [{ title: 'Varian, Intermediate Microeconomics, chapter 5 (Choice)' }],
  inputs: {
    tastes: f.choice({
      label: 'Preferences',
      default: 'cobb',
      options: {
        cobb: 'Cobb-Douglas: U = xᵃ yᵇ',
        substitutes: 'Perfect substitutes: U = ax + by',
        complements: 'Perfect complements: U = min(ax, by)',
        quasi: 'Quasilinear: U = a ln(x) + y',
      },
    }),
    budget: f.money({ label: 'Budget (M)', min: 0.01, max: 1e12 }),
    px: f.money({ label: 'Price of X', min: 1e-4, max: 1e9 }),
    py: f.money({ label: 'Price of Y', min: 1e-4, max: 1e9 }),
    a: f.number({ label: 'Weight on X (a)', min: 0.01, max: 10, follows: wide, step: 0.1 }),
    b: f.optional(
      f.number({
        label: 'Weight on Y (b)',
        min: 0.01,
        max: 10,
        follows: { tastes: { substitutes: { max: 1e4 }, complements: { max: 1e4 } } },
        step: 0.1,
        when: { tastes: ['cobb', 'substitutes', 'complements'] },
      }),
    ),
  },
  outputs: {
    x: num('Units of X'),
    y: num('Units of Y'),
    spendX: money('Spending on X'),
    spendY: money('Spending on Y'),
    utility: num('Utility'),
    note: text('Kind of solution'),
    mrs: f.optional(
      num('Marginal rate of substitution', 3, 'Units of Y the consumer would give for one more X.'),
    ),
    curve: f.table({
      label: 'Budget line and indifference curve',
      columns: {
        qx: num('X'),
        budgetLine: num('Budget line'),
        indifference: f.optional(num('Indifference curve')),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'qx',
    y: ['budgetLine', 'indifference'],
    title: 'Budget line and best indifference curve',
  },
  compute: ({ tastes, budget: M, px, py, a, b: given }) => {
    const b = tastes === 'quasi' ? 1 : need(given, 'b', 'the weight on Y');
    let x: number;
    let y: number;
    let u: number;
    let note = 'Interior: both goods are bought';
    let mrs: number | null;
    let ic: (q: number) => number | null;
    const maxX = M / px;
    const maxY = M / py;
    if (tastes === 'cobb') {
      x = ((a / (a + b)) * M) / px;
      y = ((b / (a + b)) * M) / py;
      u = x ** a * y ** b;
      mrs = (a * y) / (b * x);
      const [x0, y0] = [x, y];
      ic = (q) => (q <= 0 ? null : y0 * (x0 / q) ** (a / b));
    } else if (tastes === 'substitutes') {
      const vx = a / px;
      const vy = b / py;
      mrs = a / b;
      if (Math.abs(vx - vy) <= 1e-9 * vx) {
        x = maxX / 2;
        note = 'Any bundle on the budget line is equally good; the midpoint is shown';
      } else {
        x = vx > vy ? maxX : 0;
        note = `Corner: only ${vx > vy ? 'X' : 'Y'} is bought`;
      }
      y = (M - px * x) / py;
      u = a * x + b * y;
      const u0 = u;
      ic = (q) => {
        const v = (u0 - a * q) / b;
        return v < -1e-9 * maxY ? null : Math.max(0, v);
      };
    } else if (tastes === 'complements') {
      u = M / (px / a + py / b);
      x = u / a;
      y = u / b;
      mrs = null;
      note = 'Kink: goods bought in fixed proportion';
      const [x0, y0] = [x, y];
      ic = (q) => (q < x0 ? null : y0);
    } else {
      x = (a * py) / px;
      if (x * px >= M) {
        x = maxX;
        note = 'Corner: only X is bought';
      }
      y = Math.max(0, (M - px * x) / py);
      u = a * Math.log(x) + y;
      mrs = a / x;
      const u0 = u;
      ic = (q) => {
        if (q <= 0) return null;
        const v = u0 - a * Math.log(q);
        return v < 0 ? null : v;
      };
    }
    check(Number.isFinite(u), 'Utility is too large to compute. Use smaller weights.', 'a');
    const qs = [...new Set([...steps(0, maxX, 21), x])].sort((p, q) => p - q);
    const curve = qs.map((qx) => {
      const v = ic(qx);
      return {
        qx,
        budgetLine: Math.max(0, maxY - (px / py) * qx),
        indifference: v !== null && v <= 1.5 * maxY ? v : null,
      };
    });
    return { x, y, spendX: x * px, spendY: y * py, utility: u, note, mrs, curve };
  },
  examples: [
    {
      title: 'Cobb-Douglas tastes',
      inputs: { budget: 120, px: 4, py: 3, a: 0.5, b: 0.5 },
      outputs: { x: 15, y: 20, spendX: 60, utility: 17.3205, mrs: 1.33333 },
      tolerance: 0.001,
    },
    {
      title: 'Perfect substitutes',
      inputs: { tastes: 'substitutes', budget: 60, px: 3, py: 5, a: 1, b: 2 },
      outputs: { x: 0, y: 12, utility: 24, note: 'Corner: only Y is bought' },
    },
    {
      title: 'Perfect complements',
      inputs: { tastes: 'complements', budget: 100, px: 6, py: 2, a: 1, b: 0.5 },
      outputs: { x: 10, y: 20, utility: 10 },
    },
    {
      title: 'Quasilinear tastes',
      inputs: { tastes: 'quasi', budget: 100, px: 2, py: 4, a: 10 },
      outputs: { x: 20, y: 15, utility: 44.9573 },
      tolerance: 0.001,
    },
    {
      title: 'Quasilinear with a tight budget',
      inputs: { tastes: 'quasi', budget: 20, px: 2, py: 4, a: 10 },
      outputs: { x: 10, y: 0, note: 'Corner: only X is bought' },
    },
  ],
  refusals: [{ inputs: { budget: 100, px: 2, py: 2, a: 0.5 }, message: 'weight on Y' }],
});
