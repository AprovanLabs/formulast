import { check, defineFormula, f, plural, seeded } from 'formulast';
import { DRAW_EDGES, DRAW_NODES, draw, num, type Stroke } from './draw';
import { type Edge, edmonds, kruskal, maxFlow, pathTo, shortest } from './graph';

const NODES = 60;
const EDGES = 200;
const BIG = 1e9;

const net = (rows: [string, string, number][]) =>
  rows.map(([from, to, weight]) => ({ from, to, weight }));

const town = net([
  ['Depot', 'Mill', 7],
  ['Depot', 'Harbor', 9],
  ['Depot', 'Airport', 14],
  ['Mill', 'Market', 10],
  ['Harbor', 'Market', 11],
  ['Harbor', 'Airport', 2],
  ['Market', 'Station', 6],
  ['Airport', 'Station', 9],
  ['Market', 'Campus', 8],
  ['Station', 'Campus', 3],
]);
const pipes = net([
  ['s', 'v1', 16],
  ['s', 'v2', 13],
  ['v2', 'v1', 4],
  ['v1', 'v3', 12],
  ['v3', 'v2', 9],
  ['v2', 'v4', 14],
  ['v4', 'v3', 7],
  ['v3', 't', 20],
  ['v4', 't', 4],
]);

function big(kind: number) {
  const r = seeded(kind + 1);
  const out: [string, string, number][] = [];
  for (let i = 1; i < NODES; i++)
    out.push([`n${Math.floor(r() * i)}`, `n${i}`, 1 + Math.floor(r() * 50)]);
  while (out.length < EDGES) {
    const a = Math.floor(r() * NODES);
    const b = (a + 1 + Math.floor(r() * (NODES - 1))) % NODES;
    if (kind === 1)
      out.push([`n${Math.min(a, b)}`, `n${Math.max(a, b)}`, Math.floor(r() * 60) - 10]);
    else if (kind === 2) out.push([`n${b}`, `n${a}`, 1 + Math.floor(r() * 3)]);
    else out.push([`n${a}`, `n${b}`, 1 + Math.floor(r() * 50)]);
  }
  return net(out);
}

const tidy = (x: number) => Number(x.toPrecision(14)) || 0;
const node = (label: string) => f.text({ label });

