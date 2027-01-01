import { defineFormula, type FollowRule, f, formatNumber, quantile } from 'formulast';
import { currencyInput, inCurrency } from 'formulast/lib/money';
import { type Branch, kindOf, rollBack, tipping } from './tree';

const MOST = 100;
const CURRENCIES = Object.keys(inCurrency().currency);
const look: FollowRule<number>[] = [
  ...CURRENCIES.map((c) => ({ when: { currency: c }, currency: c })),
  { when: { measure: 'points' }, format: 'plain', decimals: 2 },
];
const amount = (label: string, help?: string) => f.money({ label, help, follows: look });
const maybe = (label: string, help?: string) => f.optional(amount(label, help));
const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 1 });

const b = (name: string, parent: string | null, chance: number | null, value = 0): Branch => ({
  name,
  parent,
  chance,
  value,
});
const pctText = (p: number) => `${formatNumber(Math.round(p * 1000) / 10)}%`;

const LAUNCH = [
  b('Big launch', null, null, -50000),
  b('Strong demand', 'Big launch', 40, 150000),
  b('Weak demand', 'Big launch', 60, -20000),
  b('Pilot launch', null, null, -20000),
  b('Pilot succeeds', 'Pilot launch', 40),
  b('Expand', 'Pilot succeeds', null),
  b('Takes off', 'Expand', 70, 90000),
  b('Stalls', 'Expand', 30, 10000),
  b('License it', 'Pilot succeeds', null, 40000),
  b('Pilot struggles', 'Pilot launch', 60),
  b('Rework', 'Pilot struggles', null),
  b('Recovers', 'Rework', 50, 20000),
  b('Flops', 'Rework', 50, -5000),
  b('Sell assets', 'Pilot struggles', null, 5000),
  b('Wait a year', null, null, 0),
];

const KIND = { choice: 'Choice', chance: 'Chance', end: 'Outcome' } as const;

/** A full-size tree for the worst-case probe. */
const WIDE: Branch[] = Array.from({ length: MOST }, (_, i) => {
  const up = Math.floor((i - 2) / 2);
  const level = Math.floor(Math.log2(i + 2));
  return b(
    `N${i}`,
    i < 2 ? null : `N${up}`,
    level % 2 === 0 ? (i === MOST - 1 && i % 2 === 0 ? 100 : 50) : null,
    ((i * 37) % 101) - 50,
  );
});

