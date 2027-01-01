import { check, defineFormula, f, formatNumber } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { currencyInput, inCurrency } from 'formulast/lib/money';
import {
  cheapestFirst,
  cost,
  distinct,
  keyOf,
  legend,
  lineColumns,
  lineKeys,
  lineRow,
  money,
  short,
  winnerText,
} from '../_shared/w1-decide-compare';
import { bill, breaks, envelope, makePlan, type Tier } from './pricing';

const MAXU = 1e9;
const MAXC = 1e9;
const MAXP = 1e6;
const MAXRUNS = 150;

const fine = (label: string) =>
  f.money({
    label,
    decimals: 4,
    follows: {
      currency: Object.fromEntries(
        Object.entries(inCurrency().currency).map(([k, v]) => [k, { ...v, decimals: 4 }]),
      ),
    },
  });

const models = { graduated: 'Graduated', volume: 'Volume' };
type Model = keyof typeof models;

const plan = (
  name: string,
  baseFee = 0,
  included = 0,
  unitPrice = 0,
  cap: number | null = null,
) => ({
  plan: name,
  baseFee,
  included,
  unitPrice,
  cap,
});
const tier = (
  name: string,
  upTo: number | null,
  unitPrice: number,
  model: Model = 'graduated',
) => ({
  plan: name,
  upTo,
  unitPrice,
  model,
});
const fonts = (name: string, model: Model) => [
  tier(name, 5, 7, model),
  tier(name, 10, 6.5, model),
  tier(name, null, 6, model),
];