export default defineFormula({
  title: 'Shortest path',
  summary: 'Finds the cheapest route, minimum spanning tree, or maximum flow through a network.',
  about: `List the connections of a network of up to ${NODES} nodes, each with a cost, length, or capacity. Shortest route finds the cheapest way between two nodes, or from one node to all others. Minimum spanning tree connects every node at the lowest total cost; on a one-way network it grows outward from a root. Maximum flow finds how much can pass from a source to a sink and the bottleneck connections that limit it. Negative costs are allowed on one-way routes as long as no loop has a negative total. Several connections between the same two nodes are kept separate. When answers tie, one of them is shown. The diagram appears for networks of up to ${DRAW_NODES} nodes.`,
  tags: [
    'dijkstra',
    'minimum spanning tree',
    'maximum flow',
    'min cut',
    'graph',
    'network flow',
    'bellman ford',
    'kruskal',
    'cheapest route between nodes',
  ],
  equation:
    'route: d(v) = min over edges (u, v) of d(u) + w(u, v)\ntree: minimize Σ w over edges that connect all nodes\nflow: maximum flow = capacity of the minimum cut',
  sources: [
    {
      title: 'Dijkstra, A note on two problems in connexion with graphs (1959)',
      url: 'https://doi.org/10.1007/BF01386390',
    },
    {
      title: 'Edmonds, Optimum branchings, Journal of Research of the NBS 71B (1967)',
      url: 'https://doi.org/10.6028/jres.071B.032',
    },
    {
      title: 'Ford and Fulkerson, Maximal Flow Through a Network (1956)',
      url: 'https://doi.org/10.4153/CJM-1956-045-5',
    },
    {
      title: 'Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 3rd ed., ch. 23–26',
    },
  ],
  inputs: {
    task: f.choice({
      label: 'Find',
      options: { route: 'Shortest route', tree: 'Spanning tree', flow: 'Maximum flow' },
      default: 'route',
    }),
    directed: f.boolean({
      label: 'One-way connections',
      help: 'On: each connection runs only from its first node to its second.',
      default: false,
    }),
    start: f.text({
      label: 'Start',
      help: 'Empty means the first node listed.',
      maxLength: 40,
      when: { task: ['route', 'flow'] },
      follows: { task: { flow: { label: 'Source' } } },
      default: '',
    }),
    end: f.text({
      label: 'Destination',
      help: 'Empty gives the distance to every node.',
      maxLength: 40,
      when: { task: ['route', 'flow'] },
      follows: { task: { flow: { label: 'Sink', help: 'Empty means the last node listed.' } } },
      default: '',
    }),
    root: f.text({
      label: 'Root',
      help: 'Where the tree grows from. Empty means the first node listed.',
      maxLength: 40,
      when: { task: 'tree', directed: true },
      default: '',
    }),
    edges: f.table({
      label: 'Connections',
      min: 1,
      max: EDGES,
      columns: {
        from: f.text({ label: 'From', maxLength: 40 }),
        to: f.text({ label: 'To', maxLength: 40 }),
        weight: f.number({
          label: 'Cost',
          min: -BIG,
          max: BIG,
          follows: { task: { flow: { label: 'Capacity', min: 0 } } },
        }),
      },
    }),
  },
  outputs: {
    total: f.number({
      label: 'Route cost',
      follows: { task: { tree: { label: 'Tree cost' }, flow: { label: 'Maximum flow' } } },
    }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    hops: f.optional(f.integer({ label: 'Steps' })),
    path: f.optional(f.text({ label: 'Route', maxLength: 4000 })),
    note: f.optional(f.text({ label: 'Note', maxLength: 300 })),
    diagram: f.code({ label: 'Network', syntax: 'svg', maxLength: 50000 }),
    steps: f.table({
      label: 'Steps along the route',
      columns: {
        from: node('From'),
        to: node('To'),
        cost: f.number({ label: 'Cost' }),
        running: f.number({ label: 'Total so far' }),
      },
    }),
    distances: f.table({
      label: 'Distance to every node',
      columns: {
        node: node('Node'),
        cost: f.number({ label: 'Cost' }),
        via: f.optional(node('Arrives from')),
      },
    }),
    tree: f.table({
      label: 'Connections in the tree',
      columns: { from: node('From'), to: node('To'), cost: f.number({ label: 'Cost' }) },
    }),
    flows: f.table({
      label: 'Flow on each connection',
      columns: {
        from: node('From'),
        to: node('To'),
        flow: f.number({ label: 'Flow' }),
        capacity: f.number({ label: 'Capacity' }),
      },
    }),
    cut: f.table({
      label: 'Minimum cut',
      columns: { from: node('From'), to: node('To'), capacity: f.number({ label: 'Capacity' }) },
    }),
    sourceSide: f.list({ label: 'Nodes on the source side', of: node('Node') }),
    unreachable: f.list({ label: 'Unreachable nodes', of: node('Node') }),
    route: f.hidden(f.list({ label: 'Nodes on the route', of: node('Node') })),
  },
  compute: ({ task, edges: rows, directed, start, end, root }) => {
    const index = new Map<string, number>();
    const names: string[] = [];
    const id = (raw: string, i: number) => {
      const name = raw.trim();
      check(name, `Connection ${i + 1} needs a node at each end.`, 'edges');
      let v = index.get(name);
      if (v === undefined) {
        v = names.length;
        index.set(name, v);
        names.push(name);
      }
      return v;
    };
    const edges: Edge[] = rows.map((r, i) => {
      const [a, b] = [id(r.from, i), id(r.to, i)];
      check(a !== b, `Connection ${i + 1} joins "${names[a]}" to itself. Remove it.`, 'edges');
      return { a, b, w: r.weight };
    });
    const n = names.length;
    check(n <= NODES, `This network has ${n} nodes. Use at most ${NODES}.`, 'edges');

    const find = (t: string, fallback: number, field: string) => {
      const name = t?.trim();
      if (!name) return fallback;
      let v = index.get(name);
      if (v === undefined) {
        const hits = names.flatMap((x, k) => (x.toLowerCase() === name.toLowerCase() ? [k] : []));
        if (hits.length === 1) v = hits[0];
      }
      check(v !== undefined, `No connection mentions "${name}".`, field);
      return v;
    };

    const out = {
      total: 0,
      optimal: true,
      hops: null as number | null,
      path: null as string | null,
      note: null as string | null,
      diagram: '',
      steps: [] as { from: string; to: string; cost: number; running: number }[],
      distances: [] as { node: string; cost: number; via: string | null }[],
      tree: [] as { from: string; to: string; cost: number }[],
      flows: [] as { from: string; to: string; flow: number; capacity: number }[],
      cut: [] as { from: string; to: string; capacity: number }[],
      sourceSide: [] as string[],
      unreachable: [] as string[],
      route: [] as string[],
    };
    const strokes: Stroke[] = edges.map((e) => ({ a: e.a, b: e.b, label: num(e.w), kind: 0 }));
    const tone = new Array<number>(n).fill(0);
    const finish = (from: number, to: number) => {
      if (n <= DRAW_NODES && edges.length <= DRAW_EDGES)
        out.diagram = draw(names, strokes, tone, directed, from, to);
      return out;
    };

    if (task === 'tree') {
      let chosen: number[];
      const r = directed ? find(root, 0, 'root') : 0;
      if (directed) {
        const reach = new Uint8Array(n);
        reach[r] = 1;
        for (let changed = true; changed; ) {
          changed = false;
          for (const e of edges)
            if (reach[e.a] && !reach[e.b]) {
              reach[e.b] = 1;
              changed = true;
            }
        }
        const lost = names.filter((_, v) => !reach[v]);
        check(
          !lost.length,
          `"${lost[0]}" can't be reached from "${names[r]}". Choose another root or add a connection.`,
          'root',
        );
        chosen = edmonds(n, edges, r).sort((i, j) => i - j);
        tone[r] = 2;
      } else {
        chosen = kruskal(n, edges);
        const parts = n - chosen.length;
        if (parts > 1)
          out.note = `The network falls into ${parts} separate parts, so this is one tree for each.`;
      }
      let total = 0;
      for (const i of chosen) {
        const e = edges[i];
        total += e.w;
        strokes[i].kind = 1;
        out.tree.push({ from: names[e.a], to: names[e.b], cost: e.w });
      }
      out.total = tidy(total);
      return finish(r, r === n - 1 ? 0 : n - 1);
    }

    const s = find(start, 0, 'start');
    tone[s] = 2;

    if (task === 'flow') {
      const t = find(end, n - 1, 'end');
      check(s !== t, 'Choose a sink different from the source.', 'end');
      tone[t] = 2;
      const { value, flow, side } = maxFlow(n, edges, directed, s, t);
      out.total = tidy(value);
      edges.forEach((e, i) => {
        const back = flow[i] < 0;
        const [a, b] = back ? [e.b, e.a] : [e.a, e.b];
        const amount = tidy(Math.abs(flow[i]));
        out.flows.push({ from: names[a], to: names[b], flow: amount, capacity: e.w });
        strokes[i] = { a, b, label: `${num(amount)}/${num(e.w)}`, kind: amount > 0 ? 1 : 0 };
        const [c, d] = !directed && side[e.b] ? [e.b, e.a] : [e.a, e.b];
        if (side[c] && !side[d]) {
          out.cut.push({ from: names[c], to: names[d], capacity: e.w });
          strokes[i].kind = 2;
        }
      });
      out.sourceSide = names.filter((_, v) => side[v]);
      out.note = value
        ? `${plural(out.cut.length, 'connection limits', 'connections limit')} the flow; see the minimum cut.`
        : `Nothing can flow from ${names[s]} to ${names[t]}.`;
      return finish(s, t);
    }

    check(
      directed || edges.every((e) => e.w >= 0),
      'Negative costs need one-way connections, since going back and forth would lower the cost forever.',
      'edges',
    );
    const t = find(end, -1, 'end');
    check(s !== t, 'Choose a destination different from the start.', 'end');
    const p = shortest(n, edges, directed, s);
    check(
      !p.cycle,
      'A loop with negative total cost can be reached, so no route is cheapest.',
      'edges',
    );
    out.unreachable = names.filter((_, v) => p.dist[v] === Infinity);
    const reached = names
      .map((_, v) => v)
      .filter((v) => p.dist[v] < Infinity)
      .sort((a, b) => p.dist[a] - p.dist[b] || a - b);
    if (t < 0)
      out.distances = reached.map((v) => ({
        node: names[v],
        cost: tidy(p.dist[v]),
        via: v === s ? null : names[p.prev[v]],
      }));

    let goal = t;
    if (t < 0) {
      check(reached.length > 1, `No connection leaves "${names[s]}".`, 'start');
      // With negative or zero costs the start itself can sort last.
      goal = reached[reached.length - 1];
      if (goal === s) goal = reached[reached.length - 2];
      out.note = `Showing the route to ${names[goal]}, ${p.dist[goal] < 0 ? 'the costliest' : 'the farthest'} node reached.`;
    } else check(p.dist[t] < Infinity, `There is no route from ${names[s]} to ${names[t]}.`, 'end');

    let at = s;
    out.route.push(names[s]);
    for (const i of pathTo(p, goal)) {
      const e = edges[i];
      const next = e.a === at ? e.b : e.a;
      out.steps.push({ from: names[at], to: names[next], cost: e.w, running: tidy(p.dist[next]) });
      out.route.push(names[next]);
      strokes[i].kind = 1;
      tone[next] = 1;
      at = next;
    }
    tone[goal] = 2;
    out.total = tidy(p.dist[goal]);
    out.hops = out.steps.length;
    out.path = out.route.join(' → ');
    return finish(s, goal);
  },
  checks: {
    'Route steps connect and add up': (o, i) => {
      if (i.task !== 'route') return true;
      const sum = o.steps.reduce((t, x) => t + x.cost, 0);
      return (
        Math.abs(sum - o.total) <= 1e-7 * Math.max(1, ...i.edges.map((e) => Math.abs(e.weight))) &&
        o.steps.every((x, k) => x.from === o.route[k] && x.to === o.route[k + 1]) &&
        new Set(o.route).size === o.route.length
      );
    },
    'Tree has no cycles': (o, i) => {
      if (i.task !== 'tree') return true;
      const up = new Map<string, string>();
      const find = (x: string): string => (up.has(x) ? find(up.get(x)!) : x);
      for (const e of o.tree) {
        const [a, b] = [find(e.from), find(e.to)];
        if (a === b) return false;
        up.set(a, b);
      }
      const sum = o.tree.reduce((t, x) => t + x.cost, 0);
      return (
        Math.abs(sum - o.total) <= 1e-7 * Math.max(1, ...i.edges.map((e) => Math.abs(e.weight)))
      );
    },
    'Flow respects capacity and equals the cut': (o, i) => {
      if (i.task !== 'flow') return true;
      const tol = 1e-7 * Math.max(1, o.total, ...i.edges.map((e) => e.weight));
      const cut = o.cut.reduce((t, x) => t + x.capacity, 0);
      const side = new Set(o.sourceSide);
      const across = o.flows.reduce(
        (t, x) =>
          t + (side.has(x.from) === side.has(x.to) ? 0 : side.has(x.from) ? x.flow : -x.flow),
        0,
      );
      return (
        o.flows.every((x) => x.flow >= 0 && x.flow <= x.capacity + tol) &&
        Math.abs(cut - o.total) <= tol &&
        Math.abs(across - o.total) <= tol
      );
    },
  },
  probes: [
    ...[10, 16].map((m) => ({
      start: 'n0',
      end: '',
      edges: net(
        Array.from({ length: 3 * m }, (_, i) => [
          `n${i % m}`,
          `n${(i + 1 + ((i * 7) % (m - 1))) % m}`,
          i + 1,
        ]),
      ),
    })),
    { edges: big(0), start: 'n0', end: 'n59' },
    { edges: big(1), directed: true, start: 'n0', end: '' },
    { edges: big(0), task: 'tree' },
    { edges: big(2), task: 'tree', directed: true, root: 'n0' },
    { edges: big(0), task: 'flow', start: 'n0', end: 'n59' },
    { edges: big(2), task: 'flow', directed: true, start: 'n0', end: 'n59' },
    {
      edges: big(0)
        .slice(0, 29)
        .concat(
          big(0)
            .filter((e) => +e.from.slice(1) < 30 && +e.to.slice(1) < 30)
            .slice(29, 70),
        ),
      start: 'n0',
      end: '',
    },
  ],
  examples: [
    {
      title: 'Quickest drive across town',
      inputs: { edges: town, start: 'Depot', end: 'Campus' },
      outputs: {
        total: 23,
        hops: 4,
        optimal: true,
        route: ['Depot', 'Harbor', 'Airport', 'Station', 'Campus'],
      },
    },
    {
      title: 'Cheapest cabling for the same town',
      inputs: { task: 'tree', edges: town },
      outputs: { total: 36, optimal: true },
    },
    {
      title: 'Maximum flow in a textbook network',
      inputs: { task: 'flow', edges: pipes, directed: true, start: 's', end: 't' },
      outputs: {
        total: 23,
        cut: [
          { from: 'v1', to: 'v3', capacity: 12 },
          { from: 'v4', to: 'v3', capacity: 7 },
          { from: 'v4', to: 't', capacity: 4 },
        ],
      },
    },
    {
      title: 'Transfer discounts as negative costs',
      inputs: {
        directed: true,
        edges: net([
          ['Home', 'Rail', 8],
          ['Home', 'Bus', 5],
          ['Home', 'Bike', 3],
          ['Bus', 'Rail', -2],
          ['Bike', 'Bus', 1],
          ['Rail', 'Ferry', 4],
          ['Bus', 'Ferry', 6],
          ['Ferry', 'Island', 7],
          ['Rail', 'Island', 12],
        ]),
      },
      outputs: {
        total: 13,
        route: ['Home', 'Bike', 'Bus', 'Rail', 'Ferry', 'Island'],
        distances: [
          { node: 'Home', cost: 0 },
          { node: 'Rail', cost: 2 },
          { node: 'Bike', cost: 3 },
          { node: 'Bus', cost: 4 },
          { node: 'Ferry', cost: 6 },
          { node: 'Island', cost: 13 },
        ],
      },
    },
    {
      title: 'One-way broadcast tree',
      inputs: {
        task: 'tree',
        directed: true,
        root: 'Hub',
        edges: net([
          ['Hub', 'North', 10],
          ['Hub', 'South', 12],
          ['Hub', 'East', 30],
          ['North', 'South', 3],
          ['South', 'North', 1],
          ['South', 'East', 8],
          ['East', 'West', 5],
          ['West', 'East', 2],
          ['North', 'West', 9],
        ]),
      },
      outputs: { total: 24 },
    },
    {
      title: 'Two-way flow across town',
      inputs: { task: 'flow', edges: town, start: 'Depot', end: 'Campus' },
      outputs: { total: 11 },
    },
  ],
  refusals: [
    {
      inputs: {
        directed: true,
        edges: net([
          ['a', 'b', 1],
          ['b', 'c', -3],
          ['c', 'b', 1],
        ]),
      },
      message: 'negative total cost',
    },
    {
      inputs: {
        edges: net([
          ['a', 'b', 1],
          ['c', 'd', 1],
        ]),
        end: 'd',
      },
      message: 'no route',
    },
  ],
});
