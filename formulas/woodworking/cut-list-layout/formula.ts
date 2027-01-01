import { check, defineFormula, f, plural, refuse } from 'formulast';
import { num, panels, svg } from './draw';
import { gridFor } from './grid';
import { type Item, pack1d, pack2d } from './pack';

const MAX_PARTS = 150;
const MAX_ROWS = 60;
interface Sizes {
  stock: string;
  sheetLength: number;
  sheetWidth: number;
  boardLength: number;
  kerf: number;
  trim: number;
  parts: { length: number; width: number | null }[];
}
const gridOf = (i: Sizes) =>
  gridFor(
    i.stock === 'sheets'
      ? [
          i.sheetLength,
          i.sheetWidth,
          i.kerf,
          i.trim,
          ...i.parts.flatMap((p) => [p.length, p.width ?? 0]),
        ]
      : [i.boardLength, i.kerf, i.trim, ...i.parts.map((p) => p.length)],
  );

const inch = (more: { min?: number; max?: number; default?: number } = {}) => ({
  units: { in: { unit: 'in', ...more } },
});
const size = (label: string, mm: number, inches: number, stock: string) =>
  f.number({
    label,
    unit: 'mm',
    min: 10,
    max: 20000,
    default: mm,
    follows: inch({ min: 0.5, max: 1000, default: inches }),
    when: { stock },
  });
const part = (label: string) =>
  f.number({ label, unit: 'mm', min: 1, max: 20000, follows: inch({ min: 0.05, max: 1000 }) });
const out = (label: string) => f.number({ label, unit: 'mm', follows: inch() });
const maybe = (label: string) => f.optional(out(label));
const onBoards = (label: string) => ({ stock: { boards: { label } } });
const sheetNo = () => f.integer({ label: 'Sheet', follows: onBoards('Board') });

const row = (name: string, length: number, width: number | null, quantity: number) =>
  width === null ? { name, length, quantity } : { name, length, width, quantity };

const mix = (n: number, seed: number) => ((n + 1) * (seed * 7919 + 104729) * 2654435761) % 1000;

