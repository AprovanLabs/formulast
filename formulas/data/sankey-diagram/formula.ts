import { check, defineFormula, f, refuse, sum } from 'formulast';
import { cycles, type Link, sankey } from 'formulast/lib/layout';
import {
  bounded,
  clip,
  esc,
  fit,
  HALO,
  headroom,
  ink,
  MUTED,
  n,
  near,
  rect,
  short,
  svg,
  svgOk,
  svgOutput,
  tipped,
  titleInput,
  widthOf,
} from '../_shared/w3-charts-svg';

const MOST = 120;
const NODES = 80;
const ROLES = { source: 'Source', through: 'Pass-through', sink: 'End' };

/** The shortest way round from the target of a link back to its source. */
function loop(links: Link[], back: Link): string[] {
  const prev = new Map<string, string>([[back.to, '']]);
  const queue = [back.to];
  for (let i = 0; i < queue.length && !prev.has(back.from); i++)
    for (const l of links)
      if (l.from === queue[i] && !prev.has(l.to)) {
        prev.set(l.to, l.from);
        queue.push(l.to);
      }
  const path = [back.from];
  while (path[0] !== back.to) path.unshift(prev.get(path[0])!);
  return [...path, back.to];
}

function draw(links: Link[], count: number, title: string | null) {
  const [W, node, M] = [800, 14, 16];
  const top = headroom(title) + 16;
  const H = Math.max(360, Math.min(1000, 120 + count * 26));
  const g = sankey(links, W - 2 * M, H, { node, gap: 16 });
  const last = Math.max(...g.nodes.map((v) => v.layer));
  const color = new Map(g.nodes.map((v, i) => [v.name, ink(i)]));
  const span = (W - 2 * M) / last;
  const room = Math.max(50, span * (last > 1 ? 0.85 : 0.45) - node - 12);
  const labels: string[] = [];
  const taken: [number, number, number][] = [];
  for (const v of [...g.nodes].sort((a, b) => b.value - a.value)) {
    const y = v.y + v.h / 2;
    const amount = short(v.value);
    const aw = widthOf(amount) + 6;
    const withAmount = room - aw > 40;
    const name = fit(v.name, withAmount ? room - aw : room, 13);
    const w = widthOf(name, 13) + (withAmount ? aw : 0);
    const end = v.layer === last;
    const x = end ? v.x - 6 : v.x + node + 6;
    const x0 = end ? x - w : x;
    if (taken.some(([a, b, t]) => Math.abs(t - y) < 14 && x0 < b + 6 && a < x0 + w + 6)) continue;
    taken.push([x0, x0 + w, y]);
    labels.push(
      `<text x="${n(x)}" y="${n(y + 4)}"${end ? ' text-anchor="end"' : ''} font-size="13" ${HALO}>${esc(name)}${withAmount ? `<tspan fill="${MUTED}"> ${esc(amount)}</tspan>` : ''}</text>`,
    );
  }
  return bounded((tip) =>
    svg(
      W,
      top + H + 16,
      [
        `<g transform="translate(${M} ${top})">`,
        ...g.links.map((l) => {
          const [x0, x1] = [n(l.source.x + node), n(l.target.x)];
          const m = n((l.source.x + node + l.target.x) / 2);
          const h = Math.max(1, l.h);
          const [a, b, c, d] = [n(l.y0), n(l.y1), n(l.y1 + h), n(l.y0 + h)];
          return tipped(
            `<path d="M${x0} ${a}C${m} ${a} ${m} ${b} ${x1} ${b}V${c}C${m} ${c} ${m} ${d} ${x0} ${d}Z" fill="${color.get(l.from)}" fill-opacity="0.32"/>`,
            tip(`${l.from} → ${l.to}: ${short(l.value)}`),
          );
        }),
        ...g.nodes.map((v) =>
          tipped(
            rect(v.x, v.y, node, Math.max(1.5, v.h), color.get(v.name)!, 'rx="2"'),
            tip(`${v.name}: ${short(v.value)}`),
          ),
        ),
        ...labels,
        '</g>',
      ],
      title,
      'Sankey diagram',
    ),
  );
}

const flow = (source: string, target: string, amount: number) => ({ source, target, amount });

