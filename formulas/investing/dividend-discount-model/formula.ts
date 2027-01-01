import { check, defineFormula, f, solve } from 'formulast';
import { dollars, ESTIMATE, need, percent } from '../_shared/valuation-risk';

const twoStage = { model: 'twoStage' };

export default defineFormula({
  title: 'Dividend discount model',
  summary: 'Estimates what a share is worth from its dividends, growing steadily or in two stages.',
  about:
    'The dividend discount model values a share as the present value of every dividend it is expected to pay. The steady version, the Gordon growth model, suits mature companies whose payouts grow at a pace the economy can sustain. The two-stage version lets dividends grow faster for a set number of years first. Enter the dividends paid over the past year; the next one is assumed a year away. Add the market price to see the return it implies. The model fits companies that pay out most of their spare cash and ignores buybacks. Results swing widely when growth is close to the required return.',
  tags: [
    'ddm',
    'gordon growth model',
    'two-stage ddm',
    'dividend growth',
    'intrinsic value',
    'fair value',
    'valuation',
    'dividends',
    'what is this stock worth',
  ],
  equation:
    'steady: P₀ = D₀ × (1 + g) ÷ (r − g)\ntwo-stage: Dₜ = D₀ × (1 + g₁)^t for t = 1 … n\nPₙ = Dₙ × (1 + g) ÷ (r − g)\nP₀ = Σ Dₜ ÷ (1 + r)^t + Pₙ ÷ (1 + r)^n\nimplied growth (steady) = (r × price − D₀) ÷ (price + D₀)',
  sources: [
    {
      title: 'OpenStax, Principles of Finance 11.2: Dividend Discount Models',
      url: 'https://openstax.org/books/principles-finance/pages/11-2-dividend-discount-models-ddms',
    },
    {
      title: 'Aswath Damodaran, Investment Valuation, ch. 13: Dividend Discount Models',
      url: 'https://pages.stern.nyu.edu/~adamodar/pdfiles/valn2ed/ch13.pdf',
    },
  ],
  caution: ESTIMATE,
  inputs: {
    model: f.choice({
      label: 'Growth pattern',
      default: 'steady',
      options: { steady: 'Steady growth', twoStage: 'Two stages' },
    }),
    dividend: f.money({
      label: 'Dividend per share, past year',
      min: 0.0001,
      max: 1e6,
      help: 'Total paid over the last twelve months.',
    }),
    required: f.percent({
      label: 'Required return',
      min: 0.5,
      max: 50,
      step: 0.25,
      help: 'The yearly return shareholders expect, also called the cost of equity.',
    }),
    early: f.optional(
      f.percent({
        label: 'Growth in the first stage',
        min: -50,
        max: 100,
        step: 0.5,
        when: twoStage,
      }),
    ),
    years: f.integer({
      label: 'Length of the first stage',
      unit: 'years',
      min: 1,
      max: 30,
      default: 5,
      when: twoStage,
    }),
    growth: f.percent({
      label: 'Long-run growth',
      min: -20,
      max: 20,
      step: 0.25,
      help: 'Yearly dividend growth forever after. Enter 0 for a flat dividend.',
    }),
    price: f.optional(
      f.money({
        label: 'Current share price',
        min: 0.01,
        max: 1e8,
        help: 'Optional, to compare with the estimate.',
      }),
    ),
  },
  outputs: {
    value: dollars('Value per share'),
    upside: f.optional(percent('Upside from current price', 1)),
    implied: f.optional(
      percent(
        'Return implied by the price',
        2,
        'The discount rate that makes value equal the price.',
      ),
    ),
    impliedGrowth: f.optional(
      percent(
        'Growth implied by the price',
        2,
        'The steady growth that justifies the price at your required return.',
      ),
    ),
    next: dollars('Next year’s dividend'),
    stageValue: f.optional(dollars('Present value of first-stage dividends')),
    terminal: f.optional(dollars('Value at the end of the first stage')),
    terminalValue: f.optional(dollars('Present value of that later value')),
    terminalShare: f.optional(percent('Share of value from the second stage', 1)),
    schedule: f.table({
      label: 'First-stage dividends',
      columns: {
        year: f.integer({ label: 'Year' }),
        paid: dollars('Dividend'),
        present: dollars('Present value'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['paid', 'present'],
    title: 'Projected dividends',
  },
  compute: (i) => {
    const two = i.model === 'twoStage';
    const r = i.required / 100;
    const g = i.growth / 100;
    const g1 = two ? need(i.early, 'early', 'the growth rate for the first stage') / 100 : g;
    const n = two ? i.years : 0;
    check(
      r - g >= 0.001 - 1e-12,
      'The required return must be at least 0.1 point above long-run growth.',
      'growth',
    );
    const flows: number[] = [];
    let d = i.dividend;
    for (let t = 1; t <= n; t++) {
      d *= 1 + g1;
      flows.push(d);
    }
    const valueAt = (rate: number) => {
      let pv = 0;
      for (let t = 1; t <= n; t++) pv += flows[t - 1] / (1 + rate) ** t;
      const tv = (d * (1 + g)) / (rate - g);
      const later = tv / (1 + rate) ** n;
      return { pv, tv, later, total: pv + later };
    };
    const v = valueAt(r);
    let implied: number | null = null;
    if (i.price !== null) {
      const price = i.price;
      implied = two
        ? solve((rate) => valueAt(rate).total - price, g + 1e-10, 100)
        : (i.dividend * (1 + g)) / price + g;
    }
    return {
      value: v.total,
      upside: i.price === null ? null : (v.total / i.price - 1) * 100,
      implied: implied === null ? null : implied * 100,
      impliedGrowth:
        i.price === null || two
          ? null
          : ((r * i.price - i.dividend) / (i.price + i.dividend)) * 100,
      next: i.dividend * (1 + g1),
      stageValue: two ? v.pv : null,
      terminal: two ? v.tv : null,
      terminalValue: two ? v.later : null,
      terminalShare: two ? (v.later / v.total) * 100 : null,
      schedule: flows.map((paid, k) => ({ year: k + 1, paid, present: paid / (1 + r) ** (k + 1) })),
    };
  },
  examples: [
    {
      title: 'Mature utility',
      inputs: { dividend: 2.4, required: 9, growth: 4, price: 45 },
      outputs: {
        value: 49.92,
        next: 2.496,
        upside: 10.93333333,
        implied: 9.546666667,
        impliedGrowth: 3.481012658,
        terminal: null,
      },
    },
    {
      title: 'OpenStax steady growth example',
      inputs: { dividend: 5, required: 8, growth: 4 },
      outputs: { value: 130, next: 5.2, upside: null },
    },
    {
      title: 'Growth priced into a share',
      inputs: { dividend: 10, required: 12, growth: 5, price: 250 },
      outputs: { value: 150, upside: -40, implied: 9.2, impliedGrowth: 7.692307692 },
    },
    {
      title: 'OpenStax two-stage example',
      inputs: { model: 'twoStage', dividend: 14, required: 12, early: 13, years: 5, growth: 5 },
      outputs: { value: 291.44, terminal: 386.91, terminalValue: 219.54 },
      tolerance: 0.01,
    },
    {
      title: 'Eight years of fast growth',
      inputs: {
        model: 'twoStage',
        dividend: 1.2,
        required: 10,
        early: 15,
        years: 8,
        growth: 3,
      },
      outputs: {
        value: 36.98451082,
        next: 1.38,
        stageValue: 11.78676607,
        terminal: 54.01360369,
        terminalValue: 25.19774475,
        terminalShare: 68.13053409,
      },
    },
    {
      title: 'Two stages against a market price',
      inputs: {
        model: 'twoStage',
        dividend: 14,
        required: 12,
        early: 13,
        years: 5,
        growth: 5,
        price: 260,
      },
      outputs: {
        stageValue: 71.89747144,
        terminalShare: 75.33038357,
        upside: 12.09283984,
        implied: 12.81477646,
        impliedGrowth: null,
      },
    },
  ],
  refusals: [
    { inputs: { dividend: 2, required: 6, growth: 6 }, message: 'above long-run growth' },
    {
      inputs: { model: 'twoStage', dividend: 2, required: 9, growth: 3 },
      message: 'first stage',
    },
  ],
});