export default defineFormula({
  title: 'Pricing plan comparison',
  summary:
    'Finds the cheapest of several usage-based or tiered pricing plans and the usage ranges where each one wins.',
  about:
    'Each plan costs its base fee plus a charge for units beyond those included, limited by an optional cap on the whole bill. For tiered plans, list tiers separately. Graduated tiers charge each unit at the rate of the tier it falls in. Volume tiers charge every billable unit at the rate of the tier reached. A tier includes its upper limit, and limits count billable units after the included ones. Usage is in whole units, so enter fractional amounts in a smaller unit. Ranges are exact for every whole usage level, found from where the cost lines cross. Plans that cost the same share a range. Flat fees per tier, package pricing, and plans with a hard usage limit are not supported. The chart shows the four cheapest plans at your usage.',
  tags: [
    'pricing',
    'pricing plans',
    'tiered pricing',
    'usage-based pricing',
    'graduated pricing',
    'volume pricing',
    'break even',
    'cost comparison',
    'saas pricing',
    'which plan is cheapest',
  ],
  equation:
    'billable = max(0, usage − included)\ngraduated: Σ units in tier k × price k\nvolume: billable × price of the tier reached\nbill = min(cap, base fee + usage charge)',
  sources: [
    {
      title: 'Stripe documentation, Set up tiered pricing',
      url: 'https://docs.stripe.com/subscriptions/pricing-models/tiered-pricing',
    },
  ],
  inputs: {
    usage: f.integer({ label: 'Your usage', unit: 'units', min: 0, max: MAXU }),
    plans: f.table({
      label: 'Plans',
      help: 'All amounts for one billing period. Leave the unit price at 0 for flat or tiered plans.',
      min: 2,
      max: 8,
      columns: {
        plan: f.text({ label: 'Plan', maxLength: 60 }),
        baseFee: cost('Base fee', MAXC),
        included: f.integer({ label: 'Included units', min: 0, max: MAXU, default: 0 }),
        unitPrice: cost('Price per unit', MAXP),
        cap: f.optional(
          f.money({
            label: 'Cap',
            help: 'The most the whole bill can be.',
            min: 0,
            max: MAXC,
            follows: inCurrency(),
          }),
        ),
      },
    }),
    tiers: f.table({
      label: 'Tiers (optional)',
      help: 'For tiered plans. "Up to" counts units after the included ones. Leave it blank on each plan’s last tier.',
      default: [],
      max: 40,
      columns: {
        plan: f.text({ label: 'Plan', maxLength: 60 }),
        upTo: f.optional(f.integer({ label: 'Up to', min: 1, max: MAXU })),
        unitPrice: f.money({
          label: 'Price per unit',
          min: 0,
          max: MAXP,
          follows: inCurrency(),
        }),
        model: f.choice({ label: 'Tier type', options: models, default: 'graduated' }),
      },
    }),
    rangeTo: f.optional(
      f.integer({
        label: 'Compare up to',
        unit: 'units',
        help: 'End of the usage range. Blank uses twice your usage, or 100 when usage is 0.',
        min: 1,
        max: 2 * MAXU,
      }),
    ),
    rangeFrom: f.integer({
      label: 'Compare from',
      unit: 'units',
      min: 0,
      max: MAXU,
      default: 0,
      advanced: true,
    }),
    currency: currencyInput(),
  },
  outputs: {
    cheapest: f.text({ label: 'Cheapest plan' }),
    lowest: money('Cost at your usage'),
    savings: money('Saved versus next best'),
    holds: f.optional(f.text({ label: 'Cheapest over this range' })),
    note: f.optional(f.text({ label: 'Note' })),
    comparison: f.table({
      label: 'Plans at your usage',
      columns: {
        plan: f.text({ label: 'Plan' }),
        cost: money('Cost'),
        extra: money('More than cheapest'),
        perUnit: f.optional(fine('Average per unit')),
        capped: f.boolean({ label: 'At cap' }),
      },
    }),
    ranges: f.table({
      label: 'Cheapest plan by usage',
      help: 'Both ends are included. Each boundary is a break-even point.',
      max: MAXRUNS,
      columns: {
        from: f.integer({ label: 'From' }),
        to: f.integer({ label: 'To' }),
        plan: f.text({ label: 'Cheapest' }),
        costFrom: money('Cost at start'),
        costTo: money('Cost at end'),
      },
    }),
    chartKey: f.text({ label: 'Chart lines' }),
    lines: f.hidden(
      f.table({
        label: 'Cost by usage chart',
        max: 400,
        columns: { usage: f.integer({ label: 'Usage' }), ...lineColumns },
      }),
    ),
    curve: f.hidden(
      f.grid({ label: 'Cost of every plan by usage', of: f.number({ label: 'Cost' }) }),
    ),
    csv: f.code({ label: 'Ranges as CSV', syntax: 'csv', maxLength: 50000 }),
  },
  chart: {
    type: 'line',
    table: 'lines',
    x: 'usage',
    y: lineKeys,
    title: 'Cost by usage',
    lines: [{ x: 'usage', label: 'Your usage' }],
  },
  compute: ({ usage, plans, tiers, rangeTo, rangeFrom }) => {
    const { names, index } = distinct(
      plans.map((p) => p.plan),
      'plan',
      'plans',
    );
    const end = rangeTo ?? (usage > 0 ? usage * 2 : 100);
    check(end > rangeFrom, 'The end of the range must be above its start.', 'rangeTo');

    const lists: Tier[][] = plans.map(() => []);
    const kinds: (Model | null)[] = plans.map(() => null);
    tiers.forEach((t, r) => {
      const i = index.get(keyOf(t.plan));
      check(
        i !== undefined,
        `Tier row ${r + 1} names "${t.plan.trim()}", which is not one of the plans.`,
        'tiers',
      );
      check(
        kinds[i] === null || kinds[i] === t.model,
        `Give every tier of "${names[i]}" the same tier type.`,
        'tiers',
      );
      kinds[i] = t.model;
      lists[i].push({ upTo: t.upTo ?? Infinity, price: t.unitPrice });
    });
    const built = plans.map((p, i) => {
      const list = lists[i].sort((a, b) => (a.upTo === b.upTo ? 0 : a.upTo < b.upTo ? -1 : 1));
      if (!list.length)
        return makePlan(p.baseFee, p.included, p.cap, false, [
          { upTo: Infinity, price: p.unitPrice },
        ]);
      check(
        p.unitPrice === 0,
        `"${names[i]}" has both a price per unit and tiers. Set its price per unit to 0.`,
        'plans',
      );
      for (let k = 1; k < list.length; k++)
        check(
          list[k].upTo !== list[k - 1].upTo,
          list[k].upTo === Infinity
            ? `Only the last tier of "${names[i]}" can have a blank upper limit.`
            : `"${names[i]}" has two tiers up to ${formatNumber(list[k].upTo)}.`,
          'tiers',
        );
      check(
        list[list.length - 1].upTo === Infinity,
        `Add a last tier for "${names[i]}" with a blank upper limit to cover higher usage.`,
        'tiers',
      );
      return makePlan(p.baseFee, p.included, p.cap, kinds[i] === 'volume', list);
    });

    const cuts = new Set<number>();
    for (const p of built) for (const b of breaks(p, rangeFrom, end)) cuts.add(b);
    let size = 1;
    const probe = [usage, rangeFrom, end];
    for (const c of cuts) probe.push(c - 1, c);
    for (const p of built) for (const x of probe) size = Math.max(size, bill(p, x));
    check(size <= 1e15, 'These prices give bills too large to compare.', 'plans');
    const eps = 1e-11 * size;

    const now = built.map((p) => bill(p, usage));
    const order = cheapestFirst(now, Math.min(eps, 1e-9 * Math.max(1, ...now)));
    const best = now[order[0].i];
    const tied = order.filter((o) => o.rank === 1);

    const runs = envelope(built, rangeFrom, end, eps);
    const label = (who: number[]) => {
      const all = who.map((i) => names[i]).join(' or ');
      return all.length <= 120 ? all : `${names[who[0]]} or ${who.length - 1} other plans`;
    };
    const ranges = runs.slice(0, MAXRUNS).map((r) => ({
      from: r.from,
      to: r.to,
      plan: label(r.who),
      costFrom: bill(built[r.who[0]], r.from),
      costTo: bill(built[r.who[0]], r.to),
    }));
    const here = runs.find((r) => r.from <= usage && usage <= r.to);

    // Chart points: an even spread plus both sides of every bend.
    const pts = new Set<number>([rangeFrom, end]);
    const span = end - rangeFrom;
    const count = Math.min(60, span);
    for (let k = 0; k <= count; k++) pts.add(rangeFrom + Math.round((span * k) / count));
    for (const c of cuts) {
      pts.add(c);
      pts.add(c - 1);
    }
    for (const r of runs.slice(0, 80)) pts.add(r.from);
    if (usage > rangeFrom && usage < end) pts.add(usage);
    const xs = [...pts].sort((a, b) => a - b);
    const shown = order.slice(0, 4).map((o) => o.i);

    return {
      cheapest: winnerText(
        tied.map((o) => names[o.i]),
        'plans',
      ),
      lowest: best,
      savings: tied.length > 1 ? 0 : now[order[1].i] - best,
      holds: here ? `${formatNumber(here.from)} to ${formatNumber(here.to)} units` : null,
      note:
        runs.length > MAXRUNS
          ? `Showing the first ${MAXRUNS} of ${runs.length} ranges. Narrow the usage range to see the rest.`
          : null,
      comparison: order.map(({ i, rank }) => ({
        plan: names[i],
        cost: now[i],
        extra: rank === 1 ? 0 : now[i] - best,
        perUnit: usage > 0 ? now[i] / usage : null,
        capped: now[i] >= built[i].cap,
      })),
      ranges,
      chartKey: legend(order.map((o) => names[o.i])),
      lines: xs.map((x) => ({ usage: x, ...lineRow(shown.map((i) => bill(built[i], x))) })),
      curve: {
        columns: ['Usage', ...names],
        rows: xs.map((x) => [x, ...built.map((p) => bill(p, x))]),
      },
      csv: writeCsv([
        ['From', 'To', 'Cheapest', 'Cost at start', 'Cost at end'],
        ...ranges.map((r) => [r.from, r.to, r.plan, short(r.costFrom), short(r.costTo)]),
      ]),
    };
  },
  checks: {
    'Ranges cover the usage range without gaps': (o, i) =>
      o.ranges[0].from === i.rangeFrom &&
      o.ranges.every((r, k) => r.to >= r.from && (k === 0 || r.from === o.ranges[k - 1].to + 1)),
    'Cheapest cost is the minimum': (o) =>
      o.comparison.every(
        (c) => c.cost >= o.lowest - 1e-8 * Math.max(1, ...o.comparison.map((d) => d.cost)),
      ),
  },
  probes: [
    {
      usage: 5000,
      rangeTo: 1e9,
      plans: Array.from({ length: 8 }, (_, i) =>
        plan(`P${i}`, i * 10, i * 100, 0, i % 3 ? null : 5e6),
      ),
      tiers: Array.from({ length: 40 }, (_, k) => {
        const i = Math.floor(k / 5);
        const j = k % 5;
        return tier(
          `P${i}`,
          j === 4 ? null : (j + 1) * (1000 + i * 377),
          2 - j * 0.3 + (i % 4) * 0.07 - (i > 3 ? 0.2 : 0),
          i % 2 ? 'volume' : 'graduated',
        );
      }),
    },
    {
      usage: 0,
      rangeTo: 2e9,
      plans: Array.from({ length: 8 }, (_, i) => plan(`P${i}`, i * 1000, 0, 1 - i * 0.1)),
    },
  ],
  examples: [
    {
      title: 'API plans with included calls',
      inputs: {
        usage: 12000,
        rangeTo: 30000,
        plans: [
          plan('Starter', 0, 1000, 0.02),
          plan('Growth', 99, 8000, 0.012),
          plan('Scale', 249, 25000, 0.008),
        ],
      },
      outputs: {
        cheapest: 'Growth',
        lowest: 147,
        savings: 73,
        ranges: [
          { from: 0, to: 5949, plan: 'Starter' },
          { from: 5950, to: 5950, plan: 'Starter or Growth', costFrom: 99 },
          { from: 5951, to: 20499, plan: 'Growth' },
          { from: 20500, to: 20500, plan: 'Growth or Scale', costFrom: 249 },
          { from: 20501, to: 30000, plan: 'Scale' },
        ],
      },
    },
    {
      title: 'Graduated versus volume tiers',
      inputs: {
        usage: 20,
        rangeTo: 30,
        plans: [plan('Graduated'), plan('Volume'), plan('Flat rate', 80)],
        tiers: [...fonts('Graduated', 'graduated'), ...fonts('Volume', 'volume')],
      },
      outputs: {
        cheapest: 'Flat rate',
        comparison: [
          { cost: 80 },
          { plan: 'Volume', cost: 120 },
          { plan: 'Graduated', cost: 127.5 },
        ],
        ranges: [
          { from: 0, to: 5, plan: 'Graduated or Volume', costTo: 35 },
          { from: 6, to: 13, plan: 'Volume', costFrom: 39, costTo: 78 },
          { from: 14, to: 30, plan: 'Flat rate' },
        ],
      },
    },
    {
      title: 'Capped fares versus a monthly pass',
      inputs: {
        usage: 40,
        rangeTo: 100,
        plans: [plan('Pay as you go', 0, 0, 3, 60), plan('Monthly pass', 50)],
        currency: 'GBP',
      },
      outputs: {
        cheapest: 'Monthly pass',
        comparison: [{ cost: 50 }, { cost: 60, capped: true }],
        ranges: [
          { from: 0, to: 16, plan: 'Pay as you go' },
          { from: 17, to: 100, plan: 'Monthly pass' },
        ],
      },
    },
    {
      title: 'Metered plan versus bulk discount',
      inputs: {
        usage: 150,
        plans: [plan('Metered', 10, 50, 0.5), plan('Bulk', 20)],
        tiers: [tier('Bulk', 100, 0.4, 'volume'), tier('Bulk', null, 0.25, 'volume')],
      },
      outputs: {
        cheapest: 'Bulk',
        lowest: 57.5,
        savings: 2.5,
        ranges: [
          { from: 0, to: 139 },
          { from: 140, to: 140, costFrom: 55 },
          { from: 141, to: 300, plan: 'Bulk' },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { usage: 10, plans: [plan('A'), plan('B', 5)], tiers: [tier('A', 100, 1)] },
      message: 'blank upper limit',
    },
    {
      inputs: { usage: 10, plans: [plan('A'), plan('B', 5)], tiers: [tier('C', null, 1)] },
      message: 'not one of the plans',
    },
  ],
});