export default defineFormula({
  title: 'Sankey diagram',
  summary:
    'Draws flows between nodes as a Sankey diagram and totals what enters and leaves each node.',
  about:
    'Enter one row per flow, such as income into a budget and spending out of it, energy through a plant, or visitors between pages. Band widths are proportional to amounts. Rows with the same source and target are added together, names must match exactly, including case, and zero flows are skipped. Each node sits one column after its latest source, and nodes with no outflow line up on the right. Total flow counts everything that enters the system: all outflow from sources plus any outflow from a middle node beyond what it receives. Imbalance is the sum of the gaps between inflow and outflow at middle nodes. Flows that return to an earlier node are refused, so give the later stage its own name.',
  tags: [
    'sankey',
    'flow diagram',
    'alluvial diagram',
    'energy flow',
    'budget flow',
    'where does my money go',
    'how to make a sankey chart',
    'flow chart',
  ],
  equation:
    'node size = max(inflow, outflow)\ntotal flow = Σ max(0, outflow − inflow)\nimbalance = Σ |inflow − outflow| over middle nodes',
  sources: [
    {
      title: 'Riehmann, Hanfler, Froehlich: Interactive Sankey diagrams (IEEE InfoVis 2005)',
      url: 'https://doi.org/10.1109/INFVIS.2005.1532152',
    },
  ],
  inputs: {
    flows: f.table({
      label: 'Flows',
      min: 1,
      max: MOST,
      columns: {
        source: f.text({ label: 'From', maxLength: 60 }),
        target: f.text({ label: 'To', maxLength: 60 }),
        amount: f.number({ label: 'Amount', min: 0, max: 1e15 }),
      },
    }),
    title: titleInput(),
  },
  outputs: {
    total: f.number({ label: 'Total flow' }),
    largest: f.text({ label: 'Largest flow' }),
    largestAmount: f.number({ label: 'Largest amount' }),
    nodeCount: f.integer({ label: 'Nodes' }),
    stages: f.integer({ label: 'Columns' }),
    imbalance: f.number({ label: 'Imbalance at middle nodes' }),
    links: f.table({
      label: 'Flows with shares',
      columns: {
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
        value: f.number({ label: 'Amount' }),
        ofSource: f.percent({ label: 'Of source', decimals: 1 }),
        ofTarget: f.percent({ label: 'Of target', decimals: 1 }),
      },
    }),
    nodes: f.table({
      label: 'Node totals',
      columns: {
        node: f.text({ label: 'Node' }),
        role: f.choice({ label: 'Role', options: ROLES }),
        column: f.integer({ label: 'Column' }),
        inflow: f.number({ label: 'Inflow' }),
        outflow: f.number({ label: 'Outflow' }),
        net: f.number({ label: 'In − out' }),
      },
    }),
    svg: svgOutput(),
  },
  chart: { type: 'flow', table: 'links', from: 'from', to: 'to', value: 'value' },
  compute: ({ flows, title }) => {
    const merged = new Map<string, Link>();
    const into = new Map<string, number>();
    const outOf = new Map<string, number>();
    flows.forEach((r, i) => {
      const [from, to] = [r.source.trim(), r.target.trim()];
      check(from && to, `Row ${i + 1} needs both a source and a target.`, 'flows');
      check(
        from !== to,
        `Row ${i + 1} flows from "${from}" back to itself. A Sankey diagram can't show cycles.`,
        'flows',
      );
      check(
        r.amount === 0 || r.amount >= 1e-12,
        `Row ${i + 1} has an amount too small to draw.`,
        'flows',
      );
      const k = JSON.stringify([from, to]);
      const had = merged.get(k);
      if (had) had.value += r.amount;
      else merged.set(k, { from, to, value: r.amount });
    });
    const links = [...merged.values()].filter((l) => l.value > 0);
    check(links.length, 'Give at least one flow an amount above zero.', 'flows');
    const back = cycles(links);
    if (back.length) {
      const path = loop(links, links[back[0]]).map((p) => clip(p, 30));
      const shown = path.length > 8 ? [...path.slice(0, 6), '…', path[path.length - 1]] : path;
      refuse(
        `These flows form a cycle: ${shown.join(' → ')}. A Sankey diagram needs one-way flows, so remove that flow or rename the later node.`,
        'flows',
      );
    }
    const names: string[] = [];
    for (const l of links) {
      for (const k of [l.from, l.to])
        if (!into.has(k)) {
          names.push(k);
          into.set(k, 0);
          outOf.set(k, 0);
        }
      outOf.set(l.from, outOf.get(l.from)! + l.value);
      into.set(l.to, into.get(l.to)! + l.value);
    }
    check(names.length <= NODES, `Use at most ${NODES} different nodes.`, 'flows');
    const layer = new Map(sankey(links, 100, 100).nodes.map((v) => [v.name, v.layer + 1]));
    const nodes = names
      .map((node) => {
        const [inflow, outflow] = [into.get(node)!, outOf.get(node)!];
        const role: keyof typeof ROLES = !inflow ? 'source' : !outflow ? 'sink' : 'through';
        const net = near(inflow, outflow) ? 0 : inflow - outflow;
        return { node, role, column: layer.get(node)!, inflow, outflow, net };
      })
      .sort((a, b) => a.column - b.column);
    const big = links.reduce((a, b) => (b.value > a.value ? b : a));
    return {
      total: sum(nodes.map((v) => Math.max(0, -v.net))),
      largest: `${big.from} → ${big.to}`,
      largestAmount: big.value,
      nodeCount: nodes.length,
      stages: Math.max(...nodes.map((v) => v.column)),
      imbalance: sum(nodes.map((v) => (v.role === 'through' ? Math.abs(v.net) : 0))),
      links: links.map((l) => ({
        ...l,
        ofSource: (100 * l.value) / outOf.get(l.from)!,
        ofTarget: (100 * l.value) / into.get(l.to)!,
      })),
      nodes,
      svg: draw(links, nodes.length, title),
    };
  },
  checks: {
    'Inflow equals outflow overall': (o) =>
      near(sum(o.nodes.map((v) => v.inflow)), sum(o.nodes.map((v) => v.outflow))),
    'Flows run left to right': (o) => {
      const at = new Map(o.nodes.map((v) => [v.node, v.column]));
      return o.links.every((l) => at.get(l.from)! < at.get(l.to)!);
    },
    'SVG fits': (o) => svgOk(o.svg),
  },
  probes: [
    {
      flows: Array.from({ length: MOST }, (_, i) =>
        flow(`Node <${i % 20}> & "x"`, `Node <${20 + ((i * 7 + (i % 20)) % 60)}> & "x"`, i + 1),
      ),
      title: 'Worst case',
    },
    { flows: Array.from({ length: 79 }, (_, i) => flow(`N${i}`, `N${i + 1}`, 5)) },
  ],
  examples: [
    {
      title: 'Monthly household budget',
      inputs: {
        flows: [
          flow('Salary', 'Budget', 5200),
          flow('Freelance', 'Budget', 800),
          flow('Budget', 'Housing', 2100),
          flow('Budget', 'Living', 2400),
          flow('Budget', 'Saving', 1500),
          flow('Housing', 'Rent', 1850),
          flow('Housing', 'Utilities', 250),
          flow('Living', 'Groceries', 1500),
          flow('Living', 'Transport', 900),
          flow('Saving', 'Retirement', 1000),
          flow('Saving', 'Emergency fund', 500),
        ],
        title: 'Where the monthly budget goes',
      },
      outputs: {
        total: 6000,
        largest: 'Salary → Budget',
        largestAmount: 5200,
        nodeCount: 12,
        stages: 4,
        imbalance: 0,
      },
    },
    {
      title: 'Power plant with losses',
      inputs: {
        flows: [
          flow('Fuel', 'Boiler', 100),
          flow('Boiler', 'Turbine', 85),
          flow('Boiler', 'Losses', 15),
          flow('Turbine', 'Generator', 40),
          flow('Turbine', 'Losses', 45),
          flow('Generator', 'Grid', 38),
          flow('Generator', 'Losses', 2),
        ],
      },
      outputs: {
        total: 100,
        nodeCount: 6,
        stages: 5,
        nodes: [
          { node: 'Fuel', role: 'source', column: 1, outflow: 100 },
          { node: 'Boiler', role: 'through', column: 2, inflow: 100, outflow: 100 },
          { node: 'Turbine', column: 3, inflow: 85 },
          { node: 'Generator', column: 4, inflow: 40 },
          { node: 'Losses', role: 'sink', column: 5, inflow: 62 },
          { node: 'Grid', column: 5, inflow: 38 },
        ],
      },
    },
    {
      title: 'Unbalanced middle node',
      inputs: {
        flows: [
          flow('Ads', 'Site', 300),
          flow('Ads', 'Site', 100),
          flow('Search', 'Site', 600),
          flow('Site', 'Signup', 250),
        ],
      },
      outputs: {
        total: 1000,
        imbalance: 750,
        links: [
          { value: 400, ofSource: 100, ofTarget: 40 },
          { value: 600, ofTarget: 60 },
          { value: 250, ofSource: 100 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { flows: [flow('A', 'B', 5), flow('B', 'C', 3), flow('C', 'A', 1)] },
      message: 'cycle: A → B → C → A',
    },
    { inputs: { flows: [flow('A', 'A', 5)] }, message: 'back to itself' },
  ],
});
