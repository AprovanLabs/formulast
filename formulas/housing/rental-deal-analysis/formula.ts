import { check, compose, defineFormula, f, formatNumber, sum } from 'formulast';
import { clean, currencyInput, irrs, npv, remaining } from 'formulast/lib/money';
import { amount, money, near, pct, rate } from '../_shared/w3-money-fields';
import capRate from '../cap-rate/formula';
import cashOnCash from '../cash-on-cash-return/formula';
import coverage from '../debt-service-coverage/formula';
import cashFlow from '../rental-property-cash-flow/formula';

const whole = (label: string, help?: string) => money(label, { decimals: 0, help });
const financed = { downShare: { below: 100 } };
const SHIFTS = [-2, -1, 0, 1, 2];

/** IRR in points, taking the root nearest zero, and how many roots there are. */
function yieldOf(flows: number[]) {
  const scale = Math.max(...flows.map(Math.abs));
  const all = irrs(flows.map((v) => clean(v, scale)));
  if (!all.length) return { irr: null, roots: 0 };
  return {
    irr: all.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) * 100,
    roots: all.length,
  };
}

const label = (v: number) => `${formatNumber(v, { decimals: 2 }).replace(/\.?0+$/, '')}%`;

export default defineFormula({
  title: 'Rental deal analysis',
  summary:
    'Projects a rental property’s cash flow year by year through its sale, with IRR, cap rate, and sale proceeds.',
  about:
    'Use this to judge a buy-and-hold rental before making an offer. Rent and fixed costs step up once a year. Vacancy, management, and repair reserves stay fixed shares of rent, and reserves count as operating costs. The mortgage is fixed-rate and stops once repaid. You sell at the end of the holding period, at a price set by steady appreciation or by an exit cap rate applied to the following year’s net operating income. IRR treats each year’s cash flow as arriving at year end; when flows change sign more than once, the rate nearest zero is shown. The equity multiple divides all cash received by all cash paid in, including years of negative cash flow. Income tax and depreciation are left out.',
  tags: [
    'rental property',
    'rental analysis',
    'real estate investing',
    'investment property',
    'buy to let',
    'rental irr',
    'pro forma',
    'landlord',
    'is this rental a good deal',
    'cap rate',
  ],
  equation:
    'NOI in year t = rent × (1 − vacancy) × (1 − management − reserves) × (1 + g)^(t−1) − fixed costs × (1 + e)^(t−1)\ncash flow = NOI − mortgage payments\nsale price = price × (1 + a)^N, or NOI in year N+1 ÷ exit cap rate\nproceeds = sale price × (1 − selling costs) − loan balance\nIRR: Σ flowₜ ÷ (1 + IRR)^t = 0',
  sources: [
    {
      title:
        'Geltner, Miller, Clayton, and Eichholtz, Commercial Real Estate Analysis and Investments, chapters on pro forma and DCF',
    },
    {
      title: 'Aswath Damodaran, Investment Valuation (real estate valuation and terminal value)',
    },
  ],
  caution:
    'A pre-tax projection from your assumptions, not investment advice. Rents, prices, and repairs can turn out worse.',
  steps: [
    {
      title: 'Purchase',
      inputs: ['price', 'downShare', 'rate', 'years', 'closing', 'repairs', 'currency'],
      outputs: ['invested'],
    },
    {
      title: 'Income',
      help: 'Figures for the first year.',
      inputs: ['rent', 'vacancy', 'tax', 'insurance', 'other', 'management', 'reserves'],
      outputs: ['monthly', 'cap', 'coc'],
    },
    {
      title: 'Growth',
      inputs: ['hold', 'rentGrowth', 'costGrowth'],
      outputs: ['profit'],
    },
    {
      title: 'Sale',
      inputs: ['method', 'appreciation', 'exitCap', 'selling', 'hurdle'],
      outputs: ['proceeds', 'irr'],
    },
  ],
  inputs: {
    price: amount('Purchase price', { min: 1000, max: 5e8 }),
    downShare: rate('Down payment', { min: 1, default: 25, step: 1, help: '100% buys with cash.' }),
    rate: rate('Mortgage rate', { max: 30, step: 0.125, default: 7, when: financed }),
    years: f.integer({
      label: 'Loan term',
      unit: 'years',
      min: 1,
      max: 40,
      default: 30,
      when: financed,
    }),
    closing: amount('Closing costs', { max: 5e8, default: 0 }),
    repairs: amount('Upfront repairs', { max: 5e8, default: 0 }),
    currency: currencyInput(),
    rent: amount('Monthly rent', { min: 1, max: 5e6, help: 'All units together, fully let.' }),
    vacancy: rate('Vacancy', { max: 90, step: 1, default: 5 }),
    tax: amount('Property tax per year', { max: 5e7, default: 0 }),
    insurance: amount('Insurance per year', { max: 5e7, default: 0 }),
    other: amount('HOA, utilities, other per month', { max: 5e6, default: 0 }),
    management: rate('Property management', {
      max: 30,
      step: 1,
      default: 8,
      help: 'Share of collected rent.',
    }),
    reserves: rate('Repairs and replacements', {
      max: 50,
      step: 1,
      default: 10,
      help: 'Share of collected rent.',
    }),
    hold: f.integer({ label: 'Years held', unit: 'years', min: 1, max: 30, default: 10 }),
    rentGrowth: rate('Rent growth per year', { min: -10, max: 10, default: 3 }),
    costGrowth: rate('Fixed cost growth per year', { min: -10, max: 10, default: 3 }),
    method: f.choice({
      label: 'Sale price from',
      options: { growth: 'Steady appreciation', cap: 'Exit cap rate' },
      default: 'growth',
    }),
    appreciation: rate('Appreciation per year', {
      min: -10,
      max: 15,
      default: 3,
      when: { method: 'growth' },
    }),
    exitCap: rate('Exit cap rate', {
      min: 2,
      max: 20,
      default: 6.5,
      when: { method: 'cap' },
      help: 'Applied to net operating income in the year after the sale.',
    }),
    selling: rate('Selling costs', {
      max: 20,
      default: 6,
      help: 'Commission and fees, as a share of the sale price.',
    }),
    hurdle: rate('Required return', {
      max: 50,
      step: 0.5,
      default: 8,
      advanced: true,
      help: 'Discount rate for net present value.',
    }),
  },
  outputs: {
    irr: f.optional(pct('Annual return (IRR)', 2)),
    profit: whole('Total profit'),
    proceeds: whole('Net sale proceeds'),
    monthly: whole('Monthly cash flow, year 1'),
    cap: pct('Cap rate', 2),
    coc: pct('Cash-on-cash return, year 1', 2),
    dscr: f.optional(f.number({ label: 'Debt service coverage', unit: '×', decimals: 2 })),
    invested: whole('Cash invested'),
    multiple: f.number({ label: 'Equity multiple', unit: '×', decimals: 2 }),
    unlevered: f.optional(pct('IRR without a loan', 2)),
    value: whole('Net present value'),
    note: f.optional(f.text({ label: 'About this IRR' })),
    projection: f.table({
      label: 'Yearly projection',
      columns: {
        year: f.integer({ label: 'Year' }),
        income: whole('Rent collected'),
        expenses: whole('Expenses'),
        noi: whole('NOI'),
        debt: whole('Mortgage'),
        flow: whole('Cash flow'),
        coc: pct('Cash on cash'),
        worth: whole('Value'),
        balance: whole('Loan balance'),
        equity: whole('Equity'),
      },
    }),
    sale: f.table({
      label: 'Sale proceeds',
      columns: { item: f.text({ label: 'Item' }), amount: whole('Amount') },
    }),
    bridge: f.hidden(
      f.table({
        label: 'Sources of profit',
        columns: {
          item: f.text({ label: 'Source' }),
          change: whole('Profit'),
          total: f.boolean({ label: 'Total' }),
        },
      }),
    ),
    grid: f.hidden(
      f.table({
        label: 'IRR sensitivity',
        columns: {
          exit: f.text({ label: 'Sale assumption' }),
          growth: f.text({ label: 'Rent growth' }),
          irr: f.optional(pct('IRR', 1)),
        },
      }),
    ),
  },
  chart: [
    { type: 'bar', table: 'projection', title: 'Cash flow each year', x: 'year', y: ['flow'] },
    {
      type: 'waterfall',
      table: 'bridge',
      title: 'Where the profit comes from',
      x: 'item',
      y: 'change',
      total: 'total',
    },
    {
      type: 'area',
      table: 'projection',
      title: 'Loan balance and equity',
      x: 'year',
      y: ['balance', 'equity'],
      stacked: true,
      when: { hold: { above: 1 } },
    },
    {
      type: 'heatmap',
      table: 'grid',
      title: 'IRR by sale assumption (rows) and rent growth',
      x: 'growth',
      y: 'exit',
      value: 'irr',
      center: 0,
    },
  ],
  compute: (i) => {
    const down = (i.price * i.downShare) / 100;
    const loan = i.downShare < 100 ? i.price - down : 0;
    const buying = i.closing + i.repairs;
    const g = i.rentGrowth / 100;
    const e = i.costGrowth / 100;
    const keep = 1 - i.selling / 100;

    const year = (t: number) => {
      const up = (1 + g) ** (t - 1);
      const cost = (1 + e) ** (t - 1);
      const owing = loan > 0 && t <= i.years;
      const at = {
        price: i.price,
        rent: i.rent * up,
        downShare: owing ? i.downShare : 100,
        rate: i.rate,
        tax: i.tax * cost,
        insurance: i.insurance * cost,
        other: i.other * cost,
        vacancy: i.vacancy,
        management: i.management,
        reserves: i.reserves,
        years: i.years,
        closing: buying,
      };
      return { at, r: compose(cashFlow, at, 'rent') };
    };
    const valued = (y: ReturnType<typeof year>, target: number) =>
      compose(
        capRate,
        {
          price: i.price,
          income: y.at.rent * 12,
          expenses: y.r.expenses * 12,
          vacancy: i.vacancy,
          target,
        },
        'exitCap',
      );

    const years = Array.from({ length: i.hold }, (_, k) => year(k + 1));
    const first = years[0];
    const after = year(i.hold + 1);
    const debt = first.r.mortgage * 12;
    const entry = valued(first, 6);
    const back = compose(
      cashOnCash,
      { noi: first.r.noi, debtService: debt, down, closing: i.closing, repairs: i.repairs },
      'downShare',
    );
    const dscr =
      loan > 0
        ? compose(
            coverage,
            { noi: first.r.noi, loan, rate: i.rate, years: i.years, required: 1.25 },
            'rate',
          ).dscr
        : null;

    const byCap = i.method === 'cap';
    if (byCap)
      check(
        after.r.noi > 0,
        'An exit cap rate needs positive net operating income. Price the sale by appreciation.',
        'method',
      );
    const owed = (t: number) =>
      loan > 0 && t < i.years ? remaining(loan, i.rate / 1200, first.r.mortgage, t * 12) : 0;
    const worthAt = (t: number) =>
      byCap
        ? valued(t < i.hold ? years[t] : after, i.exitCap).targetPrice
        : i.price * (1 + i.appreciation / 100) ** t;

    const projection = years.map(({ r }, k) => {
      const t = k + 1;
      const worth = worthAt(t);
      const balance = owed(t);
      const expenses = r.expenses * 12;
      return {
        year: t,
        income: r.noi + expenses,
        expenses,
        noi: r.noi,
        debt: r.mortgage * 12,
        flow: r.annual,
        coc: (r.annual / back.invested) * 100,
        worth,
        balance,
        equity: worth - balance,
      };
    });
    const end = projection[i.hold - 1];
    const fees = end.worth * (i.selling / 100);
    const proceeds = end.worth - fees - end.balance;
    const flows = projection.map((p) => p.flow);
    const all = [-back.invested, ...flows];
    all[i.hold] += proceeds;
    const { irr, roots } = yieldOf(all);
    const profit = sum(all);
    const paid = -sum(all.filter((v) => v < 0));
    const got = sum(all.filter((v) => v > 0));

    const bare = [-(i.price + buying), ...projection.map((p) => p.noi)];
    bare[i.hold] += end.worth - fees;

    // NOI splits into a part that follows rent and a part that follows fixed costs.
    const fixed = i.tax + i.insurance + i.other * 12;
    const variable = first.r.noi + fixed;
    const noiAt = (t: number, grow: number) =>
      variable * (1 + grow) ** (t - 1) - fixed * (1 + e) ** (t - 1);
    const grid = [];
    for (const a of SHIFTS) {
      const exit = byCap ? i.exitCap - a / 2 : i.appreciation + a;
      for (const b of SHIFTS) {
        const grow = i.rentGrowth + b;
        const sale = byCap
          ? (Math.max(0, noiAt(i.hold + 1, grow / 100)) * 100) / exit
          : i.price * (1 + exit / 100) ** i.hold;
        const trial = [-back.invested];
        for (const p of projection) trial.push(noiAt(p.year, grow / 100) - p.debt);
        trial[i.hold] += sale * keep - end.balance;
        grid.push({
          exit: `${byCap ? 'Cap' : 'Growth'} ${label(exit)}`,
          growth: label(grow),
          irr: yieldOf(trial).irr,
        });
      }
    }

    const part = (item: string, change: number) => ({ item, change, total: false });
    const bridge = [
      ...[
        part('Cash flow', sum(flows)),
        part('Value gain', end.worth - i.price),
        part('Paydown', loan - end.balance),
        part('Buy costs', -buying),
        part('Sell costs', -fees),
      ].filter((p) => clean(p.change, i.price) !== 0),
      { item: 'Profit', change: profit, total: true },
    ];

    return {
      irr,
      profit,
      proceeds,
      monthly: back.monthly,
      cap: entry.capRate,
      coc: back.coc,
      dscr,
      invested: back.invested,
      multiple: got / paid,
      unlevered: loan > 0 ? yieldOf(bare).irr : null,
      value: npv(i.hurdle / 100, all),
      note:
        roots === 0
          ? 'No single annual rate between −99% and 10,000% fits these cash flows.'
          : roots > 1
            ? `These cash flows have ${roots} possible IRRs. Rely on net present value.`
            : null,
      projection,
      sale: [
        { item: 'Sale price', amount: end.worth },
        { item: 'Selling costs', amount: -fees },
        ...(loan > 0 ? [{ item: 'Loan payoff', amount: -end.balance }] : []),
        { item: 'Net proceeds', amount: proceeds },
      ],
      bridge,
      grid,
    };
  },
  checks: {
    'Sources of profit add up': (o, i) =>
      near(sum(o.bridge.filter((b) => !b.total).map((b) => b.change)), o.profit, i.price),
    'One row per year held': (o, i) => o.projection.length === i.hold,
    'The middle of the sensitivity grid matches': (o) => {
      const mid = o.grid[12].irr;
      return o.irr === null || mid === null ? o.irr === mid : Math.abs(o.irr - mid) < 1e-5;
    },
  },
  probes: [
    { hold: 30, years: 40, method: 'cap', rentGrowth: 10, costGrowth: 10 },
    { hold: 30, years: 15, rent: 1500 },
    {
      price: 5e8,
      rent: 5e6,
      tax: 5e7,
      insurance: 5e7,
      other: 5e6,
      hold: 30,
      rentGrowth: 10,
      costGrowth: 10,
      reserves: 50,
      management: 30,
    },
  ],
  examples: [
    {
      title: 'Single-family rental held ten years',
      inputs: {
        price: 300000,
        rent: 2700,
        closing: 9000,
        repairs: 6000,
        tax: 3300,
        insurance: 1600,
        other: 50,
        rate: 6.75,
      },
      outputs: {
        irr: 11.3753,
        profit: 148228.0771,
        proceeds: 187057.1712,
        monthly: 185.6209,
        cap: 6.5799,
        coc: 2.4749,
        dscr: 1.1272,
        invested: 90000,
        multiple: 2.647,
        unlevered: 8.4191,
        value: 28172.34,
      },
      tolerance: 0.01,
    },
    {
      title: 'Fourplex priced by exit cap rate',
      inputs: {
        price: 800000,
        rent: 7600,
        closing: 20000,
        tax: 9600,
        insurance: 4800,
        other: 400,
        hold: 7,
        method: 'cap',
        exitCap: 7,
      },
      outputs: {
        irr: 8.2927,
        profit: 151302.0302,
        proceeds: 309355.6685,
        cap: 6.4806,
        coc: 1.7923,
        value: 3910.7897,
      },
      tolerance: 0.01,
    },
    {
      title: 'Cash purchase, flat for two years',
      inputs: {
        price: 100000,
        rent: 1000,
        downShare: 100,
        vacancy: 0,
        management: 0,
        reserves: 0,
        hold: 2,
        rentGrowth: 0,
        costGrowth: 0,
        appreciation: 0,
        selling: 0,
      },
      outputs: {
        irr: 12,
        profit: 24000,
        proceeds: 100000,
        coc: 12,
        multiple: 1.24,
        value: 7133.059,
        dscr: null,
        unlevered: null,
      },
      tolerance: 0.01,
    },
    {
      title: 'Loan repaid before the sale',
      inputs: {
        price: 200000,
        rent: 2200,
        downShare: 50,
        rate: 6,
        years: 5,
        hold: 8,
        tax: 2400,
        currency: 'CAD',
      },
      outputs: {
        irr: 13.4049,
        profit: 183690.5858,
        proceeds: 238152.7753,
        monthly: -419.4802,
        multiple: 2.5365,
      },
      tolerance: 0.01,
    },
    {
      title: 'Falling prices and negative cash flow',
      inputs: {
        price: 400000,
        rent: 2500,
        rate: 8,
        hold: 5,
        appreciation: -2,
        tax: 5000,
        insurance: 2000,
      },
      outputs: {
        irr: -23.0937,
        profit: -90502.4206,
        proceeds: 54664.6494,
        coc: -10.0455,
        unlevered: 1.4198,
      },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: { price: 200000, rent: 1000, tax: 20000, method: 'cap' },
      message: 'positive net operating income',
    },
  ],
});
