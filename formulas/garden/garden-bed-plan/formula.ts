import { defineFormula, f, formatNumber, plural, refuse, round } from 'formulast';
import { matrix } from 'formulast/lib/csv';
import { FOOT, measure, systemInput, toMetric } from 'formulast/lib/units';
import {
  type Crop,
  catalog,
  MOST_COLS,
  MOST_CUSTOM,
  MOST_ROWS,
  spots,
  squaresFor,
  tally,
  tidyName,
} from './bed';

const esc = (t: string) =>
  t
    // biome-ignore lint/suspicious/noControlCharactersInRegex: XML forbids these characters
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const num = (x: number, places = 1) => formatNumber(round(x, places));
const volume = (label: string, help?: string) => measure(label, 'L', 'ft³', { decimals: 1, help });

const say = (rate: number) => (rate >= 1 ? `${rate} per square` : `1 per ${num(1 / rate)} squares`);

function draw(
  rows: (Crop | null)[][],
  { dots, wide, tallies: list }: ReturnType<typeof tally>,
  size: string,
) {
  const [h, w] = [rows.length, rows[0].length];
  const s = Math.min(72, Math.floor(720 / w));
  const m = 24;
  const per = Math.max(2, Math.floor(Math.max(w * s, 480) / 240));
  const W = Math.max(w * s, per * 240) + 2 * m;
  const top = m + h * s + 36;
  const H = top + Math.ceil(list.length / per) * 24 + m;
  const text = (x: number, y: number, t: string, more = '') =>
    `<text x="${x}" y="${y}" ${more}>${esc(t)}</text>`;
  const fills = new Map<string, string>();
  const marks = new Map<string, string>();
  let labels = '';
  rows.forEach((r, i) => {
    r.forEach((c, j) => {
      if (!c) return;
      const [x, y] = [m + j * s, m + i * s];
      fills.set(c.color, `${fills.get(c.color) ?? ''}M${x} ${y}h${s}v${s}h-${s}z`);
      const n = Math.min(dots[i][j], 16);
      const d = spots(n)
        .map(([a, b]) => `M${Math.round(x + a * s)} ${Math.round(y + b * s)}h0`)
        .join('');
      const k = `${c.color}|${n}`;
      if (d) marks.set(k, (marks.get(k) ?? '') + d);
      labels += text(x + 3, y + 11, c.mark);
    });
  });
  let body = `<rect x="${m}" y="${m}" width="${w * s}" height="${h * s}" fill="#f6f3ea"/>`;
  for (const [c, d] of fills) body += `<path d="${d}" fill="${c}" fill-opacity="0.3"/>`;
  for (const [k, d] of marks) {
    const [c, n] = k.split('|');
    const side = Math.ceil(Math.sqrt(+n));
    body += `<path d="${d}" stroke="${c}" stroke-width="${Math.round((s / side) * 0.6)}" stroke-linecap="round"/>`;
  }
  let lines = '';
  for (let j = 1; j < w; j++) lines += `M${m + j * s} ${m}v${h * s}`;
  for (let i = 1; i < h; i++) lines += `M${m} ${m + i * s}h${w * s}`;
  if (lines) body += `<path d="${lines}" stroke="#ffffff" stroke-width="2"/>`;
  for (const q of wide)
    body += `<circle cx="${Math.round(m + q.x * s)}" cy="${Math.round(m + q.y * s)}" r="${Math.round(s * 0.45)}" fill="${q.crop.color}"/>`;
  body += `<rect x="${m}" y="${m}" width="${w * s}" height="${h * s}" fill="none" stroke="#7d5a4f" stroke-width="6"/>`;
  body += `<g font-size="10" font-weight="bold" fill="#141a33" stroke="#ffffff" stroke-width="3" paint-order="stroke">${labels}</g>`;
  body += `<g font-size="13" fill="#141a33">${text(m, top - 12, size, 'font-weight="bold"')}`;
  list.forEach((t, n) => {
    const [x, y] = [m + (n % per) * 240, top + Math.floor(n / per) * 24];
    const name = t.crop.name.length > 18 ? `${t.crop.name.slice(0, 17)}…` : t.crop.name;
    body += `<rect x="${x}" y="${y}" width="14" height="14" fill="${t.crop.color}"/>`;
    body += text(x + 20, y + 12, `${t.crop.mark} ${name}: ${t.plants}`);
  });
  body += '</g>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="sans-serif"><title>Garden bed plan</title><rect width="${W}" height="${H}" fill="#ffffff"/>${body}</svg>`;
}

