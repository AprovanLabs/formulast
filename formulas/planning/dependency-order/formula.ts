import { check, defineFormula, f, plural, refuse } from 'formulast';

const MAX = 300;
const MAX_EDGES = 1500;

const ties = {
  stages: 'Stage by stage, then input order',
  input: 'Earliest ready task in input order',
  alphabetical: 'Alphabetically first ready task',
};

const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const split = (s: string | null) =>
  (s ?? '')
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Strongly connected groups among the tasks still waiting (iterative Tarjan). */
function groups(n: number, next: number[][], open: boolean[]): number[] {
  const index = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(0);
  const group = new Array<number>(n).fill(-1);
  const on = new Array<boolean>(n).fill(false);
  const stack: number[] = [];
  let count = 0;
  let g = 0;
  for (let root = 0; root < n; root++) {
    if (!open[root] || index[root] >= 0) continue;
    const path = [root];
    const at = [0];
    index[root] = low[root] = count++;
    stack.push(root);
    on[root] = true;
    while (path.length) {
      const top = path.length - 1;
      const v = path[top];
      const out = next[v];
      if (at[top] < out.length) {
        const w = out[at[top]++];
        if (!open[w]) continue;
        if (index[w] < 0) {
          index[w] = low[w] = count++;
          stack.push(w);
          on[w] = true;
          path.push(w);
          at.push(0);
        } else if (on[w] && index[w] < low[v]) low[v] = index[w];
        continue;
      }
      path.pop();
      at.pop();
      if (top > 0 && low[v] < low[path[top - 1]]) low[path[top - 1]] = low[v];
      if (low[v] === index[v]) {
        let w: number;
        do {
          w = stack.pop()!;
          on[w] = false;
          group[w] = g;
        } while (w !== v);
        g++;
      }
    }
  }
  return group;
}

const CYCLE_STEPS = 120000;

interface Work {
  left: number;
  from: Int32Array;
  dist: Int32Array;
  mark: Int32Array;
  queue: Int32Array;
  stamp: number;
}

/**
 * Shortest loop inside one group, by breadth-first search from each member in turn.
 * `adj` holds only edges inside the group. Stops early when the shared budget runs out.
 */
function loop(members: number[], adj: number[][], w: Work): { path: number[]; sure: boolean } {
  const { from, dist, mark, queue } = w;
  let best: number[] = [];
  let limit = members.length + 1;
  let sure = true;
  for (const v of members) if (adj[v].includes(v)) return { path: [v, v], sure };
  for (let m = 0; m < members.length; m++) {
    const start = members[m];
    if (m > 0 && w.left <= 0) {
      sure = false;
      break;
    }
    const stamp = ++w.stamp;
    mark[start] = stamp;
    dist[start] = 0;
    queue[0] = start;
    let tail = 1;
    search: for (let i = 0; i < tail; i++) {
      const v = queue[i];
      const d = dist[v] + 1;
      if (d >= limit) break;
      const out = adj[v];
      w.left -= out.length + 1;
      for (let k = 0; k < out.length; k++) {
        const x = out[k];
        if (x === start) {
          best = new Array(d + 1);
          best[d] = start;
          for (let y = v, j = d - 1; j >= 0; j--, y = from[y]) best[j] = y;
          limit = d;
          break search;
        }
        // Loops through earlier members were already searched.
        if (x > start && mark[x] !== stamp && d + 1 < limit) {
          mark[x] = stamp;
          dist[x] = d;
          from[x] = v;
          queue[tail++] = x;
        }
      }
    }
    if (limit <= 2) break;
  }
  return { path: best, sure };
}

