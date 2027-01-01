import { check, defineFormula, f, formatNumber, round, seeded } from 'formulast';
import {
  type Choice,
  certified,
  dot,
  forTarget,
  greedy,
  type M,
  mul,
  type Problem,
  quad,
  tangency,
  trace,
} from './optimize';

const MOST = 8;
const ROWS = 1000;
const STEPS = 600;
const SAMPLES = 40;
/** Variance, relative to the riskiest asset's, treated as none. */
const NONE = 1e-12;
const PERIODS = { daily: 252, weekly: 52, monthly: 12, quarterly: 4, annually: 1 };

const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 2 });
const ratio = (label: string, help?: string) => f.optional(f.number({ label, help, decimals: 2 }));
const show = (v: number, d = 1) => `${formatNumber(v, { decimals: d })}%`;
const SHORT: Record<string, string> = {
  'Lowest volatility': 'Min risk',
  'Highest Sharpe': 'Max Sharpe',
  'Target return': 'Target',
};
const grid = (columns: string[], rows: number[][]) => ({ columns, rows });

const FUNDS = grid(
  ['US stocks', 'Intl stocks', 'Bonds', 'Gold'],
  [
    [-0.6, 1.7, 0.6, 4.5],
    [2.1, -2.3, 0.1, -5.6],
    [2.4, -0.5, -0.6, -1.6],
    [-1.2, -4.3, 0.2, -2.4],
    [7.4, 3.7, 3.3, 5.7],
    [10.4, 6.7, 2.3, -1.5],
    [-1.5, -1.1, 4.2, 4.1],
    [-0.3, 1.1, 2.6, 3.3],
    [5.3, 0.6, -1.5, 2.6],
    [-0.4, 4.5, 1.2, 1.4],
    [-1.2, 0.2, 2.1, 0.9],
    [-8.7, -12.2, -1.3, 0.6],
    [3.2, 12.1, -0.9, 5.0],
    [-1.0, 2.7, 0.5, -2.1],
    [-0.2, 3.7, -2.0, 2.8],
    [-1.8, -2.6, 0.0, 5.6],
    [2.9, 1.8, -1.2, -5.2],
    [7.3, 2.1, -0.8, 7.5],
    [2.2, 1.8, -1.8, -3.3],
    [1.4, 0.0, 0.6, -6.1],
    [2.0, 0.7, -0.3, 0.5],
    [0.6, -4.0, 0.2, 2.1],
    [-7.6, -1.4, 0.2, -1.2],
    [1.4, 6.6, 0.3, -2.0],
  ],
);
const YEARS = grid(
  ['Growth', 'Value', 'Bonds'],
  [
    [2.2, -0.7, -4.9],
    [-10.9, -15.4, 0.8],
    [27.7, 33.2, 7.3],
    [13.9, 6.2, 12.7],
    [21.8, 8.1, 12.4],
    [34.0, 9.4, 1.3],
    [25.5, 3.4, 5.0],
    [9.8, 9.9, 13.2],
    [26.4, 8.0, 3.3],
    [-10.3, -22.0, 8.9],
  ],
);
const PRICES = grid(
  ['Equity fund', 'Bond fund', 'Property fund'],
  [
    [100.0, 100.0, 100.0],
    [92.7, 94.8, 96.0],
    [100.39, 98.69, 99.65],
    [105.31, 104.02, 101.74],
    [117.95, 106.72, 104.39],
    [121.84, 110.24, 108.77],
    [123.43, 110.02, 106.49],
    [124.41, 113.98, 109.68],
    [128.64, 110.79, 119.44],
    [129.29, 111.34, 116.58],
    [134.85, 113.13, 115.88],
    [130.53, 114.26, 124.45],
    [131.32, 117.46, 122.96],
  ],
);

function worst(rows: number) {
  const r = seeded(11);
  const columns = Array.from({ length: MOST }, (_, i) => `A${i + 1}`);
  return grid(
    columns,
    Array.from({ length: rows }, () => {
      const common = r() - 0.5;
      return columns.map((_, j) => 0.2 + 0.1 * j + (1 + j) * (common + r() - 0.5));
    }),
  );
}

