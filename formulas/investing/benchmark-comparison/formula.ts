import { check, defineFormula, f, mean, stdev, sum } from 'formulast';
import { ESTIMATE, figure, percent, remark } from '../_shared/valuation-risk';

const PER_YEAR = { daily: 252, weekly: 52, monthly: 12, quarterly: 4, annually: 1 };

const series = (label: string, help: string) =>
  f.list({
    label,
    help,
    of: f.percent({ label: 'Return', min: -100, max: 1000 }),
    min: 3,
    max: 1000,
  });

export default defineFormula({
  title: 'Benchmark comparison',
  summary:
    'Scores a portfolio against an index with tracking error, information ratio, Jensen’s alpha, and Treynor ratio.',
  about:
    'These measures judge whether a portfolio beat its benchmark by enough to justify the risk taken. Tracking error is how widely returns stray from the index, and the information ratio is the active return earned per unit of it. Jensen’s alpha is the return left after allowing for the portfolio’s beta. The Treynor ratio is excess return per unit of beta, best read beside the benchmark’s own figure; it is omitted when beta is zero or negative. Enter total returns for the same periods. All results are annualized from arithmetic averages. A few years of monthly data is a sensible minimum, since short records are noisy.',
  tags: [
    'tracking error',
    'information ratio',
    "jensen's alpha",
    'treynor ratio',
    'active return',
    'alpha',
    'risk-adjusted return',
    'performance',
    'portfolio',
    'did my fund beat the market',
  ],
  equation:
    'A = portfolio − benchmark, k = periods per year\nactive return = mean(A) × k\ntracking error = sample sd(A) × √k\ninformation ratio = active return ÷ tracking error\nβ = Cov(portfolio, benchmark) ÷ Var(benchmark)\nα = [(mean(portfolio) − rf) − β × (mean(benchmark) − rf)] × k\nTreynor = (mean(portfolio) − rf) × k ÷ β',
  sources: [
    {
      title: 'Michael C. Jensen, “The Performance of Mutual Funds in the Period 1945–1964” (1968)',
    },
    { title: 'Jack L. Treynor, “How to Rate Management of Investment Funds” (1965)' },
    { title: 'Richard C. Grinold and Ronald N. Kahn, Active Portfolio Management' },
  ],
  caution: ESTIMATE,
  inputs: {
    returns: series(
      'Portfolio returns (%)',
      'Percent per period, oldest first, such as 2.5, -1.2, 0.8.',
    ),
    benchmark: series('Benchmark returns (%)', 'Same periods and order as the portfolio returns.'),
    frequency: f.choice({
      label: 'Each return covers',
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
  },
  outputs: {
    information: f.optional(figure('Information ratio', 2)),
    tracking: percent('Tracking error'),
    active: percent('Active return per year'),
    alpha: percent('Jensen’s alpha per year'),
    treynor: f.optional(percent('Treynor ratio', 2, 'Excess return per year divided by beta.')),
    benchTreynor: percent('Benchmark Treynor ratio'),
    beta: figure('Beta', 2),
    portfolio: percent('Portfolio average return per year'),
    index: percent('Benchmark average return per year'),
    note: remark(),
    count: f.integer({ label: 'Periods used' }),
  },
  compute: ({ returns: p, benchmark: b, frequency, riskFree }) => {
    check(
      p.length === b.length,
      `Give one benchmark return for each portfolio return (now ${p.length} and ${b.length}).`,
      'benchmark',
    );
    const k = PER_YEAR[frequency];
    const rf = Math.expm1(Math.log1p(riskFree / 100) / k) * 100;
    const mp = mean(p);
    const mb = mean(b);
    const vb = sum(b.map((x) => (x - mb) ** 2));
    check(vb > 1e-12, 'The benchmark returns must vary to measure beta.', 'benchmark');
    const beta = sum(p.map((x, j) => (x - mp) * (b[j] - mb))) / vb;
    const diff = p.map((x, j) => x - b[j]);
    const active = mean(diff) * k;
    const sd = stdev(diff);
    const tracking = sd > 1e-9 ? sd * Math.sqrt(k) : 0;
    const notes: string[] = [];
    if (tracking === 0)
      notes.push('The gap to the benchmark never changes, so there is no information ratio.');
    if (beta <= 1e-9) notes.push('The Treynor ratio needs a positive beta.');
    return {
      information: tracking === 0 ? null : active / tracking,
      tracking,
      active,
      alpha: (mp - rf - beta * (mb - rf)) * k,
      treynor: beta > 1e-9 ? ((mp - rf) * k) / beta : null,
      benchTreynor: (mb - rf) * k,
      beta,
      portfolio: mp * k,
      index: mb * k,
      note: notes.length ? notes.join(' ') : null,
      count: p.length,
    };
  },
  examples: [
    {
      title: 'A year of monthly fund returns',
      inputs: {
        returns: [2.9, -1.1, 3.0, 1.8, -3.3, 2.5, 1.9, 0.4, 1.0, -3.0, 4.6, 1.9],
        benchmark: [2.4, -1.6, 3.1, 0.9, -2.8, 1.7, 2.2, -0.5, 1.3, -3.5, 4.0, 1.1],
        riskFree: 4,
      },
      outputs: {
        information: 2.413736589,
        tracking: 1.781470281,
        active: 4.3,
        alpha: 4.247818615,
        treynor: 8.569224093,
        benchTreynor: 4.371512261,
        beta: 1.01193669,
        portfolio: 12.6,
        index: 8.3,
        count: 12,
      },
    },
    {
      title: 'Six years of annual returns',
      inputs: {
        returns: [12, -8, 22, 15, 6, 18],
        benchmark: [10, -10, 20, 12, 8, 14],
        frequency: 'annually',
        riskFree: 3,
      },
      outputs: {
        information: 0.898146239,
        tracking: 2.041241452,
        active: 1.833333333,
        alpha: 1.636422136,
        treynor: 7.584423676,
        benchTreynor: 6,
        beta: 1.032818533,
      },
    },
    {
      title: 'Inverse fund, weekly',
      inputs: {
        returns: [-1.5, 2.0, -0.5, 1.0, -2.5],
        benchmark: [1.0, -2.0, 1.0, -0.5, 2.0],
        frequency: 'weekly',
        riskFree: 2,
      },
      outputs: {
        information: -1.287104179,
        tracking: 24.24046204,
        active: -31.2,
        alpha: -2.224116392,
        treynor: null,
        benchTreynor: 13.61936016,
        beta: -1.12755102,
      },
    },
  ],
  refusals: [
    { inputs: { returns: [1, 2, 3], benchmark: [1, 2, 3, 4] }, message: 'one benchmark return' },
    { inputs: { returns: [1, 2, 3], benchmark: [1, 1, 1] }, message: 'must vary' },
  ],
});
