import { check, defineFormula, f, sum } from 'formulast';
import { squarify } from 'formulast/lib/layout';
import {
  bounded,
  fit,
  headroom,
  ink,
  inkOn,
  legend,
  near,
  rect,
  short,
  svg,
  svgOk,
  svgOutput,
  text,
  tint,
  tipped,
  titleInput,
} from '../_shared/w3-charts-svg';

const MOST = 120;
const [W, H, M] = [800, 500, 16];
const OTHER = 'Ungrouped';

interface Item {
  name: string;
  group: string | null;
  value: number;
  share: number;
  ofGroup: number | null;
  rank: number;
}

const pct = (v: number) => `${v >= 10 ? Math.round(v) : Number(v.toPrecision(2))}%`;

function draw(items: Item[], groups: { group: string; value: number }[], title: string | null) {
  const top = headroom(title) + 16;
  const box = { x: M, y: top, w: W - 2 * M, h: H };
  const nested = groups.length > 0;
  const parts = nested ? groups.map((g) => items.filter((i) => i.group === g.group)) : [items];
  const outer = squarify(
    parts.map((p) => sum(p.map((i) => i.value))),
    box,
  );
  const key = legend(
    groups.slice(0, 16).map((g, i) => [g.group, ink(i)]),
    M,
    top + H + 24,
    W - 2 * M,
  );
  return bounded((tip) => {
    const body: string[] = [];
    parts.forEach((part, g) => {
      const o = outer[g];
      const head = nested && o.h > 70 && o.w > 60 ? 22 : 0;
      const m = nested ? Math.min(2, o.w / 4, o.h / 4) : 0;
      if (head)
        body.push(
          rect(o.x + m, o.y + m, o.w - 2 * m, o.h - 2 * m, tint(ink(g), 0.22)),
          text(o.x + 9, o.y + 18, fit(`${groups[g].group}  ${short(groups[g].value)}`, o.w - 16), {
            bold: true,
          }),
        );
      const inner = squarify(
        part.map((i) => i.value),
        { x: o.x + m, y: o.y + m + head, w: o.w - 2 * m, h: o.h - 2 * m - head },
      );
      body.push('<g stroke="#ffffff" stroke-width="1.5">');
      const labels: string[] = [];
      part.forEach((it, i) => {
        const b = inner[i];
        const c = ink(nested ? g : i);
        const fill = inkOn(c);
        body.push(
          tipped(
            rect(b.x, b.y, b.w, b.h, c),
            tip(
              `${it.group ? `${it.group}, ` : ''}${it.name}: ${short(it.value)} (${pct(it.share)})`,
            ),
          ),
        );
        if (b.w >= 36 && b.h >= 24)
          labels.push(
            text(b.x + 8, b.y + 19, fit(it.name, b.w - 14, 13), { size: 13, fill, bold: true }),
          );
        if (b.w >= 36 && b.h >= 44)
          labels.push(text(b.x + 8, b.y + 36, fit(short(it.value), b.w - 14), { fill }));
        if (b.w >= 48 && b.h >= 62) labels.push(text(b.x + 8, b.y + 52, pct(it.share), { fill }));
      });
      body.push('</g>', ...labels);
    });
    return svg(
      W,
      top + H + 16 + (key.height ? key.height + 8 : 0),
      [...body, ...key.body],
      title,
      'Treemap',
    );
  });
}

const row = (group: string | null, name: string, amount: number) => ({ name, group, amount });