export default defineFormula({
  title: 'Efficient frontier',
  summary:
    'Finds the lowest-risk mix of assets for each level of return, from their past returns or prices.',
  about:
    'Enter one column per asset and one row per period. The frontier holds the mixes with the least volatility for each expected return. Expected return is the arithmetic mean times periods per year, and covariance is the sample covariance (n − 1) times periods per year, so the Sharpe ratio is (return − risk-free rate) ÷ volatility. Weights add up to 100% and are long-only unless shorting is allowed. Among mixes with equal risk the one with the higher return is kept, and among equal top returns the less risky one. The frontier is traced exactly along its turning points, and "Proven optimal" confirms that no shift between two assets improves any reported mix. Averages from short histories are noisy, and the optimizer leans hard on them; a weight cap tempers that.',
  tags: [
    'efficient frontier',
    'markowitz',
    'portfolio optimization',
    'mean variance',
    'minimum variance portfolio',
    'maximum sharpe ratio',
    'asset allocation',
    'diversification',
    'modern portfolio theory',
    'how should i split my portfolio',
  ],
  equation:
    'μᵢ = k·mean(rᵢ), Σᵢⱼ = k·cov(rᵢ, rⱼ)\nreturn = wᵀμ, volatility = √(wᵀΣw)\nminimize ½wᵀΣw − λ·wᵀμ subject to Σw = 1 and low ≤ wᵢ ≤ high\nSharpe = (wᵀμ − rf) ÷ √(wᵀΣw)\nrisk shareᵢ = wᵢ·(Σw)ᵢ ÷ wᵀΣw',
  sources: [
    {
      title: 'Markowitz (1952), Portfolio Selection, Journal of Finance 7',
      url: 'https://doi.org/10.1111/j.1540-6261.1952.tb01525.x',
    },
    {
      title:
        'Markowitz (1956), The optimization of a quadratic function subject to linear constraints, Naval Research Logistics Quarterly 3',
    },
    { title: 'Nocedal and Wright, Numerical Optimization, 2nd ed., ch. 16: active-set methods' },
  ],
  caution:
    'These mixes are fitted to past returns, which are a poor guide to future ones. Small changes in the history can move the weights a lot. This is not investment advice.',
  inputs: {
    kind: f.choice({
      label: 'History holds',
      default: 'returns',
      options: { returns: 'Returns (%)', prices: 'Prices' },
    }),
    history: f.grid({
      label: 'History',
      help: 'One column per asset and one row per period, oldest first. You can paste from a spreadsheet.',
      of: f.number({
        label: 'Return',
        min: -100,
        max: 1000,
        follows: {
          kind: {
            returns: { format: 'percent' },
            prices: { label: 'Price', max: 1e12 },
          },
        },
      }),
      min: 3,
      max: ROWS,
      minColumns: 2,
      maxColumns: MOST,
    }),
    frequency: f.choice({
      label: 'Each row covers',
      default: 'monthly',
      options: {
        daily: 'One trading day',
        weekly: 'One week',
        monthly: 'One month',
        quarterly: 'One quarter',
        annually: 'One year',
      },
    }),
    riskFree: f.percent({
      label: 'Annual risk-free rate',
      min: -5,
      max: 50,
      step: 0.25,
      default: 3,
    }),
    goal: f.choice({
      label: 'Pick the mix with',
      default: 'sharpe',
      options: {
        sharpe: 'Highest Sharpe ratio',
        variance: 'Lowest volatility',
        target: 'A target return',
      },
    }),
    target: f.percent({
      label: 'Target annual return',
      help: 'The least risky mix that reaches this return is chosen.',
      min: -1000,
      max: 100000,
      when: { goal: 'target' },
    }),
    cap: f.percent({
      label: 'Largest weight per asset',
      min: 1,
      max: 100,
      default: 100,
      follows: { shorting: { true: { max: 300 } } },
    }),
    shorting: f.boolean({ label: 'Allow short selling', default: false }),
    shortLimit: f.percent({
      label: 'Largest short per asset',
      min: 1,
      max: 200,
      default: 30,
      when: { shorting: true },
    }),
  },
  outputs: {
    sharpe: ratio('Sharpe ratio'),
    expected: pct('Expected annual return'),
    volatility: pct('Annual volatility'),
    mix: f.text({ label: 'Chosen mix' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'No shift of weight between two assets improves any of the optimized mixes.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
    weights: f.table({
      label: 'Weights',
      columns: {
        asset: f.text({ label: 'Asset' }),
        weight: pct('Weight'),
        risk: f.optional(pct('Share of risk', 'Each asset’s contribution to portfolio variance.')),
        ownReturn: pct('Own return'),
        ownVolatility: pct('Own volatility'),
        safest: pct('Lowest-risk mix'),
        best: f.optional(pct('Top-Sharpe mix')),
      },
    }),
    portfolios: f.table({
      label: 'Portfolios compared',
      columns: {
        name: f.text({ label: 'Portfolio' }),
        expected: pct('Return'),
        volatility: pct('Volatility'),
        sharpe: ratio('Sharpe ratio'),
      },
    }),
    plot: f.hidden(
      f.table({
        label: 'Chart points',
        columns: {
          name: f.text({ label: 'Name' }),
          group: f.text({ label: 'Group' }),
          volatility: pct('Annual volatility'),
          expected: f.optional(pct('Annual return')),
          frontier: f.optional(pct('Efficient frontier')),
        },
      }),
    ),
    frontier: f.table({
      label: 'Frontier',
      columns: {
        volatility: pct('Volatility'),
        expected: pct('Return'),
        sharpe: ratio('Sharpe ratio'),
      },
    }),
    composition: f.grid({
      label: 'Weights along the frontier',
      of: pct('Weight'),
      help: 'The first column is the annual return in percent.',
    }),
    correlation: f.grid({
      label: 'Correlation of returns',
      labels: true,
      of: f.optional(f.number({ label: 'Correlation', decimals: 2 })),
    }),
    covariance: f.hidden(
      f.grid({
        label: 'Annual covariance (squared percent)',
        labels: true,
        of: f.number({ label: 'Covariance' }),
      }),
    ),
    periods: f.integer({ label: 'Periods used' }),
  },
  headline: { goal: { variance: 'volatility', target: 'volatility' } },
  chart: [
    {
      type: 'scatter',
      table: 'plot',
      title: 'Risk and return',
      x: 'volatility',
      y: ['expected'],
      group: 'group',
      label: 'name',
      trend: 'frontier',
    },
    {
      type: 'bar',
      table: 'weights',
      title: 'Chosen weights and share of risk',
      x: 'asset',
      y: ['weight', 'risk'],
      open: true,
    },
    {
      type: 'area',
      table: 'composition',
      title: 'Weights along the frontier',
      stacked: true,
    },
    {
      type: 'heatmap',
      table: 'correlation',
      title: 'Correlation of returns',
      center: 0,
      range: [-1, 1],
    },
  ],
  compute: ({ kind, history, frequency, riskFree, goal, target, cap, shorting, shortLimit }) => {
    const names = history.columns.map((c, i) => c.trim() || `Asset ${i + 1}`);
    const n = names.length;
    const seen = new Set<string>();
    for (const name of names) {
      check(
        !seen.has(name.toLowerCase()),
        `Two assets are named "${name}". Give each column its own name.`,
        'history',
      );
      seen.add(name.toLowerCase());
    }
    const lo = shorting ? -shortLimit / 100 : 0;
    const hi = cap / 100;
    check(
      n * hi >= 1 - 1e-12,
      `${n} assets capped at ${show(cap)} each can’t add up to 100%. Raise the cap to at least ${show(Math.ceil(1000 / n) / 10)}.`,
      'cap',
    );

    let data: M = history.rows;
    if (kind === 'prices') {
      check(
        data.every((r) => r.every((v) => v >= 1e-6)),
        'Prices must be above zero. Replace the grid with prices, oldest first, or switch back to returns.',
        'history',
      );
      check(data.length >= 4, 'Give at least four rows of prices.', 'history');
      data = data.slice(1).map((r, t) =>
        r.map((v, j) => {
          const x = (v / history.rows[t][j] - 1) * 100;
          check(
            x <= 1000,
            `${names[j]} rises more than 1000% in row ${t + 2}. Check that price.`,
            'history',
          );
          return x;
        }),
      );
    }
    const T = data.length;
    const k = PERIODS[frequency];
    const avg = names.map((_, j) => data.reduce((t, r) => t + r[j], 0) / T);
    const dev = names.map((_, j) => {
      const col = data.map((r) => r[j]);
      const flat = col.every((v) => v === col[0]);
      return col.map((v) => (flat ? 0 : v - avg[j]));
    });
    const cov: M = names.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) cov[i][j] = cov[j][i] = (dot(dev[i], dev[j]) / (T - 1)) * k;
    const mu = avg.map((m) => m * k);
    const big = Math.max(...cov.map((r, i) => r[i]));
    check(
      big > 1e-12,
      'Every asset has the same return in each period, so there is no risk to measure.',
      'history',
    );

    // Solve on a unit scale so tolerances hold for any data.
    const mid = mu.reduce((t, m) => t + m, 0) / n;
    const spread = Math.max(...mu.map((m) => Math.abs(m - mid)));
    const level = spread <= 1e-9 * Math.max(1, Math.abs(mid));
    const unit = level ? 1 : spread;
    const P: Problem = {
      h: cov.map((r) => r.map((v) => v / big)),
      mu: mu.map((m) => (level ? 0 : (m - mid) / unit)),
      lo,
      hi: Math.min(hi, 1 - lo * (n - 1)),
      left: STEPS,
      failed: false,
    };
    const path = trace(P);
    const tidy = (w: number[]) =>
      w.map((v) => {
        const c = Math.min(hi, Math.max(lo, v));
        return Math.abs(c) < 1e-10 ? 0 : c;
      });
    const stats = (w: number[]) => {
      const v = quad(P.h, w);
      const e = dot(mu, w);
      const s = v <= NONE ? 0 : Math.sqrt(v * big);
      return { expected: e, volatility: s, sharpe: s > 0 ? (e - riskFree) / s : null };
    };

    const safe: Choice = { w: path.start, lam: 0 };
    const top: Choice = { w: path.end, lam: path.lam };
    const r0 = dot(mu, safe.w);
    const r1 = dot(mu, top.w);
    const tiny = 1e-9 * Math.max(1, unit);
    const notes: string[] = [];

    let best: Choice | null = null;
    if (r1 <= riskFree + tiny) {
      notes.push(
        `No mix returns more than the ${show(riskFree, 2)} risk-free rate, so there is no highest-Sharpe mix.`,
      );
    } else if (quad(P.h, safe.w) <= NONE && r0 > riskFree + tiny) {
      best = safe;
      notes.push(
        'One mix beats the risk-free rate with no volatility in this history, so its Sharpe ratio is unbounded.',
      );
    } else best = tangency(P, path, (riskFree - mid) / unit);

    let chosen: Choice = safe;
    let aimed: Choice | null = null;
    if (goal === 'sharpe') {
      if (best) chosen = best;
      else notes.push('The lowest-volatility mix is shown instead.');
    } else if (goal === 'target') {
      const slack = 1e-6 * Math.max(1, Math.abs(r0), Math.abs(r1));
      check(
        target <= r1 + slack,
        `The highest return these assets can reach is ${show(r1, 2)}. Lower the target.`,
        'target',
      );
      check(
        target >= r0 - slack,
        `The lowest-volatility mix already returns ${show(r0, 2)}. Choose a target from there up to ${show(r1, 2)}.`,
        'target',
      );
      aimed = target <= r0 ? safe : target >= r1 ? top : forTarget(P, path, (target - mid) / unit);
      chosen = aimed;
    }
    if (T <= n)
      notes.push(
        `With ${T} periods and ${n} assets the covariance is unreliable. Add more history.`,
      );
    const optimal =
      !P.failed &&
      [safe, top, best, aimed].every((c) => !c || certified(P, c)) &&
      dot(P.mu, greedy(P)) - dot(P.mu, top.w) < 1e-7;
    if (!optimal) notes.push('The solver stopped early, so these mixes may not be the best.');

    const w = tidy(chosen.w);
    const mine = stats(w);
    const hw = mul(P.h, w);
    const v = quad(P.h, w);
    const wSafe = tidy(safe.w);
    const wBest = best ? tidy(best.w) : null;

    const order = names
      .map((_, i) => i)
      .filter((i) => Math.abs(w[i]) >= 0.0005)
      .sort((a, b) => w[b] - w[a]);
    const parts = order.map((i) => `${show(w[i] * 100)} ${names[i]}`);
    const mix =
      parts.length > 4
        ? `${parts.slice(0, 4).join(', ')}, and ${parts.length - 4} more`
        : parts.join(', ');

    const a = dot(P.mu, safe.w);
    const b = dot(P.mu, top.w);
    const sample = (count: number) =>
      b - a <= 1e-9
        ? [wSafe]
        : Array.from({ length: count }, (_, i) =>
            i === 0
              ? wSafe
              : i === count - 1
                ? tidy(top.w)
                : tidy(forTarget(P, path, a + ((b - a) * i) / (count - 1)).w),
          );
    const curve = sample(SAMPLES);
    const front = curve.map(stats);

    const even = names.map(() => 1 / n);
    const named: [string, number[]][] = [['Lowest volatility', wSafe]];
    if (wBest) named.push(['Highest Sharpe', wBest]);
    if (aimed) named.push(['Target return', w]);
    named.push(['Highest return', tidy(top.w)]);

    // Labels are drawn only on charts of at most 20 points.
    const marks = named.slice(0, -1).map(([full, x]) => {
      const name = SHORT[full];
      const s = stats(x);
      return {
        name,
        group: 'Portfolios',
        volatility: s.volatility,
        expected: s.expected,
        frontier: s.expected,
      };
    });
    const own = names.map((name, i) => ({
      name,
      group: 'Single assets',
      volatility: Math.sqrt(cov[i][i]),
      expected: mu[i],
      frontier: null,
    }));
    const line = sample(20 - marks.length - n).map((x) => {
      const s = stats(x);
      return {
        name: '',
        group: 'Portfolios',
        volatility: s.volatility,
        expected: null,
        frontier: s.expected,
      };
    });

    return {
      sharpe: mine.sharpe,
      expected: mine.expected,
      volatility: mine.volatility,
      mix,
      optimal,
      note: notes.length ? notes.join(' ') : null,
      weights: names.map((asset, i) => ({
        asset,
        weight: w[i] * 100,
        risk: v <= NONE ? null : ((w[i] * hw[i]) / v) * 100,
        ownReturn: mu[i],
        ownVolatility: Math.sqrt(cov[i][i]),
        safest: wSafe[i] * 100,
        best: wBest ? wBest[i] * 100 : null,
      })),
      portfolios: [...named, ['Equal weights', even] as [string, number[]]].map(([name, x]) => ({
        name,
        ...stats(x),
      })),
      plot: [...marks, ...line, ...own],
      frontier: front,
      composition: {
        columns: ['Annual return (%)', ...names],
        rows: curve.map((x, i) => [front[i].expected, ...x.map((y) => y * 100)]),
      },
      correlation: {
        columns: names,
        labels: names,
        rows: cov.map((r, i) =>
          r.map((c, j) => {
            const d = Math.sqrt(cov[i][i] * cov[j][j]);
            return d > 0 ? round(Math.max(-1, Math.min(1, c / d)), 2) + 0 : null;
          }),
        ),
      },
      covariance: { columns: names, labels: names, rows: cov },
      periods: T,
    };
  },
  checks: {
    'Weights add up to 100%': (o) =>
      [
        o.weights.map((r) => r.weight),
        o.weights.map((r) => r.safest),
        ...o.composition.rows.map((r) => r.slice(1)),
      ].every((r) => Math.abs(r.reduce((t, x) => t + x, 0) - 100) < 1e-5),
    'Weights respect the limits': (o, i) =>
      o.weights.every(
        (r) => r.weight <= i.cap + 1e-6 && r.weight >= (i.shorting ? -i.shortLimit : 0) - 1e-6,
      ),
    'More return costs more risk': (o) =>
      !o.optimal ||
      o.frontier.every((p, i) => {
        if (!i) return true;
        const q = o.frontier[i - 1];
        const tol = 1e-5 * Math.max(1, Math.abs(p.expected), p.volatility);
        return p.expected >= q.expected - tol && p.volatility >= q.volatility - tol;
      }),
    'No mix is safer than the lowest-volatility one': (o) => {
      const low = o.portfolios[0].volatility;
      return !o.optimal || o.portfolios.every((p) => p.volatility >= low - 1e-5 * Math.max(1, low));
    },
    'The top Sharpe mix beats the frontier samples': (o) => {
      const s = o.portfolios.find((p) => p.name === 'Highest Sharpe')?.sharpe;
      return (
        !o.optimal ||
        s === null ||
        s === undefined ||
        o.frontier.every(
          (p) => p.sharpe === null || p.sharpe <= s + 1e-5 * Math.max(1, Math.abs(s)),
        )
      );
    },
  },
  probes: [
    { history: worst(ROWS) },
    { history: worst(ROWS), shorting: true, shortLimit: 100, cap: 200 },
    { history: worst(5), shorting: true, shortLimit: 200, cap: 300 },
    { history: worst(60), cap: 20 },
  ],
  examples: [
    {
      title: 'Four funds over two years',
      inputs: { history: FUNDS, riskFree: 3 },
      outputs: {
        sharpe: 0.705132,
        expected: 9.541704,
        volatility: 9.277281,
        optimal: true,
        weights: [
          { weight: 45.7518, safest: 7.2366, ownReturn: 12.05, ownVolatility: 14.545453 },
          { weight: 11.5313, safest: 3.1785 },
          { weight: 14.4392, safest: 82.0995 },
          { weight: 28.2777, safest: 7.4854 },
        ],
        portfolios: [
          { expected: 5.083128, volatility: 5.2352, sharpe: 0.397908 },
          {},
          {},
          { expected: 8.6625, volatility: 8.318757, sharpe: 0.680691 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Lowest volatility',
      inputs: { history: FUNDS, goal: 'variance' },
      outputs: { expected: 5.083128, volatility: 5.2352, sharpe: 0.397908 },
      tolerance: 0.001,
    },
    {
      title: 'Target return with a 30% cap',
      inputs: { history: FUNDS, goal: 'target', target: 8.5, cap: 30 },
      outputs: {
        expected: 8.5,
        volatility: 7.927013,
        sharpe: 0.69383,
        weights: [
          { weight: 30, safest: 26.6232 },
          { weight: 16.3135, safest: 13.3768 },
          { weight: 28.0107, safest: 30 },
          { weight: 25.6758, safest: 30 },
        ],
        portfolios: [{ volatility: 7.602264 }, { sharpe: 0.693848 }, {}, {}, {}],
      },
      tolerance: 0.001,
    },
    {
      title: 'Short selling with yearly returns',
      inputs: {
        history: YEARS,
        frequency: 'annually',
        riskFree: 2,
        shorting: true,
        shortLimit: 30,
        cap: 130,
      },
      outputs: {
        expected: 10.443086,
        volatility: 6.836275,
        sharpe: 1.235042,
        weights: [{ weight: 48.0161 }, { weight: -30, safest: -1.9687 }, { weight: 81.9839 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Quarterly prices',
      inputs: { kind: 'prices', history: PRICES, frequency: 'quarterly', riskFree: 2 },
      outputs: {
        expected: 7.711748,
        volatility: 6.348994,
        sharpe: 0.89963,
        periods: 12,
        weights: [{ weight: 35.8303 }, { weight: 22.9394, safest: 66.8533 }, { weight: 41.2303 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Nothing beats the risk-free rate',
      inputs: { history: FUNDS, riskFree: 15 },
      outputs: { sharpe: -1.89427, volatility: 5.2352 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { history: FUNDS, cap: 20 }, message: 'at least 25' },
    { inputs: { history: FUNDS, goal: 'target', target: 50 }, message: 'highest return' },
    {
      inputs: {
        history: grid(
          ['A', 'B'],
          [
            [1, 2],
            [1, 2],
            [1, 2],
          ],
        ),
      },
      message: 'no risk',
    },
  ],
});
