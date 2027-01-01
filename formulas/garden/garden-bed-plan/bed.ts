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

const whole = (x: number) => Math.floor(x + 1e-6);
const up = (x: number) => Math.ceil(x - 1e-6);

/** The simplest fraction near a rate, as plants and squares, or null. */
function fraction(rate: number, slack: (v: number) => number): [number, number] | null {
  let [best, off] = [null as [number, number] | null, Infinity];
  for (let q = 1; q <= 10; q++) {
    const p = Math.round(rate * q);
    if (p < 1) continue;
    const d = Math.abs(rate - p / q);
    // Rounded decimals such as 0.33 and 0.67 stand for simple fractions.
    const simple = q <= 6 || p === 1;
    if (d < 1e-6 || (simple && d <= slack(p / q) && d < off - 1e-9)) {
      [best, off] = [[p, q], d];
      if (d < 1e-6) break;
    }
  }
  return best;
}

/** A typed rate, read as the simple fraction it rounds. */
export function typedRate(rate: number): number {
  const got = fraction(rate, (v) => Math.max(0.0051, v < 1 ? 0.02 * v : 0));
  return got ? got[0] / got[1] : rate;
}

const short = (x: number, places = 2) => String(Number(x.toFixed(places)));

/** A rate in words. */
export function rateText(rate: number): string {
  const got = fraction(rate, () => 0);
  if (got && got[1] > 1) return `${got[0]} per ${got[1]} squares`;
  if (rate >= 1) return `${short(rate)} per square`;
  return `${short(rate)} per square (${squaresFor(1, rate)} joined squares for one plant)`;
}

/** A rate in a few characters. */
export function rateMark(rate: number): string {
  const got = fraction(rate, () => 0);
  return got && got[1] > 1 ? `${got[0]}/${got[1]}` : short(rate);
}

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
      rate: u.perSquare !== null ? typedRate(rate) : rate,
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
  /** Squares in each joined patch. */
  patches: number[];
}

export const unplanted = (crop: Crop): Tally => ({
  crop,
  squares: 0,
  plants: 0,
  idle: 0,
  patches: [],
});

const near = (p: number, w: number) => {
  const x = p % w;
  return [x < w - 1 ? p + 1 : -1, p + w, x > 0 ? p - 1 : -1, p - w];
};

/** Splits a patch into groups of the given sizes, each as joined and compact as it can. */
function groups(patch: number[], sizes: number[], w: number): number[][] {
  const X = (p: number) => p % w;
  const Y = (p: number) => Math.floor(p / w);
  const [x0, y0] = [Math.min(...patch.map(X)), Math.min(...patch.map(Y))];
  const [bw, bh] = [Math.max(...patch.map(X)) - x0 + 1, Math.max(...patch.map(Y)) - y0 + 1];
  const k = sizes[0];
  // A rectangle takes equal blocks when they fit.
  if (k && bw * bh === patch.length && sizes.every((s) => s === k)) {
    const shapes: [number, number][] = [];
    for (let a = 1; a <= k; a++)
      if (k % a === 0 && bw % a === 0 && bh % (k / a) === 0) shapes.push([a, k / a]);
    shapes.sort((u, v) => Math.abs(u[0] - u[1]) - Math.abs(v[0] - v[1]));
    if (shapes.length) {
      const [a, b] = shapes[0];
      const out: number[][] = [];
      for (let y = y0; y < y0 + bh; y += b)
        for (let x = x0; x < x0 + bw && out.length < sizes.length; x += a)
          out.push(Array.from({ length: k }, (_, n) => (y + Math.floor(n / a)) * w + x + (n % a)));
      return out;
    }
  }
  const order = patch.slice().sort((u, v) => u - v);
  const grow = (byDegree: boolean) => {
    const free = new Set(order);
    const open = (p: number) => near(p, w).filter((q) => free.has(q));
    const rank = (p: number) => (byDegree ? open(p).length : 0);
    let broken = 0;
    const out = sizes.map((size) => {
      let seed = -1;
      for (const p of free) if (seed < 0 || rank(p) < rank(seed)) seed = p;
      const own = [seed];
      free.delete(seed);
      let [sx, sy] = [X(seed), Y(seed)];
      while (own.length < size) {
        let edge = own.flatMap(open);
        if (!edge.length) {
          edge = [...free];
          broken++;
        }
        const far = (p: number) =>
          Math.hypot(X(p) - sx / own.length, Y(p) - sy / own.length) + rank(p) * 0.6;
        const next = edge.reduce((u, v) => (far(v) < far(u) ? v : u));
        own.push(next);
        free.delete(next);
        sx += X(next);
        sy += Y(next);
      }
      return own;
    });
    return { out, broken };
  };
  let best = grow(true);
  if (best.broken) {
    const other = grow(false);
    if (other.broken < best.broken) best = other;
  }
  return best.out;
}