export default defineFormula({
  title: 'Treemap',
  summary:
    'Sizes nested rectangles by value and reports each item’s and group’s share of the total.',
  about:
    'Use a treemap to see how a whole splits into parts, such as spending by department, sales by product line, or disk space by folder. Give each row a name and an amount, and optionally a group to nest items inside larger rectangles. Rows with the same name in the same group are added together, rows without a group gather under "Ungrouped" when others have one, and zero amounts are left out. Rectangles follow the squarified layout, which keeps them close to square. The padding and headings around groups make areas inside different groups only roughly comparable. Ties keep the order entered. Items for 80% counts the fewest items that together reach 80% of the total.',
  tags: [
    'treemap',
    'tree map',
    'share of total',
    'part to whole',
    'breakdown chart',
    'pareto',
    'what takes up the most',
    'how is my budget split',
  ],
  equation:
    'share = amount ÷ total\nshare of group = amount ÷ group total\nconcentration (HHI) = Σ (amount ÷ total)² × 10,000',
  sources: [
    {
      title: 'Bruls, Huizing, van Wijk: Squarified Treemaps (2000)',
      url: 'https://doi.org/10.1007/978-3-7091-6783-0_4',
    },
    {
      title: 'U.S. Department of Justice: Herfindahl-Hirschman Index',
      url: 'https://www.justice.gov/atr/herfindahl-hirschman-index',
    },
  ],
  inputs: {
    rows: f.table({
      label: 'Items',
      min: 1,
      max: MOST,
      columns: {
        name: f.text({ label: 'Name', maxLength: 60 }),
        group: f.optional(f.text({ label: 'Group', maxLength: 60 })),
        amount: f.number({ label: 'Amount', min: 0, max: 1e15 }),
      },
    }),
    title: titleInput(),
  },
  outputs: {
    total: f.number({ label: 'Total' }),
    largest: f.text({ label: 'Largest item' }),
    largestShare: f.percent({ label: 'Largest item’s share', decimals: 1 }),
    largestGroup: f.optional(f.text({ label: 'Largest group' })),
    largestGroupShare: f.optional(f.percent({ label: 'Largest group’s share', decimals: 1 })),
    forEighty: f.integer({ label: 'Items making up 80%' }),
    concentration: f.number({
      label: 'Concentration index (HHI)',
      decimals: 0,
      help: 'Sum of squared percentage shares, from near 0 for many equal items to 10,000 for one.',
    }),
    items: f.table({
      label: 'Item shares',
      columns: {
        name: f.text({ label: 'Item' }),
        group: f.optional(f.text({ label: 'Group' })),
        value: f.number({ label: 'Amount' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        ofGroup: f.optional(f.percent({ label: 'Of group', decimals: 1 })),
        rank: f.integer({ label: 'Rank' }),
      },
    }),
    groups: f.table({
      label: 'Group shares',
      columns: {
        group: f.text({ label: 'Group' }),
        value: f.number({ label: 'Amount' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        count: f.integer({ label: 'Items' }),
      },
    }),
    svg: svgOutput(),
  },
  chart: [
    {
      type: 'treemap',
      table: 'items',
      label: 'name',
      value: 'value',
      group: 'group',
      when: { largestGroup: { not: null } },
    },
    {
      type: 'treemap',
      table: 'items',
      label: 'name',
      value: 'value',
      when: { largestGroup: null },
    },
  ],
  compute: ({ rows, title }) => {
    const nested = rows.some((r) => r.amount > 0 && r.group?.trim());
    const merged = new Map<string, { name: string; group: string | null; value: number }>();
    rows.forEach((r, i) => {
      const name = r.name.trim();
      check(name, `Row ${i + 1} needs a name.`, 'rows');
      check(
        r.amount === 0 || r.amount >= 1e-12,
        `Row ${i + 1} has an amount too small to draw.`,
        'rows',
      );
      if (!r.amount) return;
      const group = nested ? r.group?.trim() || OTHER : null;
      const k = JSON.stringify([group, name]);
      const had = merged.get(k);
      if (had) had.value += r.amount;
      else merged.set(k, { name, group, value: r.amount });
    });
    const ranked = [...merged.values()].sort((a, b) => b.value - a.value);
    check(ranked.length, 'Give at least one item an amount above zero.', 'rows');
    const total = sum(ranked.map((r) => r.value));
    const by = new Map<string, { group: string; value: number; share: number; count: number }>();
    if (nested)
      for (const r of ranked) {
        const g = by.get(r.group!) ?? { group: r.group!, value: 0, share: 0, count: 0 };
        g.value += r.value;
        g.count++;
        by.set(g.group, g);
      }
    const groups = [...by.values()]
      .map((g) => ({ ...g, share: (100 * g.value) / total }))
      .sort((a, b) => b.value - a.value);
    const place = new Map(groups.map((g, i) => [g.group, i]));
    const items: Item[] = ranked.map((r, i) => ({
      ...r,
      share: (100 * r.value) / total,
      ofGroup: nested ? (100 * r.value) / by.get(r.group!)!.value : null,
      rank: i + 1,
    }));
    const top = items[0];
    items.sort(
      (a, b) => (nested ? place.get(a.group!)! - place.get(b.group!)! : 0) || a.rank - b.rank,
    );
    let [acc, k] = [0, 0];
    while (k < ranked.length && acc < 0.8 * total * (1 - 1e-12)) acc += ranked[k++].value;
    return {
      total,
      largest: top.group ? `${top.name} (${top.group})` : top.name,
      largestShare: top.share,
      largestGroup: nested ? groups[0].group : null,
      largestGroupShare: nested ? groups[0].share : null,
      forEighty: k,
      concentration: sum(ranked.map((r) => ((100 * r.value) / total) ** 2)),
      items,
      groups,
      svg: draw(items, groups, title),
    };
  },
  checks: {
    'Shares add to 100%': (o) =>
      near(sum(o.items.map((i) => i.share)), 100) &&
      (!o.groups.length || near(sum(o.groups.map((g) => g.share)), 100)),
    'SVG fits': (o) => svgOk(o.svg),
  },
  probes: [
    {
      rows: Array.from({ length: MOST }, (_, i) =>
        row(`Group & "${i % 20}" <long name>`, `Item & "${i}" <long name here>`, 1000 - i),
      ),
      title: 'Worst case',
    },
    { rows: Array.from({ length: MOST }, (_, i) => row(null, `"&" ${i}`, 10)) },
  ],
  examples: [
    {
      title: 'Department spending',
      inputs: {
        rows: [
          row('Engineering', 'Salaries', 820000),
          row('Engineering', 'Cloud hosting', 240000),
          row('Engineering', 'Software', 90000),
          row('Sales', 'Salaries', 410000),
          row('Sales', 'Commissions', 180000),
          row('Sales', 'Travel', 60000),
          row('Marketing', 'Advertising', 260000),
          row('Marketing', 'Events', 110000),
          row('Marketing', 'Content', 70000),
          row('Operations', 'Office rent', 200000),
          row('Operations', 'Legal', 60000),
        ],
        title: 'Annual spending by department',
      },
      outputs: {
        total: 2500000,
        largest: 'Salaries (Engineering)',
        largestShare: 32.8,
        largestGroup: 'Engineering',
        largestGroupShare: 46,
        forEighty: 6,
        concentration: 1712.64,
        groups: [
          { group: 'Engineering', value: 1150000, share: 46, count: 3 },
          { group: 'Sales', value: 650000, share: 26 },
          { group: 'Marketing', value: 440000, share: 17.6 },
          { group: 'Operations', value: 260000, share: 10.4 },
        ],
      },
    },
    {
      title: 'Flat list from the squarified paper',
      inputs: {
        rows: [6, 6, 4, 3, 2, 2, 1].map((v, i) => row(null, `Item ${i + 1}`, v)),
      },
      outputs: {
        total: 24,
        largest: 'Item 1',
        largestShare: 25,
        largestGroup: null,
        forEighty: 5,
        concentration: 1840.277778,
        groups: [],
      },
    },
    {
      title: 'Repeated and ungrouped rows',
      inputs: {
        rows: [row('Food', 'Fruit', 30), row('Food', 'Fruit', 20), row(null, 'Gifts', 50)],
      },
      outputs: {
        total: 100,
        forEighty: 2,
        concentration: 5000,
        items: [
          { name: 'Fruit', group: 'Food', value: 50, ofGroup: 100, rank: 1 },
          { name: 'Gifts', group: 'Ungrouped', value: 50, rank: 2 },
        ],
      },
    },
  ],
  refusals: [{ inputs: { rows: [row(null, 'Nothing', 0)] }, message: 'above zero' }],
});