const NAMES: Record<string, string> = {
  T: 'Tomato',
  B: 'Basil',
  P: 'Pepper',
  M: 'Marigold',
  C: 'Carrot',
  L: 'Lettuce',
  N: 'Bush bean',
  S: 'Squash',
  U: 'Cucumber',
  O: 'Onion',
  R: 'Radish',
  W: 'Watermelon',
  E: 'Eggplant',
};
const bed = (...lines: string[]) =>
  matrix<string | null>(lines.map((l) => [...l].map((c) => NAMES[c] ?? null)));

export default defineFormula({
  title: 'Garden bed plan',
  summary: 'Plans a square-foot garden bed on a grid and counts the plants of each crop.',
  about:
    'Each cell of the grid is one square foot, about 30 cm on a side, planted with one crop. Common vegetables, herbs, and flowers are recognized by name. Add your own crops, or change a built-in one, in the crop list. From a seed packet spacing, plants per square is 12 inches divided by the spacing, rounded down and squared, so 3 inches gives 16. Guides differ for some crops; this plan uses 9 onions and 4 parsley per square. Cucumbers and tomatoes assume staked or trellised plants. Squash and melons need two squares per plant, and crops that span several squares are counted only within squares joined edge to edge. Soil mix is the whole bed area times the depth, and compost is a third of it, as in the classic mix. Beds wider than 4 feet are hard to reach from the sides.',
  tags: [
    'square foot gardening',
    'garden planner',
    'raised bed',
    'vegetable garden layout',
    'planting plan',
    'plant spacing',
    'how many plants per square foot',
    'what to plant in a raised bed',
  ],
  equation:
    'plants per square = floor(12 in ÷ spacing)²\nspacing over 12 in: plants per square = (12 in ÷ spacing)²\nplants = floor(squares × plants per square)',
  sources: [
    {
      title: 'UC Master Gardeners of Tulare-Kings: How to square foot garden',
      url: 'https://www.ucanr.edu/sites/default/files/2022-03/365338.pdf',
    },
    {
      title: 'SDSU Extension: Square-Foot Garden Sample Planting Layout',
      url: 'https://extension.sdstate.edu/sites/default/files/2026-03/P-00379-v2.pdf',
    },
  ],
  layout: 'canvas',
  inputs: {
    units: systemInput('us'),
    bed: f.grid({
      label: 'Bed grid',
      help: 'One crop name per square foot, such as Tomato or Carrot. Leave squares empty to keep them open.',
      of: f.optional(f.text({ label: 'Crop', maxLength: 30 })),
      min: 1,
      max: MOST_ROWS,
      minColumns: 1,
      maxColumns: MOST_COLS,
    }),
    crops: f.table({
      label: 'Your crops and targets',
      help: 'Optional. Add crops, override built-in spacing, or set how many plants you want.',
      max: MOST_CUSTOM,
      default: [],
      columns: {
        crop: f.text({ label: 'Crop', maxLength: 30 }),
        perSquare: f.optional(
          f.number({
            label: 'Plants per square',
            min: 0.1,
            max: 64,
            help: 'Use 0.5 for one plant per two squares. Takes priority over spacing.',
          }),
        ),
        spacing: f.optional(
          measure('Spacing', 'cm', 'in', {
            min: 3.81,
            max: 90,
            us: { min: 1.5, max: 36 },
            help: 'The "thin to" distance on the seed packet.',
          }),
        ),
        target: f.optional(f.integer({ label: 'Plants wanted', min: 1, max: 5000 })),
      },
    }),
    depth: measure('Soil depth', 'cm', 'in', {
      min: 5,
      max: 90,
      default: 20,
      us: { min: 2, max: 36, default: 8 },
      help: 'Most plants need 6 to 8 inches of mix.',
    }),
  },
  outputs: {
    plants: f.integer({ label: 'Plants in the bed' }),
    planted: f.integer({ label: 'Squares planted' }),
    empty: f.integer({ label: 'Empty squares' }),
    used: f.percent({ label: 'Bed used', decimals: 0 }),
    kinds: f.integer({ label: 'Different crops' }),
    size: f.text({ label: 'Bed size' }),
    soil: volume('Soil mix'),
    compost: volume('Compost in the mix', 'One third of the soil mix.'),
    advice: f.optional(f.text({ label: 'Notes' })),
    plan: f.table({
      label: 'Plants by crop',
      columns: {
        crop: f.text({ label: 'Crop' }),
        squares: f.integer({ label: 'Squares' }),
        perSquare: f.number({ label: 'Per square' }),
        plants: f.integer({ label: 'Plants' }),
        share: f.percent({ label: 'Share of bed', decimals: 0 }),
        target: f.optional(f.integer({ label: 'Wanted' })),
        more: f.optional(
          f.integer({
            label: 'Squares to add',
            help: 'Squares still needed to reach the number wanted. Negative means spare squares.',
          }),
        ),
      },
    }),
    density: f.hidden(
      f.grid({
        label: 'Plants per square',
        help: 'The planting rate of the crop in each square.',
        max: MOST_ROWS,
        maxColumns: MOST_COLS,
      }),
    ),
    svg: f.code({ label: 'Drawing', syntax: 'svg', maxLength: 50000 }),
  },
  compute: ({ bed, crops, units, depth }) => {
    const us = units === 'us';
    const book = catalog(
      crops.map((c) => ({
        ...c,
        spacing: c.spacing === null ? null : us ? c.spacing : c.spacing / 2.54,
      })),
    );
    if (book.problem) refuse(book.problem, 'crops');
    const rows = bed.rows.map((r, i) =>
      r.map((v, j) => {
        const name = tidyName(v ?? '');
        if (!name) return null;
        const c = book.find(name);
        if (!c)
          refuse(
            `"${name}" in row ${i + 1}, column ${j + 1} is not a known crop. Add it to your crop list with its spacing.`,
            'bed',
          );
        return c;
      }),
    );
    const [h, w] = [rows.length, rows[0].length];
    const cells = w * h;
    const counted = tally(rows);
    const { tallies, by } = counted;
    const all = [
      ...tallies,
      ...book.list
        .filter((c) => c.target !== null && !by.has(c.key))
        .map((crop) => ({ crop, squares: 0, plants: 0, idle: 0 })),
    ];
    const planted = tallies.reduce((t, x) => t + x.squares, 0);
    const plan = all.map((t) => {
      const { rate, target } = t.crop;
      const more =
        target === null
          ? null
          : t.plants < target
            ? squaresFor(target - t.plants, rate)
            : Math.max(0, t.squares - squaresFor(target, rate)) * -1 || 0;
      return {
        crop: t.crop.name,
        squares: t.squares,
        perSquare: rate,
        plants: t.plants,
        share: (t.squares / cells) * 100,
        target,
        more,
      };
    });

    const notes: string[] = [];
    for (const t of tallies)
      if (t.idle > 0)
        notes.push(
          `${t.crop.name} needs ${say(t.crop.rate)}, so ${plural(t.idle, 'square')} ${t.idle === 1 ? 'is' : 'are'} too few on ${t.idle === 1 ? 'its' : 'their'} own. Join more squares to ${t.idle === 1 ? 'it' : 'them'}.`,
        );
    const short = plan.reduce((t, p) => t + Math.max(0, p.more ?? 0), 0);
    if (short > cells - planted)
      notes.push(
        `Your targets need ${plural(short, 'more square')} but only ${cells - planted} ${cells - planted === 1 ? 'is' : 'are'} empty.`,
      );
    else if (short > 0) notes.push(`Plant ${plural(short, 'more square')} to reach your targets.`);
    if (Math.min(w, h) > 4)
      notes.push('The middle of a bed wider than 4 ft is hard to reach without stepping in it.');
    if (!planted) notes.unshift('Paint crops onto the grid to start counting.');

    const size = us ? `${w} × ${h} ft` : `${num(w * FOOT, 2)} × ${num(h * FOOT, 2)} m`;
    const cubic = (cells * FOOT * FOOT * toMetric(depth, units, 'cm', 'in')) / 100;
    const soil = us ? (cells * depth) / 12 : cubic * 1000;
    return {
      plants: tallies.reduce((t, x) => t + x.plants, 0),
      planted,
      empty: cells - planted,
      used: (planted / cells) * 100,
      kinds: tallies.length,
      size,
      soil,
      compost: soil / 3,
      advice: notes.length ? notes.join(' ').slice(0, 1500) : null,
      plan,
      density: matrix(
        rows.map((r) => r.map((c) => (c ? c.rate : 0))),
        bed.columns,
      ),
      svg: draw(rows, counted, size),
    };
  },
  checks: {
    'Plants add up': (o) => o.plants === o.plan.reduce((t, p) => t + p.plants, 0),
    'Every square is counted': (o, i) =>
      o.planted + o.empty === i.bed.rows.length * i.bed.columns.length &&
      o.planted === o.plan.reduce((t, p) => t + p.squares, 0),
    'No crop exceeds its rate': (o) =>
      o.plan.every((p) => p.plants <= p.squares * p.perSquare + 1e-6),
    'Drawing fits': (o) => o.svg.length <= 50000,
  },
  probes: [
    {
      bed: matrix(Array.from({ length: MOST_ROWS }, () => Array(MOST_COLS).fill('Carrot'))),
    },
    {
      bed: matrix(
        Array.from({ length: MOST_ROWS }, (_, i) =>
          Array.from({ length: MOST_COLS }, (_, j) => `Crop number ${(i * 3 + j) % 16} &&&&&&`),
        ),
      ),
      crops: Array.from({ length: MOST_CUSTOM }, (_, i) => ({
        crop: `Crop number ${i} &&&&&&`,
        perSquare: i % 2 ? 0.3 : 16 + i,
        target: 5000,
      })),
    },
  ],
  examples: [
    {
      title: 'Summer vegetables in a 4 × 8 ft bed',
      inputs: { bed: bed('TTUUSSPP', 'BMBBNNCO', 'LLCCNNRO', 'LL.CNN.O') },
      // 2+2+1+2 + 12+4 + 54+64+27 + 16+16 = 200
      outputs: {
        plants: 200,
        planted: 30,
        empty: 2,
        kinds: 11,
        size: '8 × 4 ft',
        soil: 64 / 3,
        compost: 64 / 9,
        advice: null,
      },
    },
    {
      title: 'Salad bed, 4 × 4 ft',
      inputs: { bed: bed('LLCC', 'LLCC', 'RRNN', 'RRNN'), depth: 6 },
      outputs: {
        plants: 180,
        soil: 8,
        plan: [
          { crop: 'Lettuce', plants: 16 },
          { crop: 'Carrot', plants: 64 },
          { crop: 'Radish', plants: 64 },
          { crop: 'Bush bean', plants: 36 },
        ],
      },
    },
    {
      title: 'Own crops from packet spacing',
      inputs: {
        bed: matrix<string | null>([
          ['Kale', 'Beets', 'Beets', 'Arugula'],
          ['Pumpkin', 'Pumpkin', 'Pumpkin', 'Tomatoes'],
        ]),
        crops: [
          { crop: 'Kale', spacing: 12 },
          { crop: 'Beets', spacing: 4, target: 30 },
          { crop: 'Arugula', spacing: 3 },
          { crop: 'Pumpkin', perSquare: 0.25 },
          { crop: 'Tomato', perSquare: 2 },
          { crop: 'Basil', target: 5 },
        ],
      },
      outputs: {
        plants: 37,
        kinds: 5,
        plan: [
          { plants: 1, more: null },
          { plants: 18, more: 2 },
          { plants: 16 },
          { plants: 0 },
          { crop: 'Tomato', plants: 2 },
          { crop: 'Basil', squares: 0, more: 2 },
        ],
      },
    },
    {
      title: 'Metric spacing',
      inputs: {
        units: 'metric',
        depth: 25,
        bed: matrix<string | null>([
          ['Fennel', 'Fennel', 'Spinach'],
          ['Squash', null, 'Squash'],
        ]),
        crops: [{ crop: 'Fennel', spacing: 15 }],
      },
      // 30.48 / 15 = 2.03, so 4 per square. 6 ft² × 0.25 m = 139.35 L.
      outputs: { plants: 17, soil: 139.35456, empty: 1 },
    },
  ],
  refusals: [
    {
      inputs: { bed: matrix([['Dragonfruit']]) },
      message: 'not a known crop',
    },
    {
      inputs: { bed: bed('T'), crops: [{ crop: 'Kale' }] },
      message: 'plants per square or a spacing',
    },
  ],
});
