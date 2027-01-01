// Square-foot spacing and counting for a grid of crops.

export const MOST_COLS = 16;
export const MOST_ROWS = 8;
export const MOST_CUSTOM = 16;

/** Name, mark, plants per square foot, color, and other names. */
const KNOWN: [string, string, number, string, string?][] = [
  ['Tomato', 'To', 1, '#c8372d'],
  ['Pepper', 'Pe', 1, '#e0662a', 'bell pepper'],
  ['Eggplant', 'Eg', 1, '#6b3fa0', 'aubergine'],
  ['Cucumber', 'Cu', 1, '#2f7d4f'],
  ['Broccoli', 'Br', 1, '#4f6d3a'],
  ['Cabbage', 'Cb', 1, '#8fb3a0'],
  ['Cauliflower', 'Cf', 1, '#d9cfb0'],
  ['Okra', 'Ok', 1, '#7a8b2e'],
  ['Lettuce', 'Le', 4, '#8cc56a'],
  ['Chard', 'Ch', 4, '#a8325e', 'swiss chard'],
  ['Basil', 'Ba', 4, '#1f8a70'],
  ['Parsley', 'Pa', 4, '#5aa469'],
  ['Marigold', 'Ma', 4, '#f0b400'],
  ['Corn', 'Co', 4, '#f2d16b', 'sweet corn'],
  ['Potato', 'Po', 4, '#b08d62'],
  ['Strawberry', 'St', 4, '#ef7d8e'],
  ['Turnip', 'Tu', 4, '#c3a6dc'],
  ['Bush bean', 'Bn', 9, '#6f9e3a', 'bean,green bean'],
  ['Spinach', 'Sp', 9, '#2e5e3e'],
  ['Garlic', 'Ga', 9, '#cfc6d6'],
  ['Onion', 'On', 9, '#d8a657'],
  ['Green onion', 'Go', 16, '#a9d18e', 'scallion,spring onion'],
  ['Carrot', 'Ca', 16, '#f29a38'],
  ['Radish', 'Ra', 16, '#d4507a'],
  ['Squash', 'Sq', 0.5, '#5c7f2a', 'summer squash,winter squash,zucchini,courgette'],
  ['Melon', 'Me', 0.5, '#e8b07a', 'cantaloupe'],
  ['Watermelon', 'Wa', 0.5, '#3f8f6b'],
];

const SPARE = [
  '#2340c8',
  '#8c4fc4',
  '#8fa2ee',
  '#f2a98a',
  '#8a8fa3',
  '#3aa0b8',
  '#7d5a4f',
  '#b5c93a',
];

export interface Crop {
  key: string;
  name: string;
  mark: string;
  color: string;
  /** Plants per square. Below 1, one plant spans several squares. */
  rate: number;
  target: number | null;
}

export interface Custom {
  crop: string;
  perSquare: number | null;
  /** Spacing in inches. */
  spacing: number | null;
  target: number | null;
}

export const tidyName = (s: string) => s.trim().replace(/\s+/g, ' ');
export const keyOf = (s: string) => tidyName(s).toLowerCase();

const known = new Map<string, Crop>();
export const CATALOG: Crop[] = KNOWN.map(([name, mark, rate, color, alias]) => {
  const c = { key: keyOf(name), name, mark, color, rate, target: null };
  for (const n of [name, ...(alias ? alias.split(',') : [])]) known.set(keyOf(n), c);
  return c;
});

/** Spellings to try for a plural. */
function forms(k: string): string[] {
  const out = [k];
  if (k.endsWith('ies')) out.push(`${k.slice(0, -3)}y`);
  if (k.endsWith('es')) out.push(k.slice(0, -2));
  if (k.endsWith('s')) out.push(k.slice(0, -1));
  return out;
}
const look = (m: Map<string, Crop>, k: string) => {
  for (const f of forms(k)) {
    const c = m.get(f);
    if (c) return c;
  }
  return undefined;
};

/** Plants per square foot from a spacing in inches. */
export function rateFor(inches: number): number {
  const n = 12 / inches;
  return n >= 1 - 1e-9 ? Math.floor(n + 1e-9) ** 2 : n * n;
}

const whole = (x: number) => Math.floor(x + 1e-7);
const up = (x: number) => Math.ceil(x - 1e-7);

