import { check, defineFormula, f, formatNumber, plural, round } from 'formulast';
import { advance, after, analyze, hitting, type Matrix, swings, times, walk } from './chain';

const MOST = 16;
const SHOWN = 100;

const grid = (columns: string[], rows: number[][]) => ({ columns, rows });
const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 2 });
const count = (label: string, help?: string) =>
  f.number({ label, help, unit: 'steps', decimals: 2 });
const share = (v: number) => Math.min(100, Math.max(0, v * 100));

function clip(t: string, most: number) {
  return t.length > most ? `${t.slice(0, most - 1)}…` : t;
}

function listOf(names: string[]) {
  return names.length > 4
    ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`
    : names.join(', ');
}

const CUSTOMERS = grid(
  ['Trial', 'Active', 'At risk', 'Churned'],
  [
    [50, 30, 10, 10],
    [0, 85, 10, 5],
    [0, 30, 40, 30],
    [0, 0, 0, 100],
  ],
);
const OZ = grid(
  ['Rain', 'Nice', 'Snow'],
  [
    [0.5, 0.25, 0.25],
    [0.5, 0, 0.5],
    [0.25, 0.25, 0.5],
  ],
);
const WALK = grid(
  ['$0', '$1', '$2', '$3', '$4'],
  [
    [1, 0, 0, 0, 0],
    [0.5, 0, 0.5, 0, 0],
    [0, 0.5, 0, 0.5, 0],
    [0, 0, 0.5, 0, 0.5],
    [0, 0, 0, 0, 1],
  ],
);

/** A dense chain of the largest size, for the worst-case probe. */
const DENSE = grid(
  Array.from({ length: MOST }, (_, i) => `S${i + 1}`),
  Array.from({ length: MOST }, (_, i) =>
    Array.from({ length: MOST }, (_, j) => 1 + ((i * 7 + j * 3) % 11)),
  ),
);
const LOOSE = grid(
  DENSE.columns,
  DENSE.rows.map((r, i) => r.map((v, j) => (i >= MOST - 3 ? (i === j ? 1 : 0) : v))),
);

export default defineFormula({
  title: 'Markov chain',
  summary:
    'Finds long-run shares, absorption chances, and expected steps between states from a transition table.',
  about:
    'Each row gives the chances of moving from one state to each state in one step. Name the states in the column headers; rows follow the same order. Long-run shares are the fraction of time spent in each state when starting from the chosen state, so they hold for periodic chains too, whose step-by-step chances keep cycling. A chain can end in several separate groups, and then the shares depend on the start. Hitting time is the expected number of steps to first reach a state. It is infinite, shown blank, unless that state is certain to be reached; the time given that it is reached is reported separately. On the diagonal of the hitting table is the mean time to return. Results come from direct elimination, so rare transitions stay accurate.',
  tags: [
    'markov chain',
    'transition matrix',
    'steady state',
    'stationary distribution',
    'absorbing chain',
    'mean first passage time',
    'hitting time',
    "gambler's ruin",
    'stochastic process',
    'how many steps to reach a state',
  ],
  equation:
    'x(k) = x(0)·Pᵏ\nπ·P = π, Σπ = 1\nlong run from i = Σ over closed groups c of P(i ends in c)·πᶜ\nhitting time t(i→j) = 1 + Σₖ P(i,k)·t(k→j), t(j→j) = 0\nmean return time = 1 ÷ π(i)\nperiod = gcd of cycle lengths',
  sources: [
    {
      title: 'Grinstead and Snell, Introduction to Probability, ch. 11: Markov Chains',
      url: 'https://math.dartmouth.edu/~prob/prob/prob.pdf',
    },
    {
      title:
        'Grassmann, Taksar, and Heyman (1985), Regenerative analysis and steady state distributions for Markov chains, Operations Research 33',
    },
  ],
  inputs: {
    units: f.choice({
      label: 'Cells hold',
      default: 'percent',
      options: {
        percent: 'Percentages',
        probability: 'Probabilities (0 to 1)',
        counts: 'Counts or weights',
      },
    }),
    transitions: f.grid({
      label: 'Transitions',
      help: 'Row 1 is the first state, row 2 the second, and so on. Blank cells count as 0.',
      of: f.optional(
        f.number({
          label: 'Chance',
          min: 0,
          max: 100,
          follows: {
            units: {
              percent: { format: 'percent' },
              probability: { max: 1, convert: 0.01 },
              counts: { label: 'Count', max: 1e9, convert: false },
            },
          },
        }),
      ),
      square: true,
      min: 2,
      max: MOST,
      minColumns: 2,
      maxColumns: MOST,
    }),
    start: f.optional(
      f.text({ label: 'Start state', maxLength: 80, help: 'The first state when blank.' }),
    ),
    target: f.optional(
      f.text({
        label: 'Target state',
        maxLength: 80,
        help: 'For hitting time. The last state when blank.',
      }),
    ),
    ahead: f.integer({ label: 'Steps ahead', min: 0, max: 100000, default: 10 }),
  },
  outputs: {
    hittingTime: f.optional(count('Expected steps to target')),
    hitChance: pct('Chance of ever reaching target'),
    givenHit: f.optional(
      count('Expected steps if target is reached', 'Averaged only over runs that reach it.'),
    ),
    structure: f.text({ label: 'Kind of chain' }),
    likeliest: f.text({ label: 'Most likely state in the long run' }),
    settleTime: f.optional(
      count(
        'Expected steps until absorbed',
        'Until the chain enters a state or group it never leaves.',
      ),
    ),
    period: f.integer({
      label: 'Period',
      help: 'Above 1, chances from step to step keep cycling and never settle.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
    states: f.table({
      label: 'States',
      columns: {
        state: f.text({ label: 'State' }),
        kind: f.text({ label: 'Kind' }),
        now: pct('After steps ahead'),
        longRun: pct('Long-run share'),
        returns: f.optional(f.number({ label: 'Mean return (steps)' })),
        chance: pct('Chance to reach target'),
        toTarget: f.optional(f.number({ label: 'Steps to target' })),
        settle: f.optional(f.number({ label: 'Steps to absorption' })),
      },
    }),
    path: f.grid({ label: 'Chance of each state by step', of: pct('Chance') }),
    links: f.hidden(
      f.table({
        label: 'Transitions drawn',
        max: 300,
        columns: {
          from: f.text({ label: 'From' }),
          to: f.text({ label: 'To' }),
          chance: f.percent({ label: 'Chance', decimals: 1 }),
        },
      }),
    ),
    hittingTimes: f.grid({
      label: 'Expected steps from row to column',
      labels: true,
      of: f.optional(f.number({ label: 'Steps', decimals: 2 })),
    }),
    absorption: f.grid({
      label: 'Where each transient state ends up',
      labels: true,
      of: pct('Chance'),
    }),
    matrix: f.hidden(
      f.grid({ label: 'Transition matrix', labels: true, of: f.percent({ label: 'Chance' }) }),
    ),
    connected: f.hidden(f.boolean({ label: 'Every state reaches every other' })),
  },
  chart: [
    {
      type: 'network',
      table: 'links',
      title: 'Transitions',
      from: 'from',
      to: 'to',
      value: 'chance',
    },
    { type: 'line', table: 'path', title: 'Chance of each state over time' },
    {
      type: 'heatmap',
      table: 'hittingTimes',
      title: 'Expected steps from row to column',
      when: { connected: true },
    },
    {
      type: 'heatmap',
      table: 'matrix',
      title: 'Chance of moving from row to column',
      when: { connected: false },
    },
  ],
  compute: ({ units, transitions, start, target, ahead }) => {
    const names = transitions.columns.map((c, i) => c.trim() || `State ${i + 1}`);
    const n = names.length;
    const index = new Map<string, number>();
    names.forEach((name, i) => {
      const key = name.toLowerCase();
      check(
        !index.has(key),
        `Two states are named "${name}". Give each its own name.`,
        'transitions',
      );
      index.set(key, i);
    });
    const find = (t: string | null, field: string, fallback: number) => {
      const key = (t ?? '').trim().toLowerCase();
      if (!key) return fallback;
      const i = index.get(key);
      check(
        i !== undefined,
        `No state is named "${t!.trim()}". Use one of the column names.`,
        field,
      );
      return i;
    };
    const from = find(start, 'start', 0);
    const to = find(target, 'target', from === n - 1 ? n - 2 : n - 1);

    let adjusted = false;
    const p: Matrix = transitions.rows.map((row, i) => {
      const r = row.map((v) => v ?? 0);
      const total = r.reduce((t, v) => t + v, 0);
      check(
        total > 0,
        `Row ${i + 1} (${names[i]}) is empty. For a state that is never left, put its whole weight on itself.`,
        'transitions',
      );
      if (units !== 'counts') {
        const full = units === 'percent' ? 100 : 1;
        const off = Math.abs(total - full) / full;
        check(
          off <= 0.01 + 1e-12,
          `Row ${i + 1} (${names[i]}) adds up to ${formatNumber(total)}${units === 'percent' ? '%' : ''} instead of ${full}${units === 'percent' ? '%' : ''}. Fix it, or switch to counts to scale rows automatically.`,
          'transitions',
        );
        if (off > 1e-9) adjusted = true;
      }
      return r.map((v) => {
        const w = v / total;
        check(
          v === 0 || w >= 1e-10,
          `Row ${i + 1} (${names[i]}) has a chance below one in ten billion. Raise it or set it to 0.`,
          'transitions',
        );
        return w;
      });
    });

    const c = analyze(p);
    const reach = c.closed.map((_, k) => k).filter((k) => c.absorb[from][k] > 0);
    const long = p.map((_, j) => (c.home[j] < 0 ? 0 : c.absorb[from][c.home[j]] * c.within[j]));
    const transient = c.home.some((h) => h < 0);
    const single = c.closed.filter((g) => g.length === 1);
    const per = Math.max(...reach.map((k) => c.periods[k]));
    const cyc = c.periods.some((d) => d > 1);

    let structure: string;
    if (c.closed.length === 1) {
      const d = c.periods[0];
      if (single.length) structure = `Absorbing: ends in ${names[single[0][0]]}`;
      else {
        structure = d > 1 ? `Periodic, repeating every ${d} steps` : 'Regular: one steady state';
        if (transient)
          structure += `, after ${plural(c.home.filter((h) => h < 0).length, 'transient state')}`;
      }
    } else if (single.length === c.closed.length)
      structure = `Absorbing: ends in ${listOf(single.map((g) => names[g[0]]))}`;
    else structure = `${c.closed.length} separate end groups${cyc ? ', some periodic' : ''}`;

    const x0 = p.map((_, i) => (i === from ? 1 : 0));
    const later = after(p, x0, ahead);

    // The path over time in at most SHOWN intervals. Skipping steps would hide swings, so
    // a swinging path shows each of its first SHOWN steps instead.
    const span = Math.max(ahead, 1);
    const stride = Math.ceil(span / SHOWN);
    const opening = stride > 1 ? walk(p, x0, SHOWN) : [];
    const cut = stride > 1 && (per > 1 || swings(opening));
    let path: number[][];
    if (cut) path = opening.map((x, k) => [k, ...x.map(share)]);
    else {
      const jump = stride === 1 ? p : power(p, stride);
      let x: number[] = x0;
      path = [[0, ...x.map(share)]];
      for (let k = stride; k <= span; k += stride) {
        x = advance(jump, x);
        path.push([k, ...x.map(share)]);
      }
      const end = Math.floor(span / stride) * stride;
      if (end < span) path.push([span, ...later.map(share)]);
    }

    const all = p.map((_, j) => hitting(p, j));
    const h = all[to];
    const back = (i: number) => (c.home[i] < 0 ? null : 1 / c.within[i]);
    const sure = (j: number, i: number) => (all[j].sure[i] ? all[j].steps[i] : null);

    let top = 0;
    for (let i = 1; i < n; i++) if (long[i] > long[top] + 1e-12) top = i;
    const tied = names.filter((_, i) => Math.abs(long[i] - long[top]) <= 1e-12);

    const notes: string[] = [];
    if (adjusted) notes.push('Rows slightly off a full total were scaled to fit.');
    if (per > 1)
      notes.push(
        'This chain cycles, so long-run shares are averages over time and the path keeps oscillating.',
      );
    if (cut)
      notes.push(
        `The path chart shows every step from 0 to ${SHOWN} of ${formatNumber(span)}, because skipping steps would distort the swings.`,
      );
    if (c.closed.length > 1) notes.push('Long-run shares depend on the start state.');
    if (!h.sure[from])
      notes.push(
        `${names[to]} is not certain to be reached from ${names[from]}, so the expected hitting time is infinite.`,
      );

    const links: { from: string; to: string; chance: number }[] = [];
    // States in their given order, so the drawing keeps it.
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (p[i][j] > 0) links.push({ from: names[i], to: names[j], chance: share(p[i][j]) });

    const groupName = (g: number[]) =>
      clip(g.length === 1 ? names[g[0]] : `{${g.map((i) => names[i]).join(', ')}}`, 80);
    // With one end group every transient state is sure to land there.
    const split = c.closed.length > 1 ? names.map((_, i) => i).filter((i) => c.home[i] < 0) : [];

    return {
      hittingTime: sure(to, from),
      hitChance: share(h.chance[from]),
      givenHit: h.sure[from] ? null : h.steps[from],
      structure,
      likeliest: `${listOf(tied)} (${formatNumber(round(share(long[top]), 2))}%${tied.length > 1 ? ' each' : ''})`,
      settleTime: c.home[from] < 0 ? c.settle[from] : null,
      period: per,
      note: notes.length ? notes.join(' ') : null,
      states: names.map((state, i) => ({
        state,
        kind:
          c.home[i] < 0
            ? 'Transient'
            : c.closed[c.home[i]].length === 1
              ? 'Absorbing'
              : c.periods[c.home[i]] > 1
                ? `Recurrent, period ${c.periods[c.home[i]]}`
                : 'Recurrent',
        now: share(later[i]),
        longRun: share(long[i]),
        returns: back(i),
        chance: share(h.chance[i]),
        toTarget: sure(to, i),
        settle: c.home[i] < 0 ? c.settle[i] : null,
      })),
      path: { columns: ['Step', ...names], rows: path },
      links,
      hittingTimes: {
        columns: names,
        labels: names,
        rows: names.map((_, i) => names.map((_, j) => (i === j ? back(i) : sure(j, i)))),
      },
      absorption: {
        columns: c.closed.map(groupName),
        labels: split.map((i) => names[i]),
        rows: split.map((i) => c.absorb[i].map(share)),
      },
      matrix: {
        columns: names,
        labels: names,
        rows: p.map((r) => r.map((v) => Number(share(v).toPrecision(4)))),
      },
      connected: !transient && c.closed.length === 1,
    };
  },
  checks: {
    'Shares add up to 100%': (o) =>
      ['now', 'longRun'].every(
        (k) => Math.abs(o.states.reduce((t, s) => t + (s as any)[k], 0) - 100) < 1e-6,
      ),
    'Absorption chances add up': (o) =>
      o.absorption.rows.every((r) => Math.abs(r.reduce((t, v) => t + v, 0) - 100) < 1e-6),
    'Hitting times are at least one step': (o) =>
      o.hittingTimes.rows.every((r) => r.every((v) => v === null || v >= 1 - 1e-9)),
    'A finite hitting time means certainty': (o) =>
      o.states.every((s) => s.toTarget === null || s.chance === 100),
  },
  probes: [
    { units: 'counts', transitions: DENSE, start: null, target: null, ahead: 99999 },
    { units: 'counts', transitions: LOOSE, start: null, target: null, ahead: 99999 },
  ],
  examples: [
    {
      title: 'Customer lifecycle by month',
      inputs: { transitions: CUSTOMERS, start: 'Trial', target: 'Churned', ahead: 6 },
      outputs: {
        hittingTime: 10.5,
        hitChance: 100,
        settleTime: 10.5,
        structure: 'Absorbing: ends in Churned',
        states: [
          { now: 1.5625, toTarget: 10.5 },
          { now: 42.93964688, toTarget: 11.6666667 },
          { now: 8.79991875, toTarget: 7.5 },
          { now: 46.69793438, longRun: 100 },
        ],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Weather in the Land of Oz',
      inputs: { units: 'probability', transitions: OZ, start: 'Rain', target: 'Nice', ahead: 3 },
      outputs: {
        hittingTime: 4,
        period: 1,
        states: [
          { longRun: 40, returns: 2.5, now: 40.625 },
          { longRun: 20, returns: 5, now: 20.3125 },
          { longRun: 40, returns: 2.5, now: 39.0625 },
        ],
        hittingTimes: {
          rows: [
            [2.5, 4, 3.3333333],
            [2.6666667, 5, 2.6666667],
            [3.3333333, 4, 2.5],
          ],
        },
      },
      tolerance: 1e-5,
    },
    {
      title: 'Gambler’s ruin',
      inputs: { units: 'probability', transitions: WALK, start: '$1', target: '$4', ahead: 10 },
      outputs: {
        hittingTime: null,
        hitChance: 25,
        settleTime: 3,
        absorption: {
          rows: [
            [75, 25],
            [50, 50],
            [25, 75],
          ],
        },
      },
    },
    {
      title: 'Biased walk from counts',
      inputs: {
        units: 'counts',
        transitions: grid(
          ['0', '1', '2', '3', '4'],
          [
            [1, 0, 0, 0, 0],
            [3, 0, 2, 0, 0],
            [0, 3, 0, 2, 0],
            [0, 0, 3, 0, 2],
            [0, 0, 0, 0, 1],
          ],
        ),
        start: '1',
        target: '4',
      },
      outputs: {
        hitChance: 12.3076923,
        givenHit: 4.84615385,
        settleTime: 2.53846154,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Three-phase cycle',
      inputs: {
        units: 'probability',
        transitions: grid(
          ['Start', 'Left', 'Right', 'Finish'],
          [
            [0, 0.6, 0.4, 0],
            [0, 0, 0, 1],
            [0, 0, 0, 1],
            [1, 0, 0, 0],
          ],
        ),
        start: 'Right',
        target: 'Left',
        ahead: 3,
      },
      outputs: {
        period: 3,
        hittingTime: 5,
        states: [
          { longRun: 33.333333, now: 0 },
          { longRun: 20, now: 60 },
          { longRun: 13.333333, now: 40 },
          { longRun: 33.333333, now: 0 },
        ],
      },
      tolerance: 1e-5,
    },
  ],
  refusals: [
    {
      inputs: {
        transitions: grid(
          ['A', 'B'],
          [
            [50, 20],
            [50, 50],
          ],
        ),
      },
      message: 'adds up to 70%',
    },
    { inputs: { transitions: CUSTOMERS, start: 'Lost' }, message: 'No state' },
  ],
});

function power(p: Matrix, k: number): Matrix {
  let r: Matrix | null = null;
  let m = p;
  while (k > 0) {
    if (k % 2) r = r ? times(r, m) : m;
    k = Math.floor(k / 2);
    if (k) m = times(m, m);
  }
  return r!;
}