export default defineFormula({
  title: 'Cut list layout',
  summary:
    'Fits parts onto sheets or boards with kerf and trim, draws the layout, and lists every cut.',
  about:
    'Plans how many sheets or boards a project needs and where each part goes. Every cut runs straight across the piece being cut, so a table saw or track saw can make it. The kerf is left between neighboring parts, and trim is taken off every edge before cutting. Grain runs along the length of the stock and of each part. Waste is everything not in a part, including kerf, trim, and reusable offcuts. "Proven optimal" means no layout can use fewer sheets or boards. Board layouts get a bounded exact search. Sheet layouts try many guillotine packings and are proven only when they reach the lower bound. Positions are measured from the top-left corner of the untrimmed stock. One stock size and up to 150 parts at a time.',
  tags: [
    'cut list optimizer',
    'cutting diagram',
    'plywood layout',
    'sheet cutting',
    'bin packing',
    'lumber cut list',
    'how many sheets of plywood',
    'how many boards do i need',
  ],
  equation:
    'usable = stock − 2 × trim\nparts side by side need Σ sizes + kerf × (n − 1)\nwaste = 1 − parts ÷ (stock × count)',
  sources: [
    {
      title: 'Jylänki, A Thousand Ways to Pack the Bin (2010)',
      url: 'https://github.com/juj/RectangleBinPack',
    },
    {
      title: 'Martello and Toth, Knapsack Problems: Algorithms and Computer Implementations (1990)',
    },
    {
      title:
        'Martello and Vigo, Exact Solution of the Two-Dimensional Finite Bin Packing Problem (1998)',
      url: 'https://doi.org/10.1287/mnsc.44.3.388',
    },
  ],
  inputs: {
    stock: f.choice({
      label: 'Cut from',
      options: { sheets: 'Sheets', boards: 'Boards' },
      default: 'sheets',
    }),
    units: f.choice({
      label: 'Units',
      options: { mm: 'Millimeters', in: 'Inches' },
      default: 'mm',
      help: 'Sizes already typed are not converted.',
    }),
    parts: f.table({
      label: 'Parts',
      min: 1,
      max: MAX_ROWS,
      follows: onBoards('Parts (length only)'),
      help: 'Length runs with the grain. Boards need no width.',
      columns: {
        name: f.text({ label: 'Part', maxLength: 40, default: '' }),
        length: part('Length'),
        width: f.optional(part('Width')),
        quantity: f.integer({ label: 'Qty', min: 1, max: MAX_PARTS, default: 1 }),
      },
    }),
    sheetLength: size('Sheet length', 2440, 96, 'sheets'),
    sheetWidth: size('Sheet width', 1220, 48, 'sheets'),
    boardLength: size('Board length', 2400, 96, 'boards'),
    kerf: f.number({
      label: 'Kerf',
      unit: 'mm',
      min: 0,
      max: 50,
      default: 3,
      help: 'Width of material the blade removes.',
      follows: inch({ max: 2, default: 0.125 }),
    }),
    trim: f.number({
      label: 'Edge trim',
      unit: 'mm',
      min: 0,
      max: 500,
      default: 0,
      help: 'Removed from every edge of a sheet, or both ends of a board, kerf included.',
      follows: inch({ max: 20 }),
    }),
    rotation: f.choice({
      label: 'Rotation',
      options: { free: 'Parts may turn', locked: 'Keep grain aligned' },
      default: 'free',
      when: { stock: 'sheets' },
    }),
    pattern: f.choice({
      label: 'Cut pattern',
      options: { any: 'Fewest sheets', strips: 'Long strips first' },
      default: 'any',
      advanced: true,
      when: { stock: 'sheets' },
      help: 'Long strips first rips the sheet into strips along its length and then crosscuts each one.',
    }),
  },
  outputs: {
    needed: f.integer({ label: 'Sheets needed', follows: onBoards('Boards needed') }),
    waste: f.percent({ label: 'Waste', decimals: 1 }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'Whether it is proven that no layout uses less stock.',
    }),
    lowerBound: f.integer({
      label: 'Lower bound',
      help: 'No layout can use fewer than this.',
    }),
    cutCount: f.integer({ label: 'Cuts' }),
    offcut: f.text({ label: 'Largest offcut' }),
    verdict: f.text({ label: 'How sure' }),
    plan: f.table({
      label: 'Plan',
      max: MAX_PARTS,
      columns: {
        stock: sheetNo(),
        contents: f.text({ label: 'Parts', maxLength: 10000 }),
        used: f.percent({ label: 'Used', decimals: 1 }),
        left: f.text({ label: 'Largest offcut' }),
      },
    }),
    cuts: f.table({
      label: 'Cuts',
      max: 2 * MAX_PARTS,
      columns: {
        stock: sheetNo(),
        step: f.integer({ label: 'Cut' }),
        piece: f.text({ label: 'Piece' }),
        direction: f.text({
          label: 'Direction',
          help: 'A rip runs along the length of the stock and a crosscut across it.',
        }),
        at: f.number({
          label: 'Cut at',
          unit: 'mm',
          follows: inch(),
          help: 'Measured from the left or top edge of the piece to the near side of the blade.',
        }),
        remainder: out('Remainder'),
      },
    }),
    placements: f.table({
      label: 'Placements',
      max: MAX_PARTS,
      columns: {
        stock: sheetNo(),
        part: f.text({ label: 'Part' }),
        x: out('From left'),
        y: maybe('From top'),
        length: out('Length'),
        width: maybe('Width'),
        rotated: f.optional(f.boolean({ label: 'Turned' })),
      },
    }),
    diagram: f.code({ label: 'Diagram', syntax: 'svg', maxLength: 50000 }),
  },
  compute: (i) => {
    const flat = i.stock === 'sheets';
    const { down: q, up, back: u } = gridOf(i);
    const L = up(flat ? i.sheetLength : i.boardLength);
    const W = flat ? up(i.sheetWidth) : 1;
    const K = q(i.kerf);
    const T = q(i.trim);
    const [UL, UW] = [L - 2 * T, flat ? W - 2 * T : 1];
    check(UL > 0 && UW > 0, 'The trim leaves nothing to cut. Reduce the edge trim.', 'trim');
    const dims = (a: number, b: number) => (flat ? `${num(u(a))} × ${num(u(b))}` : num(u(a)));

    const total = i.parts.reduce((t, p) => t + p.quantity, 0);
    check(
      total <= MAX_PARTS,
      `That is ${total} parts. Lay out at most ${MAX_PARTS} at a time.`,
      'parts',
    );

    const names: string[] = [];
    const items: Item[] = [];
    i.parts.forEach((p, r) => {
      const name = p.name.replace(/\s+/g, ' ').trim() || `Part ${r + 1}`;
      names.push(name);
      const a = q(p.length);
      let b = 1;
      let turn = false;
      if (flat) {
        check(p.width !== null, `Give "${name}" a width.`, 'parts');
        b = q(p.width);
        turn = i.rotation === 'free' && a !== b;
      }
      const straight = a <= UL && b <= UW;
      const turned = turn && b <= UL && a <= UW;
      if (!straight && !turned) {
        const hint =
          flat && !turn && b <= UL && a <= UW ? ' Allow it to turn or use larger stock.' : '';
        refuse(
          `"${name}" (${dims(a, b)}) does not fit the usable ${dims(UL, UW)} ${i.units}.${hint}`,
          'parts',
        );
      }
      for (let n = 0; n < p.quantity; n++)
        items.push({ row: r, w: a + K, h: flat ? b + K : 1, turn });
    });

    const res = flat
      ? pack2d(items, UL + K, UW + K, i.pattern === 'strips')
      : pack1d(items, UL + K);
    const n = res.bins.length;
    const whole = L * W;
    const real = (v: number) => Math.max(0, v - K);

    const placements: {
      stock: number;
      part: string;
      x: number;
      y: number | null;
      length: number;
      width: number | null;
      rotated: boolean | null;
    }[] = [];
    const cuts: {
      stock: number;
      step: number;
      piece: string;
      direction: string;
      at: number;
      remainder: number;
    }[] = [];
    let all = 0;
    let best = [0, 0];
    const plan = res.bins.map((bin, k) => {
      const stock = k + 1;
      let used = 0;
      const tally = new Map<string, number>();
      for (const p of bin.parts) {
        const [a, b] = [p.w - K, flat ? p.h - K : 1];
        used += a * b;
        const name = names[p.row];
        const label = p.turned ? `${name} (${dims(b, a)})` : `${name} (${dims(a, b)})`;
        tally.set(label, (tally.get(label) ?? 0) + 1);
        placements.push({
          stock,
          part: name,
          x: u(T + p.x),
          y: flat ? u(T + p.y) : null,
          length: u(a),
          width: flat ? u(b) : null,
          rotated: flat ? p.turned : null,
        });
      }
      all += used;
      bin.cuts.forEach((c, s) => {
        const [pw, ph] = [real(c.w), flat ? real(c.h) : 1];
        const at = c.at - K - (c.across ? c.x : c.y);
        cuts.push({
          stock,
          step: s + 1,
          piece: dims(pw, ph),
          direction: !flat || c.across ? 'Crosscut' : 'Rip',
          at: u(at),
          remainder: u(real((c.across ? pw : ph) - at)),
        });
      });
      let top = [0, 0];
      for (const r of bin.free) {
        const [a, b] = [real(r.w), flat ? real(r.h) : 1];
        if (a * b > top[0] * top[1]) top = [a, b];
      }
      if (top[0] * top[1] > best[0] * best[1]) best = top;
      return {
        stock,
        contents: [...tally].map(([l, c]) => (c > 1 ? `${c} × ${l}` : l)).join(', '),
        used: (100 * used) / whole,
        left: top[0] ? dims(top[0], top[1]) : 'None',
      };
    });

    const noun = flat ? 'sheet' : 'board';
    const verdict = res.proven
      ? `No layout uses fewer than ${plural(n, noun)}.`
      : flat
        ? `Best of many layouts tried. At least ${plural(res.bound, noun)} ${res.bound === 1 ? 'is' : 'are'} needed by area and size.`
        : `Best found within the search limit. At least ${plural(res.bound, noun)} are needed.`;

    return {
      needed: n,
      waste: 100 * (1 - all / (whole * n)),
      optimal: res.proven,
      lowerBound: res.bound,
      cutCount: cuts.length,
      offcut: best[0] ? `${dims(best[0], best[1])} ${i.units}` : 'None',
      verdict,
      plan,
      cuts,
      placements,
      diagram: svg(panels(placements, u(L), flat ? u(W) : null, i.units)),
    };
  },
  checks: {
    'Every part is placed once at its size': (o, i) => {
      const q = gridOf(i).down;
      const flat = i.stock === 'sheets';
      const want = new Map<string, number>();
      i.parts.forEach((p, r) => {
        const name = p.name.replace(/\s+/g, ' ').trim() || `Part ${r + 1}`;
        const k = `${name}|${q(p.length)}|${flat ? q(p.width!) : 0}`;
        want.set(k, (want.get(k) ?? 0) + p.quantity);
      });
      for (const p of o.placements) {
        const [a, b] = [q(p.length), flat ? q(p.width!) : 0];
        const k = p.rotated ? `${p.part}|${b}|${a}` : `${p.part}|${a}|${b}`;
        want.set(k, (want.get(k) ?? 0) - 1);
        if (p.rotated && i.rotation === 'locked') return 'a part turned with grain locked';
      }
      return [...want.values()].every((v) => v === 0);
    },
    'Parts stay inside the trim and a kerf apart': (o, i) => {
      const { down, up } = gridOf(i);
      const q = (v: number | null) => down(v ?? 0);
      const flat = i.stock === 'sheets';
      const [L, W, K, T] = [
        up(flat ? i.sheetLength : i.boardLength),
        up(i.sheetWidth),
        q(i.kerf),
        q(i.trim),
      ];
      const by = new Map<number, number[][]>();
      for (const p of o.placements) {
        const r = [q(p.x), q(p.y), q(p.x) + q(p.length), q(p.y) + (flat ? q(p.width) : 1)];
        if (r[0] < T || r[2] > L - T || (flat && (r[1] < T || r[3] > W - T)))
          return `${p.part} is outside`;
        const others = by.get(p.stock);
        if (others) others.push(r);
        else by.set(p.stock, [r]);
      }
      for (const rs of by.values()) {
        rs.sort((a, b) => a[0] - b[0]);
        for (let a = 0; a < rs.length; a++)
          for (let b = a + 1; b < rs.length && rs[b][0] < rs[a][2] + K; b++)
            if (rs[a][1] < rs[b][3] + K && rs[b][1] < rs[a][3] + K) return 'two parts overlap';
      }
      return by.size === o.needed;
    },
    'Counts agree': (o) =>
      o.plan.length === o.needed && o.cuts.length === o.cutCount && o.lowerBound <= o.needed,
  },
  probes: [
    {
      parts: Array.from({ length: 50 }, (_, k) =>
        row(`P${k}`, 150 + mix(k, 1) * 0.9, 100 + mix(k, 2) * 0.6, 3),
      ),
      trim: 10,
    },
    {
      parts: Array.from({ length: 50 }, (_, k) =>
        row(`A long part name for piece ${k}`, 60 + mix(k, 3) * 0.3, 40 + mix(k, 4) * 0.2, 3),
      ),
      rotation: 'locked' as const,
    },
    {
      parts: Array.from({ length: 50 }, (_, k) =>
        row(`P${k}`, 1300 + mix(k, 5), 700 + mix(k, 6) * 0.5, 3),
      ),
    },
    {
      stock: 'boards' as const,
      parts: Array.from({ length: 50 }, (_, k) => row(`P${k}`, 400 + mix(k, 7), null, 3)),
    },
    {
      stock: 'boards' as const,
      parts: Array.from({ length: 50 }, (_, k) => row(`P${k}`, 600 + mix(k, 8) * 0.4, null, 3)),
    },
    {
      stock: 'boards' as const,
      parts: Array.from({ length: 50 }, (_, k) => row(`P${k}`, 20 + mix(k, 9) * 0.2, null, 3)),
    },
  ],
  examples: [
    {
      title: 'Plywood bookcase',
      inputs: {
        parts: [
          row('Side', 1800, 400, 2),
          row('End panel', 864, 400, 2),
          row('Shelf', 862, 380, 4),
          row('Door', 700, 446, 2),
          row('Plinth', 864, 80, 2),
          row('Divider', 600, 380, 1),
        ],
        trim: 10,
      },
      outputs: { needed: 2, optimal: true, waste: 100 * (1 - 4432080 / 5953600) },
    },
    {
      title: 'Face frame from 8 ft boards',
      inputs: {
        stock: 'boards',
        units: 'in',
        parts: [
          row('Stile', 34.5, null, 4),
          row('Rail', 21, null, 6),
          row('Mullion', 26.5, null, 2),
          row('Toe kick', 45, null, 1),
        ],
        trim: 0.5,
      },
      outputs: { needed: 4, optimal: true, waste: 100 * (1 - 362 / 384) },
    },
    {
      title: 'Four quarters with no kerf',
      inputs: {
        parts: [row('Quarter', 1220, 610, 4)],
        kerf: 0,
      },
      outputs: { needed: 1, waste: 0, optimal: true, cutCount: 3, offcut: 'None' },
    },
    {
      title: 'Grain kept aligned',
      inputs: {
        units: 'in',
        parts: [row('Panel', 40, 30, 3)],
        rotation: 'locked',
      },
      outputs: {
        needed: 2,
        optimal: true,
        placements: [{ rotated: false }, { rotated: false }, { rotated: false }],
      },
    },
    {
      title: 'Same panels free to turn',
      inputs: {
        units: 'in',
        parts: [row('Panel', 40, 30, 3)],
      },
      outputs: {
        needed: 1,
        optimal: true,
        placements: [{ rotated: true }, { rotated: true }, { rotated: true }],
      },
    },
    {
      title: 'Two halves of a board',
      inputs: {
        stock: 'boards',
        parts: [row('Half', 1198.5, null, 2)],
      },
      outputs: {
        needed: 1,
        cuts: [{ at: 1198.5, remainder: 1198.5 }],
        placements: [{ x: 0 }, { x: 1201.5 }],
      },
    },
  ],
  refusals: [
    { inputs: { parts: [row('Huge', 3000, 500, 1)] }, message: 'does not fit' },
    { inputs: { parts: [row('Rail', 500, null, 1)] }, message: 'a width' },
    { inputs: { parts: [row('A', 10, 10, 100), row('B', 10, 10, 100)] }, message: 'at most 150' },
  ],
});
