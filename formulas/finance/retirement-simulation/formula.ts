import { check, defineFormula, f, formatNumber, quantile } from 'formulast';
import { currencyInput } from 'formulast/lib/money';
import { amount, money, names } from '../_shared/w2-money-fields';
import { lognormal, simulate, trialsFor } from './simulate';

const cash = (label: string, help?: string) => money(label, { decimals: 0, help });

export default defineFormula({
  title: 'Retirement simulation',
  summary:
    'Estimates the chance that savings cover your spending through retirement, using hundreds of simulated markets.',
  about:
    'All amounts are in today’s money, so spending and income keep pace with inflation. Each year’s real return is drawn independently from a lognormal distribution whose arithmetic mean and standard deviation are the values you enter; the median compounded return is lower. Fees come off each year’s growth. A path succeeds when every withdrawal is paid in full. Other income offsets spending, and any surplus is saved. The withdrawal rate divides the first year’s net withdrawal by the median balance when withdrawals begin. Monthly timing takes a twelfth at the start of each month with that year’s return spread evenly. Real markets have fatter tails and losing streaks, and taxes are not modeled, so include them in spending. It runs 1,000 paths, or fewer (down to 400) beyond 30 years, so the chance moves a point or two between seeds.',
  tags: [
    'monte carlo',
    'retirement',
    'safe withdrawal rate',
    'sequence of returns risk',
    'will my retirement savings last',
    'can i afford to retire',
    '4% rule',
    'fire',
    'pension',
    'drawdown',
  ],
  equation:
    'σ² = ln(1 + (s ÷ (1 + m))²),  μ = ln(1 + m) − σ² ÷ 2\nyearly growth g = e^(μ + σZ) × (1 − fee),  Z ~ standard normal\nnet withdrawal w = spending − other income\nstart of year: B′ = (B − w) × g\nend of year: B′ = B × g − w\nmonthly: B′ = B × g − (w ÷ 12) × k(g − 1) ÷ (k − 1),  k = g^(1/12)',
  sources: [
    {
      title:
        'Cooley, Hubbard, and Walz, Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable, AAII Journal, 1998',
    },
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods: Lognormal distribution',
      url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda3669.htm',
    },
  ],
  caution:
    'An illustration built on your assumptions, not financial advice or a forecast. Market crashes, taxes, and changing costs can make outcomes worse than shown.',
  inputs: {
    savings: amount('Savings invested', { min: 1, max: 1e10 }),
    spending: amount('Spending per year', {
      max: 1e9,
      help: 'Total yearly spending in today’s money, including taxes.',
    }),
    years: f.integer({
      label: 'Years of withdrawals',
      unit: 'years',
      min: 1,
      max: 50,
      default: 30,
    }),
    meanReturn: f.percent({
      label: 'Average real return',
      min: -5,
      max: 15,
      step: 0.5,
      default: 5,
      help: 'Arithmetic average of one-year returns after inflation, before fees.',
    }),
    volatility: f.percent({
      label: 'Volatility',
      min: 0,
      max: 40,
      step: 1,
      default: 12,
      help: 'Standard deviation of one-year real returns. About 12% for a mixed portfolio, 18% for stocks.',
    }),
    timing: f.choice({
      label: 'Withdrawal timing',
      options: { start: 'Start of each year', monthly: 'Monthly', end: 'End of each year' },
      default: 'start',
    }),
    delay: f.integer({
      label: 'Years before withdrawals start',
      unit: 'years',
      min: 0,
      max: 20,
      default: 0,
      help: 'Savings grow untouched for this long first.',
    }),
    income: f.table({
      label: 'Other income',
      help: 'Pensions, benefits, or rent in today’s money. Year 1 is the first year of withdrawals. Leave the last year empty if it never stops.',
      max: 6,
      default: [],
      columns: {
        source: f.text({ label: 'Source', maxLength: 40 }),
        perYear: amount('Per year'),
        from: f.integer({ label: 'First year', min: 1, max: 50, default: 1 }),
        until: f.optional(f.integer({ label: 'Last year', min: 1, max: 50 })),
      },
    }),
    fee: f.percent({
      label: 'Fees per year',
      min: 0,
      max: 5,
      step: 0.1,
      default: 0,
      help: 'Fund and advice fees as a share of savings.',
    }),
    seed: f.seed(),
    currency: currencyInput(),
  },
  outputs: {
    success: f.percent({ label: 'Chance savings last', decimals: 1 }),
    medianEnd: cash('Median left at the end'),
    lowEnd: cash('Left in a poor outcome (10th percentile)'),
    highEnd: cash('Left in a good outcome (90th percentile)'),
    sustainable: cash('Spending that lasts in 90% of paths'),
    withdrawalRate: f.percent({
      label: 'First-year withdrawal rate',
      decimals: 1,
      help: 'First year’s spending less other income, as a share of savings when withdrawals begin. With a delay, that is the median simulated balance at that point.',
    }),
    runsOut: f.optional(
      f.integer({
        label: 'Typical year savings run out',
        help: 'Median withdrawal year among the paths that fail.',
      }),
    ),
    steadyEnd: cash('Left with a steady return', 'Same average return with no ups and downs.'),
    model: f.text({ label: 'Return model' }),
    trials: f.integer({ label: 'Simulated paths' }),
    path: f.table({
      label: 'Range of outcomes',
      columns: {
        year: f.integer({ label: 'Years from now' }),
        p10: cash('10th'),
        p25: cash('25th'),
        p50: cash('Median'),
        p75: cash('75th'),
        p90: cash('90th'),
        lasting: f.percent({ label: 'Still lasting', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'band',
    table: 'path',
    x: 'year',
    y: ['p50'],
    bands: [
      ['p10', 'p90'],
      ['p25', 'p75'],
    ],
    title: 'Savings in today’s money',
  },
  compute: (i) => {
    names(
      i.income.map((x) => x.source),
      'income',
      'income source',
    );
    const total = i.delay + i.years;
    const income = new Array<number>(total).fill(0);
    for (const x of i.income) {
      check(
        x.until === null || x.until >= x.from,
        `"${x.source.trim()}" ends before it starts.`,
        'income',
      );
      for (let y = x.from; y <= Math.min(x.until ?? i.years, i.years); y++)
        income[i.delay + y - 1] += x.perYear;
    }
    const plan = {
      savings: i.savings,
      spend: i.spending,
      income,
      delay: i.delay,
      mean: i.meanReturn / 100,
      sd: i.volatility / 100,
      fee: i.fee / 100,
      timing: i.timing,
      trials: trialsFor(total),
      seed: i.seed,
    };
    const sim = simulate(plan);
    const steady = simulate({ ...plan, sd: 0, trials: 1 });
    const end = sim.rows[total].q;
    // Balance at the start of the first withdrawal year.
    const begin = sim.rows[i.delay].q[2];
    const fails: number[] = [];
    sim.failed.forEach((n, y) => {
      for (let k = 0; k < n; k++) fails.push(y - i.delay + 1);
    });
    const { mu } = lognormal(plan.mean, plan.sd);
    const pct = (v: number) => `${formatNumber(v, { decimals: 1 })}%`;
    return {
      success: (sim.alive / plan.trials) * 100,
      medianEnd: end[2],
      lowEnd: end[0],
      highEnd: end[4],
      sustainable: sim.most[plan.trials / 10],
      withdrawalRate: (Math.max(0, i.spending - income[i.delay]) / begin) * 100,
      runsOut: fails.length ? Math.round(quantile(fails, 0.5)) : null,
      steadyEnd: steady.rows[total].q[2],
      model: `Independent lognormal yearly real returns: mean ${pct(i.meanReturn)}, standard deviation ${pct(i.volatility)}, median ${pct(Math.expm1(mu) * 100)} before ${pct(i.fee)} fees.`,
      trials: plan.trials,
      path: sim.rows.map(({ q, alive }, year) => ({
        year,
        p10: q[0],
        p25: q[1],
        p50: q[2],
        p75: q[3],
        p90: q[4],
        lasting: alive * 100,
      })),
    };
  },
  checks: {
    'Percentiles are ordered': (o) =>
      o.path.every(
        (r) => 0 <= r.p10 && r.p10 <= r.p25 && r.p25 <= r.p50 && r.p50 <= r.p75 && r.p75 <= r.p90,
      ),
    'Survival never rises': (o) =>
      o.path.every((r, k) => !k || r.lasting <= o.path[k - 1].lasting) &&
      o.path[o.path.length - 1].lasting === o.success,
    'Sustainable spend agrees with success': (o, i) =>
      Math.abs(o.sustainable - i.spending) < 1e-6 * (1 + i.spending + i.savings) ||
      o.success >= 90 === o.sustainable >= i.spending,
    'Zero volatility is exact': (o, i) =>
      i.volatility > 0 || ((o.success === 0 || o.success === 100) && o.medianEnd === o.steadyEnd),
  },
  probes: [
    {
      years: 50,
      delay: 20,
      timing: 'monthly',
      spending: 1000,
      volatility: 40,
      meanReturn: 15,
      income: Array.from({ length: 6 }, (_, k) => ({ source: `S${k}`, perYear: 100, from: 1 })),
    },
  ],
  examples: [
    {
      title: 'Retiring at 62 with a pension at 67',
      inputs: {
        savings: 1000000,
        spending: 55000,
        years: 30,
        meanReturn: 5,
        volatility: 12,
        fee: 0.5,
        income: [{ source: 'State pension', perYear: 20000, from: 6 }],
      },
      outputs: { withdrawalRate: 5.5, steadyEnd: 1155823.78 },
      tolerance: 0.01,
    },
    {
      title: 'No volatility, withdrawals at year end',
      inputs: {
        savings: 500000,
        spending: 30000,
        years: 20,
        meanReturn: 4,
        volatility: 0,
        fee: 1,
        timing: 'end',
        income: [{ source: 'Part-time work', perYear: 10000, from: 5, until: 15 }],
      },
      outputs: { success: 100, medianEnd: 241113.0765, runsOut: null },
      tolerance: 0.01,
    },
    {
      title: 'Cash with no return runs out',
      inputs: { savings: 100000, spending: 20000, years: 10, meanReturn: 0, volatility: 0 },
      outputs: { success: 0, runsOut: 6, sustainable: 10000, medianEnd: 0 },
    },
    {
      title: 'Monthly withdrawals after a delay',
      inputs: {
        savings: 300000,
        spending: 25000,
        years: 22,
        delay: 3,
        meanReturn: 3,
        volatility: 0,
        timing: 'monthly',
        currency: 'GBP',
      },
      outputs: { success: 0, runsOut: 17 },
    },
    {
      title: 'One year, checked against the formula',
      inputs: {
        savings: 100000,
        spending: 100000,
        years: 1,
        meanReturn: 5,
        volatility: 20,
        timing: 'end',
      },
      // P(g ≥ 1) = 1 − Φ(−μ/σ) = 56.5%.
      outputs: { success: 56.5 },
      tolerance: 5,
    },
  ],
  refusals: [
    {
      inputs: {
        savings: 1000,
        spending: 100,
        income: [{ source: 'Rent', perYear: 10, from: 5, until: 2 }],
      },
      message: 'ends before it starts',
    },
  ],
});