/** The crops a plan can use. `problem` says what is wrong with the custom list. */
export function catalog(custom: Custom[]) {
  const mine = new Map<string, Crop>();
  const list: Crop[] = [];
  const marks = new Set(CATALOG.map((c) => c.mark));
  let problem: string | null = null;
  custom.forEach((u, i) => {
    const name = tidyName(u.crop);
    const k = keyOf(name);
    if (!k) {
      problem ??= 'Give each crop in the list a name.';
      return;
    }
    const base = look(known, k);
    const key = base?.key ?? k;
    if (mine.has(key)) {
      problem ??= `${name} is listed twice. Keep one row per crop.`;
      return;
    }
    const rate = u.perSquare ?? (u.spacing !== null ? rateFor(u.spacing) : (base?.rate ?? null));
    if (rate === null) {
      problem ??= `Give ${name} a number of plants per square or a spacing.`;
      return;
    }
    let mark = base?.mark ?? '';
    if (!mark) {
      const letters = [...name.replace(/[^\p{L}\p{N}]/gu, '')];
      const a = (letters[0] ?? '?').toUpperCase();
      mark =
        letters
          .slice(1)
          .map((b) => a + b.toLowerCase())
          .find((m) => !marks.has(m)) ?? `${a}${i + 1}`;
      marks.add(mark);
    }
    const c: Crop = {
      key,
      name: base?.name ?? name,
      mark,
      color: base?.color ?? SPARE[i % SPARE.length],
      rate: rate >= 1 ? whole(rate) : rate,
      target: u.target,
    };
    mine.set(key, c);
    list.push(c);
  });
  const find = (s: string): Crop | undefined => {
    const k = keyOf(s);
    const own = mine.get(k) ?? look(mine, k);
    if (own) return own;
    const base = look(known, k);
    return base && (mine.get(base.key) ?? base);
  };
  return { find, list, problem };
}

export interface Tally {
  crop: Crop;
  squares: number;
  plants: number;
  /** Squares that hold no whole plant. */
  idle: number;
}

/** Counts plants. A crop that spans several squares needs them joined edge to edge. */
export function tally(rows: (Crop | null)[][]) {
  const [h, w] = [rows.length, rows[0]?.length ?? 0];
  const by = new Map<string, Tally>();
  const seen = new Uint8Array(w * h);
  /** Plants drawn in each cell. */
  const dots: number[][] = rows.map((r) => r.map(() => 0));
  /** Plants that span several squares, centered on them. */
  const wide: { crop: Crop; x: number; y: number }[] = [];
  for (let i = 0; i < h; i++)
    for (let j = 0; j < w; j++) {
      const c = rows[i][j];
      if (!c || seen[i * w + j]) continue;
      let t = by.get(c.key);
      if (!t) {
        t = { crop: c, squares: 0, plants: 0, idle: 0 };
        by.set(c.key, t);
      }
      const patch = [i * w + j];
      seen[i * w + j] = 1;
      for (let n = 0; n < patch.length; n++) {
        const [a, b] = [Math.floor(patch[n] / w), patch[n] % w];
        for (const [y, x] of [
          [a, b + 1],
          [a + 1, b],
          [a, b - 1],
          [a - 1, b],
        ])
          if (y >= 0 && y < h && x >= 0 && x < w && !seen[y * w + x] && rows[y][x]?.key === c.key) {
            seen[y * w + x] = 1;
            patch.push(y * w + x);
          }
      }
      const plants = whole(patch.length * c.rate);
      t.squares += patch.length;
      t.plants += plants;
      if (c.rate < 1) t.idle += Math.max(0, patch.length - up(plants / c.rate));
      if (c.rate >= 1) {
        for (const p of patch) dots[Math.floor(p / w)][p % w] = c.rate;
        continue;
      }
      let from = 0;
      patch.forEach((_, n) => {
        if (whole((n + 1) * c.rate) === whole(n * c.rate)) return;
        const own = patch.slice(from, n + 1);
        from = n + 1;
        const mid = (f: (p: number) => number) =>
          own.reduce((a, p) => a + f(p), 0) / own.length + 0.5;
        wide.push({ crop: c, x: mid((p) => p % w), y: mid((p) => Math.floor(p / w)) });
      });
    }
  return { tallies: [...by.values()], by, dots, wide };
}

/** Squares needed for a number of plants. */
export const squaresFor = (plants: number, rate: number) => up(plants / rate);

/** Where `n` plants sit in a square, from 0 to 1. */
export function spots(n: number): [number, number][] {
  const side = Math.ceil(Math.sqrt(n) - 1e-9);
  const lines = Math.ceil(n / side);
  const out: [number, number][] = [];
  for (let r = 0; r < lines; r++) {
    const m = Math.min(side, n - r * side);
    for (let q = 0; q < m; q++) out.push([(q + 0.5) / m, (r + 0.5) / lines]);
  }
  return out;
}
