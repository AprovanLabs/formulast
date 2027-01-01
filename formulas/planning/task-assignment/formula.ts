import { check, defineFormula, f, type Grid, seeded } from 'formulast';
import { fixed, uniqueNames } from '../_shared/w2-solvers-common';
import { hungarian } from './hungarian';

const MOST = 40;
const BIG = 1e9;

const grid = (labels: string[], columns: string[], rows: (number | null)[][]) => ({
  columns,
  labels,
  rows,
});

function big(kind: number): Grid<number | null> {
  const r = seeded(kind + 3);
  const names = Array.from({ length: MOST }, (_, i) => `N${i + 1}`);
  return grid(
    names,
    names,
    names.map((_, i) =>
      names.map((_, j) =>
        kind === 0
          ? Math.round(r() * 1e5) / 100
          : kind === 1
            ? (i + 1) * (j + 1)
            : r() < 0.5
              ? null
              : Math.floor(r() * 10),
      ),
    ),
  );
}

const crew = grid(
  ['Ana', 'Ben', 'Chen', 'Dara', 'Eli'],
  ['Wiring', 'Plumbing', 'Drywall', 'Painting', 'Flooring'],
  [
    [6, 9, 4, 7, 8],
    [8, 5, 6, null, 7],
    [5, 7, 8, 6, 9],
    [7, 6, null, 5, 6],
    [9, 8, 7, 6, 10],
  ],
);

