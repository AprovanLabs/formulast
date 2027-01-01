import { check, defineFormula, f, sum } from 'formulast';
import { pct, up } from '../_shared/fields';

const TASKS = [
  { task: 'A', time: 12 },
  { task: 'B', time: 20, after: 'A' },
  { task: 'C', time: 15, after: 'A' },
  { task: 'D', time: 10, after: 'B' },
  { task: 'E', time: 25, after: 'C' },
  { task: 'F', time: 8, after: 'B' },
  { task: 'G', time: 18, after: 'D, E' },
  { task: 'H', time: 14, after: 'F, G' },
  { task: 'I', time: 9, after: 'H' },
];
type Rule = 'rpw' | 'longest' | 'followers';

export default defineFormula({
  title: 'Assembly line balancing',
  summary:
    'Assigns tasks to workstations within a cycle time while respecting the order they must follow.',
  about:
    'Line balancing spreads the work of building a product across stations so that none exceeds the cycle time. Each station is filled with the highest-priority task that is ready and still fits, and a new station opens when nothing else fits. Ranked positional weight, from Helgeson and Birnie, favors tasks with the most work behind them. These are heuristics: they find good layouts quickly but may use more stations than the theoretical minimum. Tasks can’t be split, and times can be in any unit as long as the cycle time uses the same one.',
  tags: [
    'line balancing',
    'assembly line balancing',
    'ranked positional weight',
    'workstation assignment',
    'balance efficiency',
    'balance delay',
    'precedence',
  ],
  equation:
    'positional weight = task time + times of all following tasks\nminimum stations = ceil(total time ÷ cycle time)\nefficiency = total time ÷ (stations × cycle time)\nbalance delay = 1 − efficiency',
  sources: [
    {
      title:
        'Helgeson and Birnie, “Assembly line balancing using the ranked positional weight technique,” Journal of Industrial Engineering 12(6), 1961',
    },
  ],
  chart: { type: 'bar', table: 'layout', x: 'station', y: ['load'], title: 'Load per station' },
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      help: 'List the tasks that must come first, separated by commas.',
      min: 1,
      max: 60,
      columns: {
        task: f.text({ label: 'Task', maxLength: 30 }),
        time: f.number({ label: 'Time', min: 0.001, max: 1e6 }),
        after: f.optional(f.text({ label: 'Comes after', maxLength: 300 })),
      },
    }),
    cycle: f.number({ label: 'Cycle time', min: 0.001, max: 1e7 }),
    rule: f.choice({
      label: 'Priority rule',
      default: 'rpw',
      options: {
        rpw: 'Ranked positional weight',
        longest: 'Longest task first',
        followers: 'Most following tasks first',
        best: 'Best of the three',
      },
    }),
  },
  outputs: {
    stations: f.integer({ label: 'Stations needed' }),
    minimum: f.integer({ label: 'Theoretical minimum stations' }),
    efficiency: pct('Balance efficiency'),
    delay: pct('Balance delay'),
    total: f.number({ label: 'Total work time' }),
    idle: f.number({ label: 'Idle time per cycle' }),
    bottleneck: f.number({ label: 'Busiest station' }),
    used: f.text({ label: 'Rule used' }),
    layout: f.table({
      label: 'Stations',
      columns: {
        station: f.integer({ label: 'Station' }),
        tasks: f.text({ label: 'Tasks' }),
        load: f.number({ label: 'Load' }),
        idle: f.number({ label: 'Idle' }),
        busy: pct('Utilization'),
      },
    }),
  },
  compute: ({ tasks, cycle, rule }) => {
    const n = tasks.length;
    const names = tasks.map((t) => t.task.trim());
    const at = new Map<string, number>();
    names.forEach((s, i) => {
      check(s && !s.includes(','), 'Give every task a name without commas.', 'tasks');
      check(!at.has(s), `Two tasks are named ${s}.`, 'tasks');
      at.set(s, i);
    });
    const time = tasks.map((t) => t.time);
    const eps = 1e-9 * cycle;
    time.forEach((t, i) => {
      check(
        t <= cycle + eps,
        `Task ${names[i]} takes longer than the cycle time. Split it or raise the cycle time.`,
        'cycle',
      );
    });
    const pre = tasks.map((t) => [
      ...new Set(
        (t.after ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s && s !== '-')
          .map((s) => {
            const j = at.get(s);
            check(j !== undefined, `No task is named ${s}.`, 'tasks');
            return j!;
          }),
      ),
    ]);
    const next: number[][] = tasks.map(() => []);
    pre.forEach((p, i) => {
      for (const j of p) next[j].push(i);
    });
    // Topological order.
    const left = pre.map((p) => p.length);
    const order = left.flatMap((l, i) => (l ? [] : [i]));
    for (let k = 0; k < order.length; k++)
      for (const j of next[order[k]]) if (--left[j] === 0) order.push(j);
    check(order.length === n, 'The precedence rules go in a circle.', 'tasks');
    const reach = new Array<bigint>(n).fill(0n);
    for (let k = n - 1; k >= 0; k--)
      for (const j of next[order[k]]) reach[order[k]] |= reach[j] | (1n << BigInt(j));
    const weight = time.slice();
    const count = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if ((reach[i] >> BigInt(j)) & 1n) {
          weight[i] += time[j];
          count[i]++;
        }
    const cmp = (a: number, b: number) => (Math.abs(a - b) > 1e-9 ? b - a : 0);
    const run = (r: Rule) => {
      const rank = [...Array(n).keys()].sort(
        (a, b) =>
          (r === 'rpw'
            ? cmp(weight[a], weight[b]) || cmp(time[a], time[b])
            : r === 'longest'
              ? cmp(time[a], time[b]) || cmp(weight[a], weight[b])
              : count[b] - count[a] || cmp(time[a], time[b])) || a - b,
      );
      const done = new Array<boolean>(n).fill(false);
      const out: { list: number[]; load: number }[] = [];
      let placed = 0;
      while (placed < n) {
        const st = { list: [] as number[], load: 0 };
        for (;;) {
          const i = rank.find(
            (x) =>
              !done[x] &&
              (st.list.length === 0 || st.load + time[x] <= cycle + eps) &&
              pre[x].every((j) => done[j]),
          );
          if (i === undefined) break;
          done[i] = true;
          placed++;
          st.list.push(i);
          st.load += time[i];
        }
        out.push(st);
      }
      return { r, out, peak: Math.max(...out.map((s) => s.load)) };
    };
    const tries = (rule === 'best' ? (['rpw', 'longest', 'followers'] as Rule[]) : [rule]).map(run);
    const pick = tries.reduce((a, b) =>
      b.out.length < a.out.length || (b.out.length === a.out.length && b.peak < a.peak - eps)
        ? b
        : a,
    );
    const total = sum(time);
    const m = pick.out.length;
    const eff = (100 * total) / (m * cycle);
    return {
      stations: m,
      minimum: up(total / cycle),
      efficiency: eff,
      delay: Math.max(0, 100 - eff),
      total,
      idle: Math.max(0, m * cycle - total),
      bottleneck: pick.peak,
      used: {
        rpw: 'Ranked positional weight',
        longest: 'Longest task first',
        followers: 'Most following tasks first',
      }[pick.r],
      layout: pick.out.map((s, k) => ({
        station: k + 1,
        tasks: s.list.map((i) => names[i]).join(', '),
        load: s.load,
        idle: Math.max(0, cycle - s.load),
        busy: (100 * s.load) / cycle,
      })),
    };
  },
  examples: [
    {
      title: 'Nine-task assembly',
      inputs: { tasks: TASKS, cycle: 50 },
      outputs: {
        stations: 3,
        minimum: 3,
        efficiency: 87.33333333,
        idle: 19,
        total: 131,
        bottleneck: 47,
        layout: [
          { tasks: 'A, C, B', load: 47 },
          { tasks: 'E, D, F', load: 43 },
          { tasks: 'G, H, I', load: 41 },
        ],
      },
    },
    {
      title: 'Longest task first',
      inputs: { tasks: TASKS, cycle: 45, rule: 'longest' },
      outputs: {
        stations: 4,
        efficiency: 72.77777778,
        bottleneck: 42,
        layout: [{ tasks: 'A, B, D' }, { tasks: 'C, E' }, { tasks: 'G, F, H' }, { tasks: 'I' }],
      },
    },
    {
      title: 'Best of three rules',
      inputs: { tasks: TASKS, cycle: 40, rule: 'best' },
      outputs: {
        stations: 4,
        efficiency: 81.875,
        used: 'Longest task first',
        layout: [{ tasks: 'A, B, F' }, { tasks: 'C, E' }, { tasks: 'D, G' }, { tasks: 'H, I' }],
      },
    },
    {
      title: 'Course example in minutes',
      inputs: {
        cycle: 3.33,
        tasks: [
          { task: '1', time: 1.1 },
          { task: '2', time: 0.85, after: '1' },
          { task: '3', time: 0.45 },
          { task: '4', time: 0.68 },
          { task: '5', time: 2.35, after: '2, 3' },
          { task: '6', time: 2.25, after: '5' },
          { task: '7', time: 0.75, after: '6' },
          { task: '8', time: 0.25 },
          { task: '9', time: 0.4, after: '4, 7, 8' },
          { task: '10', time: 0.4, after: '9' },
          { task: '11', time: 1, after: '10' },
        ],
      },
      outputs: { stations: 4, minimum: 4, idle: 2.84, delay: 21.32132132 },
    },
  ],
  refusals: [
    {
      inputs: {
        cycle: 10,
        tasks: [
          { task: 'A', time: 2, after: 'B' },
          { task: 'B', time: 2, after: 'A' },
        ],
      },
      message: 'circle',
    },
    { inputs: { cycle: 10, tasks: [{ task: 'A', time: 12 }] }, message: 'longer than' },
  ],
});
