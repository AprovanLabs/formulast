import { type Change, check, defineFormula, type FollowRule, f, sum } from 'formulast';
import { waterfall } from 'formulast/lib/layout';
import { clean, currencyInput, inCurrency } from 'formulast/lib/money';
import { draw } from './draw';

const MOST = 40;
const MAX = 1e12;
const rules: FollowRule<number>[] = [
  ...Object.entries(inCurrency().currency as Record<string, Change<number>>).map(([c, ch]) => ({
    when: { currency: c },
    ...ch,
  })),
  { when: { kind: 'plain' }, format: 'plain' },
];
const money = (label: string, help?: string) => f.money({ label, help, follows: rules });
const amount = (label: string, help?: string) =>
  f.money({ label, help, min: -MAX, max: MAX, follows: rules });

const step = (label: string, change: number | null, subtotal = false) => ({
  label,
  change,
  subtotal,
});

export default defineFormula({
  title: 'Waterfall chart',
  summary:
    'Builds a bridge from a starting value to an ending one and reports the running total after each change.',
  about:
    'Use a waterfall, or bridge, chart to explain how one figure became another: last year’s revenue to this year’s, revenue to net profit, or opening cash to closing cash. Enter increases as positive amounts and decreases as negative ones, in the order they should appear. Tick Subtotal on a row to draw the running total at that point; any amount on that row is ignored. Give the actual ending value to add whatever the listed changes leave unexplained as a final bar. Percentages compare with the starting value and are left out when it is zero or negative. An unexplained difference counts toward the totals. When two changes tie, the earlier one is named.',
  tags: [
    'waterfall',
    'bridge chart',
    'variance bridge',
    'revenue bridge',
    'profit bridge',
    'running total',
    'walk from budget to actual',
    'what changed my profit',
  ],
  equation:
    'running total = previous total + change\nending value = start + Σ increases − Σ decreases\nchange % = (end − start) ÷ start',
  inputs: {
    start: amount('Starting value'),
    changes: f.table({
      label: 'Changes in order',
      min: 1,
      max: MOST,
      columns: {
        label: f.text({ label: 'Item', maxLength: 60 }),
        change: f.optional(amount('Change', 'Negative for a decrease.')),
        subtotal: f.boolean({
          label: 'Subtotal',
          default: false,
          help: 'Draws the running total here.',
        }),
      },
    }),
    actual: f.optional(
      amount('Actual ending value', 'Adds a bar for any difference the changes leave unexplained.'),
    ),
    startLabel: f.text({ label: 'Start label', default: 'Start', maxLength: 60, advanced: true }),
    endLabel: f.text({ label: 'End label', default: 'End', maxLength: 60, advanced: true }),
    kind: f.choice({
      label: 'Values are',
      options: { money: 'Money', plain: 'Plain numbers' },
      default: 'money',
      advanced: true,
    }),
    currency: { ...currencyInput(), spec: { ...currencyInput().spec, when: { kind: 'money' } } },
    title: f.optional(
      f.text({
        label: 'Chart title',
        maxLength: 80,
        help: 'Written at the top of the SVG.',
        advanced: true,
      }),
    ),
  },
  outputs: {
    end: money('Ending value'),
    net: money('Net change'),
    netShare: f.optional(f.percent({ label: 'Net change from start', decimals: 1 })),
    increases: money('Total increases'),
    decreases: money('Total decreases'),
    unexplained: f.optional(money('Unexplained difference')),
    biggestRise: f.optional(f.text({ label: 'Largest increase' })),
    biggestFall: f.optional(f.text({ label: 'Largest decrease' })),
    peak: money('Highest running total'),
    low: money('Lowest running total'),
    bridge: f.table({
      label: 'Bridge',
      columns: {
        item: f.text({ label: 'Item' }),
        delta: f.optional(money('Change')),
        running: money('Running total'),
        ofStart: f.optional(f.percent({ label: 'Of start', decimals: 1 })),
      },
    }),
    bars: f.hidden(
      f.table({
        label: 'Bars',
        columns: {
          item: f.text({ label: 'Item' }),
          value: money('Amount'),
          isTotal: f.boolean({ label: 'Total bar' }),
        },
      }),
    ),
    svg: f.code({ label: 'SVG export', syntax: 'svg', maxLength: 50000 }),
  },
  chart: {
    type: 'waterfall',
    table: 'bars',
    x: 'item',
    y: 'value',
    total: 'isTotal',
  },
  compute: (i) => {
    const { start, changes, actual } = i;
    const scale = Math.max(Math.abs(start), ...changes.map((c) => Math.abs(c.change ?? 0)));
    const tidy = (v: number) => clean(v, scale);
    const names = [i.startLabel.trim() || 'Start'];
    const vals: (number | null)[] = [start];
    const totals = [true];
    const add = (name: string, v: number | null, t: boolean) => {
      names.push(name);
      vals.push(v);
      totals.push(t);
    };
    const moves: { name: string; v: number }[] = [];
    changes.forEach((c, k) => {
      const name = c.label.trim() || `Item ${k + 1}`;
      if (c.subtotal) {
        add(name, null, true);
        return;
      }
      check(c.change !== null, `Row ${k + 1} needs a change, or tick Subtotal.`, 'changes');
      moves.push({ name, v: c.change });
      add(name, c.change, false);
    });
    check(moves.length, 'Add at least one change that is not a subtotal.', 'changes');
    const gap = actual === null ? null : tidy(actual - start - sum(moves.map((m) => m.v)));
    if (gap) {
      moves.push({ name: 'Unexplained', v: gap });
      add('Unexplained', gap, false);
    }
    add(i.endLabel.trim() || 'End', null, true);
    const bars = waterfall(vals, totals).map((b) => ({ ...b, from: tidy(b.from), to: tidy(b.to) }));
    const end = bars[bars.length - 1].to;
    const share = (v: number) => (tidy(start) > 0 ? (100 * v) / start : null);
    const rise = moves.reduce((a, b) => (b.v > a.v ? b : a));
    const fall = moves.reduce((a, b) => (b.v < a.v ? b : a));
    return {
      end,
      net: tidy(end - start),
      netShare: share(tidy(end - start)),
      increases: sum(moves.map((m) => Math.max(0, m.v))),
      decreases: sum(moves.map((m) => Math.max(0, -m.v))),
      unexplained: gap,
      biggestRise: rise.v > 0 ? rise.name : null,
      biggestFall: fall.v < 0 ? fall.name : null,
      peak: Math.max(...bars.map((b) => b.to)),
      low: Math.min(...bars.map((b) => b.to)),
      bridge: bars.map((b, k) => ({
        item: names[k],
        delta: b.total ? null : vals[k],
        running: b.to,
        ofStart: share(b.total ? b.to : vals[k]!),
      })),
      bars: bars.map((b, k) => ({
        item: names[k],
        value: b.total ? b.to : vals[k]!,
        isTotal: b.total,
      })),
      svg: draw(names, bars, i.kind === 'money' ? i.currency : null, i.title),
    };
  },
  checks: {
    'Increases less decreases equal the net change': (o, i) =>
      Math.abs(o.increases - o.decreases - o.net) <=
      1e-9 * Math.max(1, Math.abs(i.start), o.increases, o.decreases),
    'SVG fits': (o) => o.svg.length <= 50000 && !/<[^>]*="[^"]*(NaN|Infinity)/.test(o.svg),
  },
  probes: [
    {
      changes: Array.from({ length: MOST }, (_, k) =>
        step('"&"'.repeat(20), (k % 2 ? -1 : 1) * MAX, k % 10 === 9),
      ),
      start: MAX,
      actual: -MAX,
      title: '"'.repeat(80),
    },
  ],
  examples: [
    {
      title: 'Revenue bridge',
      inputs: {
        start: 1200000,
        startLabel: '2026',
        endLabel: '2027',
        changes: [
          step('New customers', 340000),
          step('Upsells', 150000),
          step('Price rise', 90000),
          step('Churn', -210000),
          step('Downgrades', -70000),
          step('Currency', -40000),
        ],
      },
      outputs: {
        end: 1460000,
        net: 260000,
        netShare: 21.666667,
        increases: 580000,
        decreases: 320000,
        biggestRise: 'New customers',
        biggestFall: 'Churn',
        peak: 1780000,
        low: 1200000,
        unexplained: null,
      },
    },
    {
      title: 'Profit and loss with subtotals',
      inputs: {
        start: 500000,
        startLabel: 'Revenue',
        endLabel: 'Net profit',
        currency: 'EUR',
        changes: [
          step('Cost of goods', -300000),
          step('Gross profit', null, true),
          step('Operating costs', -120000),
          step('Operating profit', null, true),
          step('Interest', -10000),
          step('Tax', -17500),
        ],
      },
      outputs: {
        end: 52500,
        netShare: -89.5,
        biggestRise: null,
        bridge: [
          { running: 500000 },
          { running: 200000, ofStart: -60 },
          { running: 200000, delta: null, ofStart: 40 },
          { running: 80000 },
          { running: 80000 },
          { running: 70000 },
          { running: 52500 },
          { running: 52500 },
        ],
      },
    },
    {
      title: 'Headcount with an unexplained gap',
      inputs: {
        kind: 'plain',
        start: 0,
        changes: [step('Hires', 40), step('Leavers', -12)],
        actual: 30,
      },
      outputs: { end: 30, unexplained: 2, netShare: null, increases: 42, decreases: 12 },
    },
  ],
  refusals: [
    { inputs: { start: 100, changes: [step('Missing', null)] }, message: 'needs a change' },
  ],
});