export default defineFormula({
  title: 'Task assignment',
  summary:
    'Matches each person to one task so the total cost is lowest or the total score highest.',
  about:
    'Put people (or machines, bidders, vehicles) in rows and tasks in columns, and fill each cell with what that pairing costs or scores. The Hungarian algorithm finds the one-to-one matching with the best total, which often differs from giving everyone their own favorite. Leave a cell empty to forbid that pairing. When there are more rows than columns or the reverse, the extras stay unassigned. The matching always makes as many pairs as the allowed cells permit, then optimizes the total among those. If several matchings tie, one of them is shown. Each person takes at most one task.',
  tags: [
    'assignment problem',
    'hungarian algorithm',
    'bipartite matching',
    'one to one matching',
    'job assignment',
    'munkres',
    'optimization',
    'who should do which task',
  ],
  equation: 'minimize (or maximize) Σ cᵢⱼ · xᵢⱼ\nsubject to Σⱼ xᵢⱼ ≤ 1, Σᵢ xᵢⱼ ≤ 1, xᵢⱼ ∈ {0, 1}',
  sources: [
    {
      title:
        'Kuhn, The Hungarian method for the assignment problem, Naval Research Logistics Quarterly 2 (1955)',
      url: 'https://doi.org/10.1002/nav.3800020109',
    },
    {
      title: 'Burkard, Dell’Amico, and Martello, Assignment Problems (SIAM, 2009)',
      url: 'https://doi.org/10.1137/1.9781611972238',
    },
  ],
  inputs: {
    goal: f.choice({
      label: 'Goal',
      options: { min: 'Lowest total', max: 'Highest total' },
      default: 'min',
    }),
    costs: f.grid({
      label: 'Cost of each pairing',
      help: 'Rows are people and columns are tasks. Leave a cell empty to forbid that pairing.',
      of: f.optional(f.number({ label: 'Cost', min: -BIG, max: BIG })),
      labels: true,
      min: 1,
      max: MOST,
      minColumns: 1,
      maxColumns: MOST,
      follows: { goal: { max: { label: 'Score of each pairing' } } },
    }),
  },
  outputs: {
    total: f.number({ label: 'Total cost', follows: { goal: { max: { label: 'Total score' } } } }),
    pairs: f.integer({ label: 'Pairs made' }),
    average: f.number({ label: 'Average per pair' }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    assignments: f.table({
      label: 'Assignments',
      columns: {
        person: f.text({ label: 'Person' }),
        task: f.text({ label: 'Task' }),
        value: f.number({
          label: 'Cost',
          follows: { goal: { max: { label: 'Score' } } },
        }),
        rank: f.integer({
          label: 'Rank for person',
          help: '1 means this is the person’s own best task.',
        }),
      },
    }),
    freePeople: f.list({ label: 'People left unassigned', of: f.text({ label: 'Person' }) }),
    freeTasks: f.list({ label: 'Tasks left unassigned', of: f.text({ label: 'Task' }) }),
  },
  compute: ({ costs, goal }) => {
    const people = uniqueNames(costs.labels ?? [], 'row', 'costs');
    const tasks = uniqueNames(costs.columns, 'column', 'costs');
    const cells = costs.rows.flat().filter((c): c is number => c !== null);
    check(cells.length, 'Fill in at least one cell. Empty cells forbid a pairing.', 'costs');
    const unit = fixed(cells);
    const sign = goal === 'max' ? -1 : 1;
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of cells) {
      const x = sign * unit.to(c);
      if (x < lo) lo = x;
      if (x > hi) hi = x;
    }
    const n = Math.min(people.length, tasks.length);
    // Keep every sum exact: shrink the range only when it is absurdly wide.
    const shrink = Math.max(1, ((hi - lo) * (n + 1) * (n + 1)) / 2 ** 50);
    const norm = (c: number) => Math.round((sign * unit.to(c) - lo) / shrink);
    // One forbidden cell costs more than any difference among allowed ones.
    const banned = Math.round((hi - lo) / shrink) * n + 1;
    const flip = people.length > tasks.length;
    const at = (i: number, j: number) => (flip ? costs.rows[j][i] : costs.rows[i][j]);
    const width = Math.max(people.length, tasks.length);
    const matrix = Array.from({ length: n }, (_, i) =>
      Array.from({ length: width }, (_, j) => {
        const c = at(i, j);
        return c === null ? banned : norm(c);
      }),
    );
    const match = new Array<number>(people.length).fill(-1);
    hungarian(matrix).forEach((j, i) => {
      if (at(i, j) === null) return;
      if (flip) match[j] = i;
      else match[i] = j;
    });

    let total = 0;
    const used = new Set<number>();
    const assignments = [];
    for (let i = 0; i < people.length; i++) {
      const j = match[i];
      if (j < 0) continue;
      const value = costs.rows[i][j]!;
      used.add(j);
      total += unit.to(value);
      const rank = 1 + costs.rows[i].filter((c) => c !== null && sign * c < sign * value).length;
      assignments.push({ person: people[i], task: tasks[j], value, rank });
    }
    return {
      total: unit.from(total),
      pairs: assignments.length,
      average: unit.from(total) / assignments.length,
      optimal: true,
      assignments,
      freePeople: people.filter((_, i) => match[i] < 0),
      freeTasks: tasks.filter((_, j) => !used.has(j)),
    };
  },
  checks: {
    'Each person and task is used once': (o) =>
      new Set(o.assignments.map((a) => a.person)).size === o.pairs &&
      new Set(o.assignments.map((a) => a.task)).size === o.pairs,
    'Only allowed cells are used': (o, i) => {
      const r = new Map(i.costs.labels!.map((l, k) => [l.trim(), k]));
      const c = new Map(i.costs.columns.map((l, k) => [l.trim(), k]));
      return o.assignments.every((a) => i.costs.rows[r.get(a.person)!][c.get(a.task)!] === a.value);
    },
    'Total adds up': (o) => {
      const t = o.assignments.reduce((s, a) => s + a.value, 0);
      return Math.abs(t - o.total) <= 1e-6 * Math.max(1, Math.abs(t));
    },
    'Everyone is accounted for': (o, i) =>
      o.pairs + o.freePeople.length === i.costs.rows.length &&
      o.pairs + o.freeTasks.length === i.costs.columns.length,
    'No further pair is possible': (o, i) => {
      const r = new Map(i.costs.labels!.map((l, k) => [l.trim(), k]));
      const c = new Map(i.costs.columns.map((l, k) => [l.trim(), k]));
      return o.freePeople.every((p) =>
        o.freeTasks.every((t) => i.costs.rows[r.get(p)!][c.get(t)!] === null),
      );
    },
  },
  probes: [{ costs: big(0) }, { costs: big(1) }, { costs: big(2), goal: 'max' }],
  examples: [
    {
      title: 'Renovation crew, hours per job',
      inputs: { costs: crew },
      outputs: {
        total: 26,
        pairs: 5,
        optimal: true,
        assignments: [
          { person: 'Ana', task: 'Drywall', value: 4, rank: 1 },
          { person: 'Ben', task: 'Plumbing', value: 5 },
          { person: 'Chen', task: 'Wiring', value: 5 },
          { person: 'Dara', task: 'Flooring', value: 6, rank: 2 },
          { person: 'Eli', task: 'Painting', value: 6 },
        ],
      },
    },
    {
      title: 'Best fit scores, one project spare',
      inputs: {
        goal: 'max',
        costs: grid(
          ['Priya', 'Marco', 'Sofia', 'Kwame'],
          ['Search', 'Billing', 'Mobile', 'Analytics', 'Support'],
          [
            [82, 91, 75, 88, 70],
            [95, 85, 80, 72, 90],
            [78, 88, 86, 85, 93],
            [90, 70, 84, 93, 86],
          ],
        ),
      },
      outputs: {
        total: 372,
        pairs: 4,
        freeTasks: ['Mobile'],
        assignments: ['Billing', 'Search', 'Support', 'Analytics'].map((task) => ({ task })),
      },
    },
    {
      title: 'More contractors than jobs',
      inputs: {
        costs: grid(
          ['Northside', 'Oak & Sons', 'Rivera', 'Summit', 'Tate'],
          ['Roof', 'Gutters', 'Fence'],
          [
            [4.5, 6, null],
            [3.25, null, 5.5],
            [7, 4.75, 6.25],
            [5, 5.5, 3.5],
            [6.5, 4, 4.25],
          ],
        ),
      },
      outputs: {
        total: 10.75,
        pairs: 3,
        freePeople: ['Northside', 'Rivera'],
        assignments: [
          { person: 'Oak & Sons', task: 'Roof' },
          { person: 'Summit', task: 'Fence' },
          { person: 'Tate', task: 'Gutters' },
        ],
      },
    },
    {
      title: 'Too few allowed pairings',
      inputs: {
        costs: grid(
          ['Kim', 'Lee', 'Max'],
          ['Monday', 'Tuesday', 'Wednesday'],
          [
            [3, null, null],
            [5, null, null],
            [null, 8, 6],
          ],
        ),
      },
      outputs: { total: 9, pairs: 2, freePeople: ['Lee'], freeTasks: ['Tuesday'] },
    },
    {
      title: 'Small textbook matrix',
      inputs: {
        costs: grid(
          ['Worker 1', 'Worker 2', 'Worker 3'],
          ['Task A', 'Task B', 'Task C'],
          [
            [4, 1, 3],
            [2, 0, 5],
            [3, 2, 2],
          ],
        ),
      },
      outputs: {
        total: 5,
        assignments: [{ task: 'Task B' }, { task: 'Task A' }, { task: 'Task C' }],
      },
    },
  ],
  refusals: [
    {
      inputs: { costs: grid(['A'], ['X', 'Y'], [[null, null]]) },
      message: 'at least one cell',
    },
  ],
});