export default defineFormula({
  title: 'Dependency order',
  summary:
    'Puts tasks in an order where each comes after its prerequisites, groups them into parallel stages, and names any cycle.',
  about:
    'Use this to sequence project tasks, build steps, or courses. Each task is placed after everything it needs, using Kahn’s topological sort. Stage 1 holds tasks with no prerequisites, and every other task sits one stage after its latest prerequisite, so tasks in one stage can run in parallel. Ties break the same way every time: by stage and then input order unless you choose otherwise. Names are case-sensitive and a repeated prerequisite counts once. When tasks depend on each other in a loop, the shortest cycle in each tangled group is shown, written so each task needs the one after it. In very large tangles the search stops early and says a shorter cycle may exist. Tasks that the cycles do not block are still ordered. Up to 300 tasks and 1,500 dependencies. Task names cannot contain commas or semicolons.',
  tags: [
    'topological sort',
    'dependency graph',
    'prerequisites',
    'task order',
    'circular dependency',
    'cycle detection',
    'build order',
    'scheduling',
    'what order should i do tasks',
  ],
  equation:
    'stage(task) = 1 + latest stage among its prerequisites\nA task with none is in stage 1.',
  sources: [
    {
      title: 'Kahn, Topological sorting of large networks, Communications of the ACM (1962)',
      url: 'https://doi.org/10.1145/368996.369025',
    },
    {
      title: 'Tarjan, Depth-first search and linear graph algorithms, SIAM J. Computing (1972)',
      url: 'https://doi.org/10.1137/0201010',
    },
  ],
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      min: 1,
      max: MAX,
      help: 'One task per row. Separate several prerequisites with commas.',
      columns: {
        task: f.text({ label: 'Task', maxLength: 80 }),
        needs: f.optional(
          f.text({
            label: 'Needs first',
            maxLength: 1000,
            help: 'Tasks that must finish before this one, separated by commas.',
          }),
        ),
      },
    }),
    tieBreak: f.choice({
      label: 'Tie-breaking',
      options: ties,
      default: 'stages',
      advanced: true,
      help: 'Which ready task comes next. Stages are the same under every choice. Alphabetical compares character codes, so capitals sort first.',
    }),
    addMissing: f.boolean({
      label: 'Add prerequisites that have no row',
      default: false,
      advanced: true,
      help: 'Off: an unknown prerequisite is refused. On: it becomes a task with no prerequisites, after the listed ones.',
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    hasCycle: f.hidden(f.boolean({ label: 'Cycle found' })),
    stageCount: f.integer({ label: 'Stages' }),
    cycles: f.table({
      label: 'Cycles',
      max: MAX,
      columns: {
        loop: f.text({ label: 'Cycle (each needs the next)' }),
        length: f.integer({ label: 'Tasks in cycle' }),
        tangled: f.integer({ label: 'Tasks in tangled group' }),
        shortest: f.boolean({
          label: 'Proven shortest',
          help: 'False when the search limit was reached and a shorter cycle may exist in the group.',
        }),
      },
    }),
    blocked: f.list({
      label: 'Blocked tasks',
      max: MAX,
      of: f.text({ label: 'Task' }),
      help: 'Tasks in a cycle or waiting on one.',
    }),
    stages: f.table({
      label: 'Parallel stages',
      max: MAX,
      columns: {
        stage: f.integer({ label: 'Stage' }),
        count: f.integer({ label: 'Tasks' }),
        members: f.text({ label: 'Can run together' }),
      },
    }),
    order: f.table({
      label: 'Order',
      max: MAX,
      columns: {
        step: f.integer({ label: 'Step' }),
        task: f.text({ label: 'Task' }),
        stage: f.integer({ label: 'Stage' }),
        needs: f.text({ label: 'Needs first' }),
      },
    }),
    sequence: f.code({ label: 'Order as text', maxLength: 30000 }),
    cyclePaths: f.hidden(
      f.json({
        label: 'Cycle paths',
        shape: 'array',
        help: 'Each cycle as a list of tasks that ends where it starts. Each task needs the next.',
      }),
    ),
  },
  compute: ({ tasks, tieBreak, addMissing }) => {
    const names: string[] = [];
    const ids = new Map<string, number>();
    tasks.forEach((row, i) => {
      const name = row.task.trim();
      check(name, `Row ${i + 1} has no task name.`, 'tasks');
      check(
        !/[,;\n]/.test(name),
        `“${clip(name)}” contains a comma, semicolon, or line break, which separate prerequisites. Rename it.`,
        'tasks',
      );
      check(
        !ids.has(name),
        `“${clip(name)}” is listed twice. Put all its prerequisites in one row.`,
        'tasks',
      );
      ids.set(name, names.length);
      names.push(name);
    });
    const needs: number[][] = [];
    let edges = 0;
    let chars = 0;
    tasks.forEach((row, i) => {
      const seen = new Set<number>();
      for (const p of split(row.needs)) {
        let j = ids.get(p);
        chars += p.length;
        if (j === undefined) {
          if (!addMissing)
            refuse(
              `“${clip(names[i])}” needs “${clip(p)}”, which has no row. Add it, fix the spelling, or turn on adding missing prerequisites.`,
              'tasks',
            );
          check(p.length <= 80, `“${clip(p)}” is longer than 80 characters.`, 'tasks');
          check(
            names.length < MAX,
            `Keep it to ${MAX} tasks, added prerequisites included.`,
            'tasks',
          );
          j = names.length;
          ids.set(p, j);
          names.push(p);
        }
        seen.add(j);
      }
      edges += seen.size;
      check(edges <= MAX_EDGES, `Keep it to ${MAX_EDGES} dependencies.`, 'tasks');
      check(
        chars <= 40000,
        'The prerequisites add up to over 40,000 characters. Use shorter names.',
        'tasks',
      );
      needs.push([...seen]);
    });
    const n = names.length;
    while (needs.length < n) needs.push([]);
    const next: number[][] = names.map(() => []);
    const left = needs.map((d) => d.length);
    needs.forEach((d, i) => {
      for (const j of d) next[j].push(i);
    });

    // Rank of each task under the chosen tie-break.
    const rank = names.map((_, i) => i);
    if (tieBreak === 'alphabetical')
      names
        .map((_, i) => i)
        .sort((a, b) => (names[a] < names[b] ? -1 : 1))
        .forEach((v, r) => {
          rank[v] = r;
        });
    const stage = new Array<number>(n).fill(1);
    const done: number[] = [];
    let ready: number[] = [];
    for (let i = 0; i < n; i++) if (!left[i]) ready.push(i);
    const finish = (v: number) => {
      done.push(v);
      for (const w of next[v]) {
        if (stage[v] + 1 > stage[w]) stage[w] = stage[v] + 1;
        if (--left[w] === 0) ready.push(w);
      }
    };
    if (tieBreak === 'stages') {
      while (ready.length) {
        const now = ready.sort((a, b) => a - b);
        ready = [];
        for (const v of now) finish(v);
      }
    } else {
      while (ready.length) {
        let best = 0;
        for (let i = 1; i < ready.length; i++) if (rank[ready[i]] < rank[ready[best]]) best = i;
        const v = ready[best];
        ready[best] = ready[ready.length - 1];
        ready.pop();
        finish(v);
      }
    }

    const open = left.map((x) => x > 0);
    const hasCycle = done.length < n;
    const loops: { path: number[]; size: number; sure: boolean }[] = [];
    if (hasCycle) {
      const group = groups(n, needs, open);
      const members: number[][] = [];
      const order: number[] = [];
      const adj: number[][] = [];
      for (let i = 0; i < n; i++) {
        adj.push([]);
        if (!open[i]) continue;
        const g = group[i];
        if (!members[g]) {
          members[g] = [];
          order.push(g);
        }
        members[g].push(i);
        for (const j of needs[i]) if (group[j] === g) adj[i].push(j);
      }
      const w: Work = {
        left: CYCLE_STEPS,
        from: new Int32Array(n),
        dist: new Int32Array(n),
        mark: new Int32Array(n),
        queue: new Int32Array(n),
        stamp: 0,
      };
      for (const g of order) {
        const m = members[g];
        if (adj[m[0]].length) loops.push({ ...loop(m, adj, w), size: m.length });
      }
    }
    const text = (p: number[]) => p.map((v) => names[v]).join(' → ');

    const byStage: number[][] = [];
    for (const v of done) {
      const s = stage[v] - 1;
      if (!byStage[s]) byStage[s] = [];
      byStage[s].push(v);
    }
    const result = hasCycle
      ? `Cycle: ${clip(text(loops[0].path), 120)}${loops.length > 1 ? ` (and ${loops.length - 1} more)` : ''}`
      : `${plural(n, 'task')} in ${plural(byStage.length, 'stage')}`;
    return {
      result,
      hasCycle,
      stageCount: byStage.length,
      cycles: loops.map((l) => ({
        loop: text(l.path),
        length: l.path.length - 1,
        tangled: l.size,
        shortest: l.sure,
      })),
      blocked: names.filter((_, i) => open[i]),
      stages: byStage.map((m, s) => ({
        stage: s + 1,
        count: m.length,
        members: m.map((v) => names[v]).join(', '),
      })),
      order: done.map((v, i) => ({
        step: i + 1,
        task: names[v],
        stage: stage[v],
        needs: needs[v].map((j) => names[j]).join(', '),
      })),
      sequence: done.map((v) => names[v]).join('\n'),
      cyclePaths: loops.map((l) => l.path.map((v) => names[v])),
    };
  },
  checks: {
    'Prerequisites come first': (o, i) => {
      const at = new Map(o.order.map((r) => [r.task, r]));
      for (const row of i.tasks) {
        const me = at.get(row.task.trim());
        if (!me) continue;
        for (const p of split(row.needs)) {
          const before = at.get(p);
          if (!before || before.step >= me.step || before.stage >= me.stage)
            return `${p} is not before ${me.task}`;
        }
      }
      return true;
    },
    'Every task is ordered or blocked': (o, i) => {
      const all = new Set([...o.order.map((r) => r.task), ...o.blocked]);
      return i.tasks.every((r) => all.has(r.task.trim())) && o.hasCycle === o.cycles.length > 0;
    },
    'Cycles are real': (o, i) => {
      const needs = new Map(i.tasks.map((r) => [r.task.trim(), split(r.needs)]));
      return (o.cyclePaths as string[][]).every(
        (p) =>
          p.length > 1 &&
          p[0] === p[p.length - 1] &&
          p.every((t, k) => k === 0 || (needs.get(p[k - 1]) ?? []).includes(t)),
      );
    },
  },
  probes: [
    {
      tasks: Array.from({ length: 150 }, (_, i) => ({
        task: `t${i}`,
        needs: i ? `t${i - 1}` : null,
      })),
      tieBreak: 'alphabetical',
    },
    {
      tasks: Array.from({ length: 150 }, (_, i) => ({
        task: `t${i}`,
        needs: `t${(i + 1) % 150}, t${(i + 7) % 150}`,
      })),
    },
    { tasks: Array.from({ length: 100 }, (_, i) => ({ task: `t${i}` })), tieBreak: 'input' },
    {
      tasks: Array.from({ length: 300 }, (_, i) => ({
        task: `${i}`,
        needs: [1, 2, 3, 4, 5].map((k) => (i + k) % 300).join(','),
      })),
    },
  ],
  examples: [
    {
      title: 'Launch a website',
      inputs: {
        tasks: [
          { task: 'Launch', needs: 'Test, Write copy' },
          { task: 'Test', needs: 'Build pages' },
          { task: 'Build pages', needs: 'Design, Buy domain' },
          { task: 'Write copy', needs: 'Design' },
          { task: 'Design' },
          { task: 'Buy domain' },
        ],
      },
      outputs: {
        result: '6 tasks in 4 stages',
        stageCount: 4,
        sequence: 'Design\nBuy domain\nBuild pages\nWrite copy\nTest\nLaunch',
        stages: [
          { members: 'Design, Buy domain' },
          { members: 'Build pages, Write copy' },
          { members: 'Test' },
          { members: 'Launch' },
        ],
      },
    },
    {
      title: 'Getting dressed, alphabetical ties',
      inputs: {
        tasks: [
          { task: 'shoes', needs: 'socks, trousers' },
          { task: 'trousers', needs: 'underwear' },
          { task: 'jacket', needs: 'shirt, trousers' },
          { task: 'socks' },
          { task: 'shirt' },
          { task: 'underwear' },
        ],
        tieBreak: 'alphabetical',
      },
      outputs: { sequence: 'shirt\nsocks\nunderwear\ntrousers\njacket\nshoes', stageCount: 3 },
    },
    {
      title: 'Circular dependencies in a build',
      inputs: {
        tasks: [
          { task: 'app', needs: 'auth' },
          { task: 'auth', needs: 'users' },
          { task: 'users', needs: 'session, config' },
          { task: 'session', needs: 'auth' },
          { task: 'config' },
        ],
      },
      outputs: {
        hasCycle: true,
        cycles: [{ loop: 'auth → users → session → auth', length: 3 }],
        blocked: ['app', 'auth', 'users', 'session'],
        sequence: 'config',
      },
    },
    {
      title: 'Course plan with implied prerequisites',
      inputs: {
        tasks: [
          { task: 'Algorithms', needs: 'Data structures, Discrete math' },
          { task: 'Data structures', needs: 'Intro programming' },
          { task: 'Databases', needs: 'Data structures' },
        ],
        addMissing: true,
        tieBreak: 'input',
      },
      outputs: {
        sequence: 'Discrete math\nIntro programming\nData structures\nAlgorithms\nDatabases',
      },
    },
  ],
  refusals: [
    { inputs: { tasks: [{ task: 'Paint', needs: 'Sand' }] }, message: 'no row' },
    { inputs: { tasks: [{ task: 'Paint' }, { task: 'Paint' }] }, message: 'twice' },
  ],
});
