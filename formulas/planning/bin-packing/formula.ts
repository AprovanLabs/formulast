import { check, defineFormula, f, formatNumber, plural, seeded } from 'formulast';
import { fixed, uniqueNames } from '../_shared/w2-solvers-common';
import { pack } from './pack';
import { picture } from './picture';

const MOST = 150;
const BIG = 1e9;

type Row = { name: string; size: number; quantity?: number };
const rows = (list: [string, number, number?][]): Row[] =>
  list.map(([name, size, quantity]) => ({ name, size, quantity: quantity ?? 1 }));
const sizes = (xs: number[]) => xs.map((x, i) => ({ name: `Item ${i + 1}`, size: x }));

function hard(kind: number) {
  const r = seeded(kind + 11);
  if (kind === 0) return sizes(Array.from({ length: MOST }, () => 20 + Math.floor(r() * 81)));
  if (kind === 1) {
    // Triplets that each fill a bin exactly.
    const out: number[] = [];
    for (let i = 0; i < MOST / 3; i++) {
      const a = 380 + Math.floor(r() * 110);
      const b = 250 + Math.floor(r() * ((1000 - a) / 2 - 250));
      out.push(a / 10, b / 10, (1000 - a - b) / 10);
    }
    return sizes(out);
  }
  return sizes(Array.from({ length: MOST }, () => Math.round((15 + r() * 30) * 100) / 100));
}

const clip = (t: string, most: number) => (t.length > most ? `${t.slice(0, most - 1)}…` : t);

