import { check, defineFormula, f, round } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { annuity, currencyInput } from 'formulast/lib/money';
import {
  cheapestFirst,
  cost,
  distinct,
  legend,
  lineColumns,
  lineKeys,
  lineRow,
  money,
  winnerText,
} from '../_shared/w1-decide-compare';

const MAX = 1e10;
const YEARS = 50;

const opt = (option: string, upfront: number, yearly: number, escalation = 0, resale = 0) => ({
  option,
  upfront,
  yearly,
  escalation,
  resale,
});

const servers = [
  opt('Buy servers', 60000, 8000, 4, 10000),
  opt('Cloud', 5000, 20000, 6),
  opt('Colocation', 30000, 13000, 3, 5000),
];

export default defineFormula({
  title: 'Total cost of ownership',
  summary:
    'Compares the lifetime cost of several options and finds when one becomes cheaper than another.',
  about:
    'Use this to weigh buying against renting, or a pricier efficient option against a cheap one. Upfront cost is paid now. The yearly cost is for the first year, changes by the escalation rate each year after, and is paid at the end of each year. Resale value comes back at the end of the period; enter a negative amount for disposal costs. With a discount rate, every figure is in present value and the yearly equivalent is the level annual payment worth the same. A crossover is where two cumulative costs cross, estimated by straight-line interpolation within the year, before resale. A swap caused only by resale is listed at the end. Taxes, financing, and one-off midlife costs are not modeled. The chart shows the four cheapest options.',
  tags: [
    'tco',
    'total cost of ownership',
    'life cycle cost',
    'cost comparison',
    'crossover point',
    'build vs buy',
    'capital budgeting',
    'break even',
    'present value',
    'which option costs less',
  ],
  equation:
    'cost in year t = yearly cost × (1 + g)^(t − 1)\nTCO = upfront + Σ costₜ ÷ (1 + r)^t − resale ÷ (1 + r)^N\nyearly equivalent = TCO × r ÷ (1 − (1 + r)^−N)',
  sources: [
    {
      title:
        'NIST Handbook 135, Life Cycle Costing Manual for the Federal Energy Management Program',
      url: 'https://doi.org/10.6028/NIST.HB.135e2022',
    },
  ],
  inputs: {
    options: f.table({
      label: 'Options',
      help: 'Yearly cost is for the first year. Resale is what you get back at the end; use a negative number for disposal costs.',
      min: 2,
      max: 10,
      columns: {
        option: f.text({ label: 'Option', maxLength: 60 }),
        upfront: cost('Upfront', MAX),
        yearly: cost('Yearly cost', MAX),
        escalation: f.percent({
          label: 'Yearly increase',
          help: 'How fast the yearly cost grows. Negative if it falls.',
          min: -50,
          max: 50,
          default: 0,
        }),
        resale: cost('Resale value', MAX, { min: -MAX }),
      },
    }),
    years: f.integer({ label: 'Years of ownership', min: 1, max: YEARS }),
    discount: f.optional(
      f.percent({
        label: 'Discount rate',
        help: 'Optional yearly rate for valuing future costs in today’s money. Blank adds costs up as paid.',
        min: 0,
        max: 100,
      }),
    ),
    currency: currencyInput(),
  },
  outputs: {
    cheapest: f.text({ label: 'Lowest total cost' }),
    total: money('Total cost'),
    savings: money('Saved versus next best'),
    basis: f.text({ label: 'Basis' }),
    takeover: f.optional(
      f.number({
        label: 'Winner takes the lead after',
        unit: 'years',
        decimals: 1,
        help: 'When the cheapest option overtakes the last option that was cheaper than it.',
      }),
    ),
    comparison: f.table({
      label: 'Options compared',
      columns: {
        option: f.text({ label: 'Option' }),
        total: money('Total cost'),
        perYear: money('Yearly equivalent'),
        upfront: money('Upfront'),
        running: money('Running costs'),
        resale: money('Resale credit'),
      },
    }),
    crossovers: f.table({
      label: 'Crossover points',
      columns: {
        after: f.number({ label: 'After', unit: 'years', decimals: 1 }),
        cheaper: f.text({ label: 'Becomes cheaper' }),
        than: f.text({ label: 'Than' }),
        cause: f.choice({
          label: 'Because of',
          options: { running: 'Running costs', resale: 'Resale at the end' },
        }),
      },
    }),
    chartKey: f.text({ label: 'Chart lines' }),
    lines: f.hidden(
      f.table({
        label: 'Cumulative cost chart',
        columns: { year: f.integer({ label: 'Years' }), ...lineColumns },
      }),
    ),
    cumulative: f.grid({
      label: 'Cumulative cost by year',
      labels: true,
      of: money('Cost'),
    }),
    csv: f.code({ label: 'Cumulative cost as CSV', syntax: 'csv', maxLength: 30000 }),
  },
  chart: {
    type: 'line',
    table: 'lines',
    x: 'year',
    y: lineKeys,
    title: 'Cumulative cost',
    lines: [{ x: 'takeover', label: 'Winner takes lead' }],
  },
  compute: ({ options, years, discount }) => {
    const { names } = distinct(
      options.map((o) => o.option),
      'option',
      'options',
    );
    const r = (discount ?? 0) / 100;
    const factor = [1];
    for (let t = 1; t <= years; t++) factor.push(1 / (1 + r) ** t);

    const curves = options.map((o) => {
      const c = [o.upfront];
      let pay = o.yearly;
      for (let t = 1; t <= years; t++) {
        c.push(c[t - 1] + pay * factor[t]);
        pay *= 1 + o.escalation / 100;
      }
      return c;
    });
    const credit = options.map((o) => o.resale * factor[years]);
    const totals = curves.map((c, i) => c[years] - credit[i]);
    let size = 1;
    curves.forEach((c, i) => {
      size = Math.max(size, c[years], Math.abs(totals[i]));
    });
    check(
      size <= 1e15,
      'Costs grow beyond what this can show. Lower the yearly increase or shorten the period.',
      'options',
    );
    const eps = 1e-10 * size;
    const tidy = (x: number, i: number) =>
      Math.abs(x) <= 1e-12 * Math.max(1, curves[i][years], Math.abs(credit[i])) ? 0 : x;
    const sign = (d: number) => (d > eps ? 1 : d < -eps ? -1 : 0);

    const order = cheapestFirst(totals, eps);
    const perYear = annuity(r, years);
    const comparison = order.map(({ i }) => ({
      option: names[i],
      total: tidy(totals[i], i),
      perYear: tidy(totals[i] / perYear, i),
      upfront: options[i].upfront,
      running: tidy(curves[i][years] - options[i].upfront, i),
      resale: tidy(credit[i], i),
    }));

    type Cross = { after: number; w: number; l: number; cause: 'running' | 'resale' };
    const cross: Cross[] = [];
    for (let a = 0; a < options.length; a++)
      for (let b = a + 1; b < options.length; b++) {
        const A = curves[a];
        const B = curves[b];
        let last = sign(A[0] - B[0]);
        let at = 0;
        for (let t = 1; t <= years; t++) {
          const d = A[t] - B[t];
          const s = sign(d);
          if (!s) continue;
          if (last && s !== last) {
            const d0 = A[at] - B[at];
            const when = t === at + 1 ? at + d0 / (d0 - d) : at + 1;
            cross.push({ after: when, w: s < 0 ? a : b, l: s < 0 ? b : a, cause: 'running' });
          }
          last = s;
          at = t;
        }
        const s = sign(totals[a] - totals[b]);
        if (last && s && s !== last)
          cross.push({ after: years, w: s < 0 ? a : b, l: s < 0 ? b : a, cause: 'resale' });
      }
    cross.sort(
      (x, y) => x.after - y.after || (x.cause === y.cause ? 0 : x.cause === 'resale' ? 1 : -1),
    );

    const win = order[0].i;
    const tied = order.filter((o) => o.rank === 1);
    let takeover: number | null = null;
    if (tied.length === 1) for (const c of cross) if (c.w === win) takeover = c.after;

    const shown = order.slice(0, 4).map((o) => o.i);
    const lines = [];
    for (let t = 0; t <= years; t++)
      lines.push({ year: t, ...lineRow(shown.map((i) => curves[i][t])) });
    const resold = credit.some((c) => c !== 0);
    if (resold) lines.push({ year: years, ...lineRow(shown.map((i) => tidy(totals[i], i))) });

    const head = order.map((o) => names[o.i]);
    const rows: number[][] = [];
    const labels: string[] = [];
    for (let t = 0; t <= years; t++) {
      rows.push(order.map((o) => curves[o.i][t]));
      labels.push(t ? `Year ${t}` : 'Start');
    }
    if (resold) {
      rows.push(order.map((o) => tidy(totals[o.i], o.i)));
      labels.push('After resale');
    }

    return {
      cheapest: winnerText(
        tied.map((o) => names[o.i]),
        'options',
      ),
      total: comparison[0].total,
      savings: tied.length > 1 ? 0 : totals[order[1].i] - totals[win],
      basis: r > 0 ? `Present value at ${discount}% a year` : 'Undiscounted',
      takeover,
      comparison,
      crossovers: cross.map((c) => ({
        after: c.after,
        cheaper: names[c.w],
        than: names[c.l],
        cause: c.cause,
      })),
      chartKey: legend(order.map((o) => names[o.i])),
      lines,
      cumulative: { columns: head, labels, rows },
      csv: writeCsv([
        ['When', ...head],
        ...rows.map((row, k) => [labels[k], ...row.map((x) => round(x, 2))]),
      ]),
    };
  },
  checks: {
    'Parts add up to the total': (o) =>
      o.comparison.every(
        (c) =>
          Math.abs(c.upfront + c.running - c.resale - c.total) <=
          1e-8 * Math.max(1, c.upfront + c.running + Math.abs(c.resale)),
      ),
    'Crossovers fall inside the period': (o, i) =>
      o.crossovers.every((c) => c.after >= 0 && c.after <= i.years),
  },
  probes: [
    {
      years: YEARS,
      discount: 7,
      options: Array.from({ length: 10 }, (_, i) =>
        opt(`O${i}`, 100000 - i * 9000, 2000 + i * 1500, 20 - i * 4, i * 100),
      ),
    },
    { years: YEARS, options: [opt('A', MAX, MAX, 50, -MAX), opt('B', 0, 0, -50, MAX)] },
  ],
  examples: [
    {
      title: 'Servers, colocation, or cloud',
      inputs: { options: servers, years: 6 },
      outputs: {
        cheapest: 'Buy servers',
        total: 103063.8037,
        takeover: 5.807858,
        comparison: [
          { option: 'Buy servers', perYear: 17177.3006, running: 53063.8037 },
          { option: 'Colocation', total: 109089.3285 },
          { option: 'Cloud', total: 144506.3708 },
        ],
        crossovers: [
          { after: 3.157017, cheaper: 'Colocation', than: 'Cloud' },
          { after: 4.093098, cheaper: 'Buy servers', than: 'Cloud' },
          { after: 5.807858, cheaper: 'Buy servers', than: 'Colocation' },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Same servers discounted at 8%',
      inputs: { options: servers, years: 6, discount: 8 },
      outputs: {
        cheapest: 'Colocation',
        total: 91210.7244,
        comparison: [
          { perYear: 19730.2831, resale: 3150.8481 },
          { option: 'Buy servers', total: 94225.181 },
          { total: 111092.3403 },
        ],
        crossovers: [{ after: 3.69787 }, { after: 5.015573 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Heat pump or gas furnace',
      inputs: {
        options: [opt('Gas furnace', 4000, 1800, 5), opt('Heat pump', 12000, 900, 2)],
        years: 15,
        discount: 5,
        currency: 'EUR',
      },
      outputs: { cheapest: 'Heat pump', total: 22578.4295, takeover: 8.478429 },
      tolerance: 0.001,
    },
    {
      title: 'Resale decides between two cars',
      inputs: {
        options: [opt('New car', 40000, 2000, 0, 18000), opt('Used car', 22000, 4500, 10, 6000)],
        years: 5,
      },
      outputs: {
        cheapest: 'New car',
        total: 32000,
        savings: 11472.95,
        crossovers: [{ after: 5, cheaper: 'New car', than: 'Used car', cause: 'resale' }],
      },
    },
    {
      title: 'Simple payback in five years',
      inputs: { options: [opt('Buy', 10000, 1000), opt('Rent', 0, 3000)], years: 10 },
      outputs: { cheapest: 'Buy', total: 20000, savings: 10000, takeover: 5 },
    },
  ],
  refusals: [
    {
      inputs: { options: [opt('A', 100, 10), opt('a', 200, 5)], years: 5 },
      message: 'used twice',
    },
    {
      inputs: { options: [opt('A', 0, MAX, 50), opt('B', 0, 1)], years: 50 },
      message: 'grow beyond',
    },
  ],
});