/** Counts plants. Fractional rates count within squares joined edge to edge. */
export function tally(rows: (Crop | null)[][]) {
  const [h, w] = [rows.length, rows[0]?.length ?? 0];
  const by = new Map<string, Tally>();
  const seen = new Uint8Array(w * h);
  /** Plants drawn in each cell. */
  const dots: number[][] = rows.map((r) => r.map(() => 0));
  /** Plants that span several squares, centered on them, with the most radius that fits. */
  const wide: { crop: Crop; x: number; y: number; r: number }[] = [];
  for (let i = 0; i < h; i++)
    for (let j = 0; j < w; j++) {
      const c = rows[i][j];
      if (!c || seen[i * w + j]) continue;
      let t = by.get(c.key);
      if (!t) {
        t = unplanted(c);
        by.set(c.key, t);
      }
      const patch = [i * w + j];
      seen[i * w + j] = 1;
      for (let n = 0; n < patch.length; n++)
        for (const q of near(patch[n], w))
          if (q >= 0 && q < w * h && !seen[q] && rows[Math.floor(q / w)][q % w]?.key === c.key) {
            seen[q] = 1;
            patch.push(q);
          }
      const plants = whole(patch.length * c.rate);
      t.squares += patch.length;
      t.plants += plants;
      t.patches.push(patch.length);
      if (c.rate >= 1) {
        patch.forEach((p, n) => {
          dots[Math.floor(p / w)][p % w] = whole((n + 1) * c.rate) - whole(n * c.rate);
        });
        continue;
      }
      t.idle += Math.max(0, patch.length - up(plants / c.rate));
      if (!plants) continue;
      const sizes = Array.from({ length: plants }, (_, n) => up((n + 1) / c.rate) - up(n / c.rate));
      for (const own of groups(patch, sizes, w)) {
        const mid = (f: (p: number) => number) =>
          own.reduce((a, p) => a + f(p), 0) / own.length + 0.5;
        let [x, y] = [mid((p) => p % w), mid((p) => Math.floor(p / w))];
        // Keep the center of a bent group on its own squares.
        const inside = own.some((p) => {
          const [a, b] = [p % w, Math.floor(p / w)];
          return x >= a - 1e-9 && x <= a + 1 + 1e-9 && y >= b - 1e-9 && y <= b + 1 + 1e-9;
        });
        if (!inside) {
          const d = (p: number) => Math.hypot((p % w) + 0.5 - x, Math.floor(p / w) + 0.5 - y);
          const p = own.reduce((u, v) => (d(v) < d(u) ? v : u));
          [x, y] = [(p % w) + 0.5, Math.floor(p / w) + 0.5];
        }
        wide.push({ crop: c, x, y, r: 0.5 });
      }
    }
  wide.forEach((a, n) => {
    for (const b of wide.slice(n + 1)) {
      const d = Math.hypot(a.x - b.x, a.y - b.y) / 2;
      if (d < 0.5) [a.r, b.r] = [Math.min(a.r, d), Math.min(b.r, d)];
    }
  });
  return { tallies: [...by.values()], by, dots, wide };
}

/** Squares needed for a number of plants. */
export const squaresFor = (plants: number, rate: number) => up(plants / rate);

/** Squares to add to reach the target, extending the patch that needs fewest. Negative when
 * squares are spare. */
export function moreFor(t: Tally): number | null {
  const { rate, target } = t.crop;
  if (target === null) return null;
  const need = target - t.plants;
  if (need <= 0) return -Math.max(0, t.squares - squaresFor(target, rate)) || 0;
  let most = squaresFor(need, rate);
  for (const n of t.patches) most = Math.min(most, squaresFor(whole(n * rate) + need, rate) - n);
  return most;
}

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