export default defineFormula({
  title: 'Decision tree',
  summary:
    'Rolls back a tree of choices and chances to find the best decision and its expected value.',
  about:
    'List each branch with the branch it follows. Leave "Follows" blank for the first branches. Give chances to outcomes you don’t control; branches without chances are choices you make. Each value is gained, or paid when negative, on that branch, and values add up along a path. Rolling back from the ends, chance nodes take the probability-weighted average and choices take the best branch. The marked path covers every outcome reachable when you follow the best choices. Ties go to the branch listed first. Chances within half a point of 100% are scaled to fit. Quartiles in the range chart use the smallest outcome whose cumulative chance reaches them. Expected value ignores risk aversion and the timing of payments.',
  tags: [
    'decision tree',
    'expected monetary value',
    'emv',
    'decision analysis',
    'rollback',
    'expected value',
    'risk analysis',
    'which option should i choose',
    'is it worth the risk',
  ],
  equation:
    'chance node: EV = Σ pᵢ·Vᵢ\nchoice node: V = max Vᵢ (or min for costs)\nbranch value = own value + value of what follows\nlead = best V − second-best V',
  sources: [
    {
      title: 'Raiffa, Decision Analysis: Introductory Lectures on Choices under Uncertainty (1968)',
    },
    {
      title: 'Magee (1964), Decision Trees for Decision Making, Harvard Business Review',
      url: 'https://hbr.org/1964/07/decision-trees-for-decision-making',
    },
  ],
  inputs: {
    branches: f.table({
      label: 'Branches',
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Branch', maxLength: 40 }),
        parent: f.optional(
          f.text({ label: 'Follows', maxLength: 40, help: 'Blank for the first branches.' }),
        ),
        chance: f.optional(
          f.percent({
            label: 'Chance',
            min: 0,
            max: 100,
            help: 'Blank for a choice you make.',
          }),
        ),
        value: f.money({
          label: 'Value',
          min: -1e12,
          max: 1e12,
          default: 0,
          help: 'Gained on this branch; negative for a cost.',
          follows: look,
        }),
      },
    }),
    goal: f.choice({
      label: 'Goal',
      default: 'max',
      options: { max: 'Highest value', min: 'Lowest value' },
      help: 'Choose lowest when values are costs or times entered as positive numbers.',
    }),
    measure: f.choice({
      label: 'Values are',
      default: 'money',
      options: { money: 'Money', points: 'Plain numbers' },
      advanced: true,
    }),
    currency: { spec: { ...currencyInput().spec, when: { measure: 'money' } } },
  },
  outputs: {
    best: f.optional(f.text({ label: 'Best choice' })),
    expected: amount('Expected value'),
    lead: maybe('Lead over the next best'),
    worst: amount('Worst outcome on this path'),
    finest: amount('Best outcome on this path'),
    lossChance: f.optional(pct('Chance of a loss')),
    tippingPoint: f.optional(
      f.text({ label: 'Tipping point', help: 'The chance at which the top two choices tie.' }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
    tree: f.table({
      label: 'Rolled-back tree',
      columns: {
        node: f.text({ label: 'Branch' }),
        follows: f.optional(f.text({ label: 'Follows' })),
        kind: f.text({ label: 'Kind' }),
        edge: f.optional(f.text({ label: 'Edge' })),
        chance: f.optional(pct('Chance')),
        value: amount('Value'),
        total: amount('Total to here'),
        chosen: f.boolean({ label: 'On chosen path' }),
        reach: pct('Chance reached'),
      },
    }),
    decisions: f.table({
      label: 'Every choice',
      columns: {
        at: f.text({ label: 'At' }),
        choose: f.text({ label: 'Choose' }),
        value: amount('Expected value'),
        lead: maybe('Lead'),
        reached: f.boolean({ label: 'On chosen path' }),
      },
    }),
    options: f.table({
      label: 'First options compared',
      columns: {
        option: f.text({ label: 'Option' }),
        value: amount('Expected value'),
        worst: amount('Worst'),
        finest: amount('Best'),
      },
    }),
    outcomes: f.table({
      label: 'Outcomes on the chosen path',
      columns: {
        path: f.text({ label: 'Path' }),
        chance: pct('Chance'),
        value: amount('Total'),
      },
    }),
    spread: f.hidden(
      f.table({
        label: 'Spread of outcomes',
        columns: {
          option: f.text({ label: 'Option' }),
          low: amount('Lowest'),
          q1: amount('25th percentile'),
          median: amount('Median'),
          q3: amount('75th percentile'),
          high: amount('Highest'),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'tree',
      table: 'tree',
      title: 'Decision tree, chosen path marked',
      label: 'node',
      parent: 'follows',
      value: 'total',
      edge: 'edge',
      group: 'kind',
      chosen: 'chosen',
    },
    {
      type: 'box',
      table: 'spread',
      title: 'Range of outcomes for each option',
      x: 'option',
      low: 'low',
      q1: 'q1',
      median: 'median',
      q3: 'q3',
      high: 'high',
    },
  ],
  compute: ({ branches, goal }) => {
    const sign = goal === 'max' ? 1 : -1;
    const { nodes, scaled, eps } = rollBack(branches, sign, 'Start');
    const root = nodes[0];
    const choice = kindOf(nodes, 0) === 'choice';

    // Outcomes below each node when later choices follow the policy.
    type End = { p: number; v: number; at: number };
    const ends: End[][] = new Array(nodes.length);
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (!n.kids.length) ends[i] = [{ p: 1, v: n.before + n.own, at: i }];
      else if (n.pick >= 0) ends[i] = ends[n.pick];
      else
        ends[i] = n.kids.flatMap((k) =>
          nodes[k].p! > 0 ? ends[k].map((e) => ({ ...e, p: e.p * nodes[k].p! })) : [],
        );
    }
    const range = (list: End[]) => {
      const vs = list.map((e) => e.v * sign);
      return { worst: sign * Math.min(...vs) + 0, finest: sign * Math.max(...vs) + 0 };
    };
    const leadAt = (i: number) => {
      const n = nodes[i];
      if (n.pick < 0 || n.kids.length < 2) return null;
      const rest = n.kids.filter((k) => k !== n.pick).map((k) => sign * nodes[k].worth);
      const gap = sign * nodes[n.pick].worth - Math.max(...rest);
      return gap <= eps ? 0 : gap;
    };
    const pathTo = (i: number) => {
      const parts: string[] = [];
      for (let k = i; k > 0; k = nodes[k].parent) parts.push(nodes[k].name);
      const t = parts.reverse().join(' → ') || root.name;
      return t.length > 300 ? `…${t.slice(-299)}` : t;
    };
    const weighted = (list: End[], q: number) => {
      const s = list.slice().sort((x, y) => x.v - y.v);
      let acc = 0;
      for (const e of s) {
        acc += e.p;
        if (acc >= q - 1e-12) return e.v;
      }
      return s[s.length - 1].v;
    };

    const all = ends[0];
    const tip = choice ? tipping(nodes, 0, sign) : null;
    const decisions = nodes
      .map((n, i) => ({ n, i }))
      .filter(({ n }) => n.pick >= 0)
      .map(({ n, i }) => ({
        at: n.label,
        choose: nodes[n.pick].name,
        value: n.before + n.worth,
        lead: leadAt(i),
        reached: n.on,
      }));
    const notes: string[] = [];
    if (nodes.some((n) => n.tied && n.on))
      notes.push('Some choices tie; the one listed first is marked.');
    if (scaled) notes.push('Chances slightly off 100% were scaled to fit.');
    const opts = choice ? root.kids : [];

    return {
      best: choice ? nodes[root.pick].name : null,
      expected: root.worth,
      lead: leadAt(0),
      ...range(all),
      lossChance:
        sign > 0 ? Math.min(100, 100 * all.reduce((t, e) => t + (e.v < -eps ? e.p : 0), 0)) : null,
      tippingPoint: tip ? `${tip.outcome} at ${pctText(tip.chance)}` : null,
      note: notes.length ? notes.join(' ') : null,
      tree: nodes.map((n, i) => ({
        node: n.label,
        follows: n.parent < 0 ? null : nodes[n.parent].label,
        kind: KIND[kindOf(nodes, i)],
        edge:
          n.parent < 0
            ? null
            : n.p !== null
              ? pctText(n.p)
              : nodes[n.parent].pick === i
                ? 'Choose'
                : null,
        chance: n.p === null ? null : Math.min(100, n.p * 100),
        value: n.worth,
        total: n.before + n.worth,
        chosen: n.on,
        reach: Math.min(100, n.reach * 100),
      })),
      decisions: decisions.length > 1 || (!choice && decisions.length) ? decisions : [],
      options: opts.map((k) => ({
        option: nodes[k].label,
        value: root.own + nodes[k].worth,
        ...range(ends[k]),
      })),
      outcomes: all
        .map((e) => ({ path: pathTo(e.at), chance: Math.min(100, e.p * 100), value: e.v }))
        .sort((x, y) => y.chance - x.chance),
      spread:
        opts.length > 1 && opts.some((k) => ends[k].length > 1)
          ? opts.slice(0, 40).map((k) => {
              const vs = ends[k].map((e) => e.v);
              return {
                option: nodes[k].label,
                low: quantile(vs, 0),
                q1: weighted(ends[k], 0.25),
                median: weighted(ends[k], 0.5),
                q3: weighted(ends[k], 0.75),
                high: quantile(vs, 1),
              };
            })
          : [],
    };
  },
  checks: {
    'Outcome chances total 100%': (o) =>
      Math.abs(o.outcomes.reduce((t, e) => t + e.chance, 0) - 100) < 1e-6,
    'Outcomes average to the expected value': (o, i) => {
      const m = o.outcomes.reduce((t, e) => t + (e.chance / 100) * e.value, 0);
      const scale = i.branches.reduce((t, r) => t + Math.abs(r.value), 0);
      return Math.abs(m - o.expected) <= 1e-9 * scale + 1e-300 || `mean ${m} ≠ ${o.expected}`;
    },
    'Node labels are unique': (o) => new Set(o.tree.map((t) => t.node)).size === o.tree.length,
  },
  probes: [{ branches: WIDE }],
  examples: [
    {
      title: 'Product launch with a pilot',
      inputs: { branches: LAUNCH },
      outputs: {
        best: 'Pilot launch',
        expected: 10900,
        lead: 10900,
        worst: -25000,
        finest: 70000,
        lossChance: 42,
      },
    },
    {
      title: 'Is a seismic test worth it?',
      inputs: {
        branches: [
          b('Drill now', null, null, -200000),
          b('Oil', 'Drill now', 40, 600000),
          b('Dry', 'Drill now', 60),
          b('Run test', null, null, -30000),
          b('Positive', 'Run test', 50),
          b('Drill', 'Positive', null, -200000),
          b('Oil', 'Drill', 70, 600000),
          b('Dry', 'Drill', 30),
          b('Walk away', 'Positive', null),
          b('Negative', 'Run test', 50),
          b('Drill anyway', 'Negative', null, -200000),
          b('Oil', 'Drill anyway', 10, 600000),
          b('Dry', 'Drill anyway', 90),
          b('Walk away', 'Negative', null),
          b('Pass', null, null),
        ],
      },
      outputs: { best: 'Run test', expected: 80000, lead: 40000, lossChance: 65 },
    },
    {
      title: 'Settle or go to trial',
      inputs: {
        goal: 'min',
        currency: 'GBP',
        branches: [
          b('Settle', null, null, 40000),
          b('Go to trial', null, null, 15000),
          b('Win', 'Go to trial', 60, 0),
          b('Lose', 'Go to trial', 40, 80000),
        ],
      },
      outputs: {
        best: 'Settle',
        expected: 40000,
        lead: 7000,
        tippingPoint: 'Win at 68.8%',
        lossChance: null,
      },
    },
    {
      title: 'Commute in minutes',
      inputs: {
        goal: 'min',
        measure: 'points',
        branches: [
          b('Commute', null, null),
          b('Train', 'Commute', null, 35),
          b('Drive', 'Commute', null),
          b('Clear roads', 'Drive', 75, 25),
          b('Jam', 'Drive', 25, 55),
        ],
      },
      outputs: { best: 'Drive', expected: 32.5, lead: 2.5, tippingPoint: 'Clear roads at 66.7%' },
    },
    {
      title: 'Uncertain start',
      inputs: {
        branches: [
          b('Grant approved', null, 30),
          b('Hire', 'Grant approved', null, 12000),
          b('Outsource', 'Grant approved', null, 9000),
          b('Grant denied', null, 70, -1000),
        ],
      },
      outputs: {
        best: null,
        expected: 2900,
        decisions: [{ at: 'Grant approved', choose: 'Hire', value: 12000, lead: 3000 }],
      },
    },
  ],
  refusals: [
    {
      inputs: { branches: [b('Go', null, null), b('Win', 'Go', 60, 5), b('Lose', 'Go', 30, -5)] },
      message: 'add up to 90%',
    },
    { inputs: { branches: [b('Go', 'Nowhere', null)] }, message: 'no branch has that name' },
  ],
});