export default defineFormula({
  title: 'Bin packing',
  summary: 'Packs items of different weights or sizes into the fewest bins of equal capacity.',
  about:
    'Use this to split cargo across trucks, files across disks, guests across boats, or jobs across servers. Every bin has the same capacity in one measure, such as kilograms, gigabytes, or hours, and each item goes whole into one bin. You can also cap the number of items per bin. The solver starts with a largest-first packing and then searches for a smaller one. The lower bound is a number of bins that no packing can go below. When the search reaches its limit before closing the gap, the result says how many bins might still be saved. Shapes and dimensions are ignored; only the single size counts.',
  tags: [
    'bin packing',
    'first fit decreasing',
    'load planning',
    'container loading',
    'how many bins do i need',
    'how many trucks needed',
    'split items into groups',
    'optimization',
  ],
  equation:
    'minimize the number of bins used\nΣ size in each bin ≤ capacity\nlower bound ≥ ⌈Σ size / capacity⌉',
  sources: [
    {
      title:
        'Martello and Toth, Knapsack Problems: Algorithms and Computer Implementations (Wiley, 1990), ch. 8',
    },
    {
      title:
        'Gupta and Ho, A new heuristic algorithm for the one-dimensional bin-packing problem (1999)',
      url: 'https://doi.org/10.1080/095372899232993',
    },
    {
      title:
        'Martello and Toth, Lower bounds and reduction procedures for the bin packing problem (1990)',
      url: 'https://doi.org/10.1016/0166-218X(90)90094-S',
    },
  ],
  inputs: {
    capacity: f.number({ label: 'Bin capacity', min: 1e-6, max: BIG }),
    maxPerBin: f.optional(
      f.integer({
        label: 'Most items per bin',
        help: 'Leave empty for no limit.',
        min: 1,
        max: MOST,
      }),
    ),
    items: f.table({
      label: 'Items',
      help: `Up to ${MOST} items, counting quantities.`,
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Item', maxLength: 60 }),
        size: f.number({ label: 'Size', min: 1e-6, max: BIG }),
        quantity: f.integer({ label: 'Quantity', min: 1, max: MOST, default: 1 }),
      },
    }),
  },
  outputs: {
    binCount: f.integer({ label: 'Bins needed' }),
    lowerBound: f.integer({ label: 'Lower bound' }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    verdict: f.text({ label: 'Optimality', maxLength: 300 }),
    totalSize: f.number({ label: 'Total size' }),
    utilization: f.percent({ label: 'Average fill', decimals: 1 }),
    bins: f.table({
      label: 'Bins',
      columns: {
        bin: f.integer({ label: 'Bin' }),
        contents: f.text({ label: 'Contents', maxLength: 10000 }),
        load: f.number({ label: 'Load' }),
        free: f.number({ label: 'Free' }),
        fill: f.percent({ label: 'Fill', decimals: 1 }),
      },
    }),
    picture: f.code({ label: 'How each bin is filled', syntax: 'svg', maxLength: 50000 }),
    placement: f.hidden(
      f.table({
        label: 'Placement of each item',
        columns: {
          bin: f.integer({ label: 'Bin' }),
          name: f.text({ label: 'Item' }),
          size: f.number({ label: 'Size' }),
        },
      }),
    ),
  },
  compute: ({ capacity, items, maxPerBin }) => {
    const names = uniqueNames(
      items.map((i) => i.name),
      'item',
      'items',
    );
    const n = items.reduce((t, i) => t + i.quantity, 0);
    check(n <= MOST, `That is ${n} items in all. Pack at most ${MOST} at a time.`, 'items');
    const unit = fixed([capacity, ...items.flatMap((i) => Array(i.quantity).fill(i.size))]);
    const c = unit.to(capacity);
    const all: { row: number; w: number }[] = [];
    items.forEach((it, row) => {
      const w = unit.to(it.size);
      check(
        w <= c,
        `"${names[row]}" is ${formatNumber(it.size)}, larger than one bin. Raise the capacity or remove it.`,
        'items',
      );
      for (let q = 0; q < it.quantity; q++) all.push({ row, w });
    });
    all.sort((a, b) => b.w - a.w || a.row - b.row);
    const got = pack(
      all.map((a) => a.w),
      c,
      Math.min(n, maxPerBin ?? n),
    );
    const loadOf = (b: number[]) => b.reduce((t, i) => t + all[i].w, 0);
    const order = got.bins.slice().sort((a, b) => loadOf(b) - loadOf(a) || a[0] - b[0]);

    let total = 0;
    const placement = [];
    const drawing: { name: string; share: number }[][] = [];
    const bins = [];
    for (let k = 0; k < order.length; k++) {
      let at = 0;
      const tally = new Map<number, number>();
      const parts = [];
      for (const i of order[k]) {
        const { row, w } = all[i];
        tally.set(row, (tally.get(row) ?? 0) + 1);
        placement.push({ bin: k + 1, name: names[row], size: items[row].size });
        parts.push({ name: names[row], share: w / c });
        at += w;
      }
      drawing.push(parts);
      total += at;
      const contents = [...tally].map(([row, q]) => (q > 1 ? `${names[row]} ×${q}` : names[row]));
      bins.push({
        bin: k + 1,
        contents: clip(contents.join(', '), 10000),
        load: unit.from(at),
        free: unit.from(c - at),
        fill: (100 * at) / c,
      });
    }
    const used = bins.length;
    const gap = used - got.bound;
    return {
      binCount: used,
      lowerBound: got.bound,
      optimal: got.optimal,
      verdict: got.optimal
        ? `Proven optimal: no packing uses fewer than ${plural(used, 'bin')}.`
        : `Not proven optimal. The search stopped at its limit; the best possible packing uses between ${got.bound} and ${used} bins, so at most ${plural(gap, 'bin')} could be saved.`,
      totalSize: unit.from(total),
      utilization: (100 * total) / (used * c),
      bins,
      picture: picture(drawing),
      placement,
    };
  },
  checks: {
    'Every item is packed once': (o, i) => {
      const want = new Map(i.items.map((x) => [x.name.trim(), x.quantity]));
      for (const p of o.placement) want.set(p.name, (want.get(p.name) ?? 0) - 1);
      return [...want.values()].every((q) => q === 0);
    },
    'No bin is over capacity': (o, i) =>
      o.bins.every((b) => b.load <= i.capacity * (1 + 1e-9) && b.free >= 0),
    'Item limit holds': (o, i) => {
      if (i.maxPerBin === null) return true;
      const per = new Map<number, number>();
      for (const p of o.placement) per.set(p.bin, (per.get(p.bin) ?? 0) + 1);
      return [...per.values()].every((q) => q <= i.maxPerBin!);
    },
    'Bound agrees with the verdict': (o, i) =>
      o.lowerBound <= o.binCount &&
      o.lowerBound >= Math.ceil(o.totalSize / i.capacity - 1e-6) &&
      o.optimal === (o.lowerBound === o.binCount) &&
      o.bins.length === o.binCount,
  },
  probes: [
    { capacity: 150, items: hard(0) },
    { capacity: 100, items: hard(1) },
    { capacity: 100, items: hard(2) },
    { capacity: 120, items: hard(2), maxPerBin: 4 },
    { capacity: 1000, items: hard(2) },
  ],
  examples: [
    {
      title: 'Pallets across 1,000 kg vans',
      inputs: {
        capacity: 1000,
        items: rows([
          ['Tiles', 420],
          ['Cement', 380],
          ['Timber', 350],
          ['Bricks', 310],
          ['Paint', 260],
          ['Doors', 240, 3],
          ['Fixtures', 180, 3],
          ['Tools', 150, 3],
        ]),
      },
      outputs: { binCount: 4, lowerBound: 4, optimal: true, totalSize: 3430, utilization: 85.75 },
    },
    {
      title: 'Where largest-first needs one bin too many',
      inputs: { capacity: 10, items: sizes([8, 5, 4, 4, 3, 2, 2, 2]) },
      outputs: { binCount: 3, lowerBound: 3, optimal: true, utilization: 100 },
    },
    {
      title: 'Boat trips, at most three guests',
      inputs: {
        capacity: 450,
        maxPerBin: 3,
        items: rows([
          ['Guest 1', 92.5],
          ['Guest 2', 88],
          ['Guest 3', 104],
          ['Guest 4', 76.5],
          ['Guest 5', 65],
          ['Guest 6', 110],
          ['Guest 7', 58.5],
          ['Guest 8', 97],
          ['Guest 9', 83],
          ['Guest 10', 71],
        ]),
      },
      outputs: { binCount: 4, lowerBound: 4, optimal: true, totalSize: 845.5 },
    },
    {
      title: 'Items too big to share',
      inputs: { capacity: 12, items: rows([['Crate', 7, 6]]) },
      outputs: { binCount: 6, lowerBound: 6, optimal: true },
    },
  ],
  refusals: [
    { inputs: { capacity: 10, items: rows([['Piano', 12]]) }, message: 'larger than one bin' },
    {
      inputs: {
        capacity: 10,
        items: rows([
          ['A', 1, 100],
          ['B', 1, 100],
        ]),
      },
      message: 'at most',
    },
  ],
});
