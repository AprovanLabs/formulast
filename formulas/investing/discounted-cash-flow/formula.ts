import { check, defineFormula, f } from 'formulast';
import { ADVICE, money, pct, positive, signed } from '../_shared/fields';

export default defineFormula({
  title: 'Discounted cash flow',
  summary:
    'Estimates what a company and each of its shares are worth from projected free cash flow.',
  about:
    'A two-stage discounted cash flow (DCF) model grows free cash flow for a few forecast years, then values everything after that as a perpetuity growing at a slower, steady rate. Discounting both parts gives enterprise value; subtracting net debt gives equity value. Shareholders cannot owe more than they invested, so equity stops at zero when net debt exceeds enterprise value. Use cash flow to the whole firm with the weighted average cost of capital. Cash arrives at each year end. Small changes in the discount rate or terminal growth move the result a lot, so check the sensitivity table, which leaves out combinations where the two are too close.',
  tags: [
    'dcf',
    'valuation',
    'intrinsic value',
    'fair value',
    'free cash flow',
    'terminal value',
    'gordon growth',
    'enterprise value',
    'what is a company worth',
  ],
  equation:
    'FCFₜ = FCFₜ₋₁ × (1 + g)\nterminal value = FCFₙ × (1 + g∞) ÷ (r − g∞)\nenterprise value = Σ FCFₜ ÷ (1 + r)^t + terminal value ÷ (1 + r)^n\nvalue per share = max(0, enterprise value − net debt) ÷ shares',
  sources: [
    { title: 'Aswath Damodaran, Investment Valuation (free cash flow to the firm models)' },
  ],
  caution: ADVICE,
  inputs: {
    cashFlow: positive(
      'Free cash flow, latest year',
      'Unlevered free cash flow over the last twelve months.',
    ),
    growth: f.percent({ label: 'Growth during forecast', min: -50, max: 100, step: 0.5 }),
    years: f.integer({ label: 'Forecast length', unit: 'years', min: 1, max: 30, default: 5 }),
    discount: f.percent({
      label: 'Discount rate',
      min: 1,
      max: 50,
      step: 0.25,
      help: 'Usually the weighted average cost of capital.',
    }),
    terminal: f.percent({ label: 'Terminal growth', min: -5, max: 20, step: 0.25, default: 2.5 }),
    netDebt: signed('Net debt', 'Debt minus cash. Enter a negative number when cash exceeds debt.'),
    shares: f.number({ label: 'Shares outstanding', unit: 'shares', min: 1, max: 1e13 }),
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
    perShare: money('Value per share'),
    upside: f.optional(pct('Upside from current price', 1)),
    note: f.optional(f.text({ label: 'Reading' })),
    enterprise: money('Enterprise value'),
    equity: money('Equity value'),
    forecastValue: money('Present value of forecast years'),
    terminalValue: money('Present value of terminal value'),
    terminalShare: pct('Share from terminal value', 1),
    forecast: f.table({
      label: 'Forecast',
      columns: {
        year: f.integer({ label: 'Year' }),
        flow: money('Free cash flow'),
        present: money('Present value'),
      },
    }),
    sensitivity: f.table({
      label: 'Value per share at other assumptions',
      columns: {
        rate: pct('Discount rate'),
        lower: money('Terminal −0.5 pt'),
        base: money('Terminal as given'),
        higher: money('Terminal +0.5 pt'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'forecast',
    x: 'year',
    y: ['flow', 'present'],
    title: 'Projected free cash flow',
  },
  compute: (i) => {
    const g = i.growth / 100;
    const r = i.discount / 100;
    const t = i.terminal / 100;
    check(
      r - t >= 0.005 - 1e-12,
      'The discount rate must be at least half a point above terminal growth.',
      'discount',
    );
    const value = (rate: number, term: number) => {
      let flow = i.cashFlow;
      let pv = 0;
      const rows = [];
      for (let y = 1; y <= i.years; y++) {
        flow *= 1 + g;
        const present = flow / (1 + rate) ** y;
        pv += present;
        rows.push({ year: y, flow, present });
      }
      const tv = (flow * (1 + term)) / (rate - term) / (1 + rate) ** i.years;
      return { pv, tv, rows, ev: pv + tv };
    };
    const v = value(r, t);
    const equityAt = (ev: number) => Math.max(0, ev - i.netDebt);
    const equity = equityAt(v.ev);
    const perShare = equity / i.shares;
    const cell = (rate: number, term: number) => equityAt(value(rate, term).ev) / i.shares;
    const sensitivity = [-0.02, -0.01, 0, 0.01, 0.02]
      .map((d) => r + d)
      .filter((rate) => rate - (t + 0.005) >= 0.005 - 1e-12)
      .map((rate) => ({
        rate: rate * 100,
        lower: cell(rate, t - 0.005),
        base: cell(rate, t),
        higher: cell(rate, t + 0.005),
      }));
    return {
      perShare,
      upside: i.price === null ? null : (perShare / i.price - 1) * 100,
      note:
        equity > 0
          ? null
          : 'Net debt is at least as large as enterprise value, so equity is worth nothing here.',
      enterprise: v.ev,
      equity,
      forecastValue: v.pv,
      terminalValue: v.tv,
      terminalShare: (v.tv / v.ev) * 100,
      forecast: v.rows,
      sensitivity,
    };
  },
  examples: [
    {
      title: 'Established business',
      inputs: {
        cashFlow: 500000,
        growth: 8,
        years: 5,
        discount: 9,
        terminal: 2.5,
        netDebt: 1000000,
        shares: 200000,
        price: 38,
      },
      outputs: {
        perShare: 44.80770034,
        note: null,
        upside: 17.9150009,
        enterprise: 9961540.068,
        equity: 8961540.068,
        forecastValue: 2432028.57,
        terminalValue: 7529511.498,
        terminalShare: 75.58581752,
      },
    },
    {
      title: 'Flat perpetuity',
      inputs: {
        cashFlow: 100,
        growth: 0,
        years: 3,
        discount: 10,
        terminal: 0,
        netDebt: 0,
        shares: 10,
        price: null,
      },
      outputs: { enterprise: 1000, perShare: 100 },
    },
    {
      title: 'Net cash, ten-year forecast',
      inputs: {
        cashFlow: 2000000,
        growth: 15,
        years: 10,
        discount: 12,
        terminal: 3,
        netDebt: -5000000,
        shares: 4000000,
        price: null,
      },
      outputs: {
        perShare: 14.50263725,
        upside: null,
        enterprise: 53010548.99,
        equity: 58010548.99,
        forecastValue: 23196367.71,
        terminalValue: 29814181.28,
        terminalShare: 56.24197796,
      },
    },
    {
      title: 'Debt exceeds enterprise value',
      inputs: {
        cashFlow: 500000,
        growth: 8,
        years: 5,
        discount: 9,
        terminal: 2.5,
        netDebt: 12000000,
        shares: 200000,
        price: 10,
      },
      outputs: {
        perShare: 0,
        upside: -100,
        enterprise: 9961540.068,
        equity: 0,
        note: 'Net debt is at least as large as enterprise value, so equity is worth nothing here.',
        sensitivity: [
          { lower: 6.283006415, base: 12.5104695, higher: 20.29479835 },
          { lower: 0, base: 0, higher: 4 },
          { lower: 0, base: 0, higher: 0 },
          { lower: 0, base: 0, higher: 0 },
          { lower: 0, base: 0, higher: 0 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { cashFlow: 100, growth: 5, discount: 5, terminal: 5, netDebt: 0, shares: 10 },
      message: 'above terminal growth',
    },
  ],
});
