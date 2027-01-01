// QR Code model 2 encoder after ISO/IEC 18004, versions 1 to 40.
import { utf8 } from 'formulast/lib/bytes';

export type Level = 'L' | 'M' | 'Q' | 'H';
export type Mode = 'numeric' | 'alphanumeric' | 'byte';

const LEVELS: Level[] = ['L', 'M', 'Q', 'H'];
/** The two bits that name each level in the format information. */
const LEVEL_BITS = [1, 0, 3, 2];

// Error correction codewords per block and number of blocks, from ISO/IEC 18004 table 9.
// One character per version, read as a position in DIGITS.
const DIGITS =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-./:;<=>?@[]^_{|}~';
const ECC = [
  '7afkqikouikoqumosussssuuqsuuuuuuuuuuuuuu',
  'agqiogimmqummoossqqqqsssssssssssssssssss',
  'dmiqioimkosqokuossqusuuuusuuuuuuuuuuuuuu',
  'hsmgmsqqososmooussqsuouuuuuuuuuuuuuuuuuu',
];
const BLOCKS = [
  '11111222244444666678899acccdefghijjklmop',
  '11122444555899aabdeghhiklnpqstvxzBCEHJLN',
  '11224466888acgchgilknnprtyyzCEHJMPRUX!%)',
  '1124445688bbggigjlpppyuwzBEGJMPSVY#&+/<@',
];

export const sizeOf = (v: number) => 17 + 4 * v;

/** Codewords a version holds once its fixed patterns are taken out. */
export function totalCodewords(v: number): number {
  let bits = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2;
    bits -= (25 * a - 10) * a - 55;
    if (v >= 7) bits -= 36;
  }
  return bits >> 3;
}

export function layoutOf(v: number, level: Level) {
  const l = LEVELS.indexOf(level);
  const ecc = DIGITS.indexOf(ECC[l][v - 1]);
  const blocks = DIGITS.indexOf(BLOCKS[l][v - 1]);
  const total = totalCodewords(v);
  return { ecc, blocks, total, data: total - ecc * blocks };
}

/** Centers of the alignment patterns along either axis. */
export function alignment(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2;
  const last = sizeOf(v) - 7;
  const step = v === 32 ? 26 : Math.ceil((last - 6) / (n - 1) / 2) * 2;
  const out = [6];
  for (let i = n - 2; i >= 0; i--) out.push(last - i * step);
  return out;
}

// ---- Segments ----

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const MODES: Mode[] = ['numeric', 'alphanumeric', 'byte'];
const MODE_BITS = [1, 2, 4];
const COUNT_BITS = [
  [10, 12, 14],
  [9, 11, 13],
  [8, 16, 16],
];
const rangeOf = (v: number) => (v < 10 ? 0 : v < 27 ? 1 : 2);

interface Seg {
  mode: number;
  from: number;
  to: number;
}

/** Characters as code points, with their class and UTF-8 length. */
interface Text {
  cps: number[];
  /** 0 digit, 1 other alphanumeric, 2 anything else. */
  kind: Uint8Array;
  len: Uint8Array;
}

const ALNUM_AT = new Int8Array(128).fill(-1);
for (let i = 0; i < ALNUM.length; i++) ALNUM_AT[ALNUM.charCodeAt(i)] = i;

function readText(text: string): Text {
  const cps: number[] = [];
  for (const ch of text) cps.push(ch.codePointAt(0)!);
  const kind = new Uint8Array(cps.length);
  const len = new Uint8Array(cps.length);
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i];
    const a = c < 128 ? ALNUM_AT[c] : -1;
    kind[i] = a < 0 ? 2 : a < 10 ? 0 : 1;
    len[i] = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return { cps, kind, len };
}

/** The cheapest split into segments, by dynamic programming in sixths of a bit. */
function segment(t: Text, range: number): Seg[] {
  const n = t.cps.length;
  const h0 = (4 + COUNT_BITS[0][range]) * 6;
  const h1 = (4 + COUNT_BITS[1][range]) * 6;
  const h2 = (4 + COUNT_BITS[2][range]) * 6;
  const INF = 1e9;
  const from = new Uint8Array(n * 3);
  let c0 = h0;
  let c1 = h1;
  let c2 = h2;
  for (let i = 0; i < n; i++) {
    const k = t.kind[i];
    const a0 = k === 0 ? c0 + 20 : INF;
    const a1 = k < 2 ? c1 + 33 : INF;
    const a2 = c2 + 48 * t.len[i];
    const w0 = (((a0 + 5) / 6) | 0) * 6;
    const w1 = (((a1 + 5) / 6) | 0) * 6;
    const o = i * 3;
    c0 = a0;
    c1 = a1;
    c2 = a2;
    from[o + 1] = 1;
    from[o + 2] = 2;
    if (w1 + h0 < c0) {
      c0 = w1 + h0;
      from[o] = 1;
    }
    if (a2 + h0 < c0) {
      c0 = a2 + h0;
      from[o] = 2;
    }
    if (w0 + h1 < c1) {
      c1 = w0 + h1;
      from[o + 1] = 0;
    }
    if (a2 + h1 < c1) {
      c1 = a2 + h1;
      from[o + 1] = 2;
    }
    if (w0 + h2 < c2) {
      c2 = w0 + h2;
      from[o + 2] = 0;
    }
    if (w1 + h2 < c2) {
      c2 = w1 + h2;
      from[o + 2] = 1;
    }
  }
  let m = 2;
  let best = c2;
  if (c1 < best) [m, best] = [1, c1];
  if (c0 < best) m = 0;
  const segs: Seg[] = [];
  let to = n;
  for (let i = n - 1; i >= 0; i--) {
    const prev = from[i * 3 + m];
    if (prev !== m) {
      segs.push({ mode: m, from: i + 1, to });
      to = i + 1;
      m = prev;
    }
  }
  segs.push({ mode: m, from: 0, to });
  return segs.reverse();
}

const countOf = (t: Text, s: Seg) => {
  if (s.mode < 2) return s.to - s.from;
  let n = 0;
  for (let i = s.from; i < s.to; i++) n += t.len[i];
  return n;
};

function payloadBits(mode: number, n: number) {
  if (mode === 0) return Math.floor(n / 3) * 10 + [0, 4, 7][n % 3];
  if (mode === 1) return Math.floor(n / 2) * 11 + (n % 2) * 6;
  return n * 8;
}

const ECI_BITS = 12;

function bitsOf(t: Text, segs: Seg[], range: number, eci: boolean) {
  let bits = eci ? ECI_BITS : 0;
  for (const s of segs) {
    const n = countOf(t, s);
    const c = COUNT_BITS[s.mode][range];
    if (n >= 2 ** c) return Infinity;
    bits += 4 + c + payloadBits(s.mode, n);
  }
  return bits;
}

/** Characters of one mode that fit in `data` codewords. */
export function capacity(v: number, level: Level, mode: Mode, eci = false): number {
  const m = MODES.indexOf(mode);
  const c = COUNT_BITS[m][rangeOf(v)];
  const free = layoutOf(v, level).data * 8 - 4 - c - (eci ? ECI_BITS : 0);
  let n =
    m === 0
      ? Math.floor(free / 10) * 3
      : m === 1
        ? Math.floor(free / 11) * 2
        : Math.floor(free / 8);
  while (payloadBits(m, n + 1) <= free) n++;
  return Math.max(0, Math.min(n, 2 ** c - 1));
}

// ---- Reed-Solomon over GF(256), polynomial 0x11d ----

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Generator (x − α⁰)…(x − α^(n−1)), highest power first, without the leading 1. */
function generator(n: number): number[] {
  const g = new Array<number>(n).fill(0);
  g[n - 1] = 1;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) g[j] = mul(g[j], EXP[i]) ^ (j + 1 < n ? g[j + 1] : 0);
  return g;
}

function corrector(n: number) {
  const logs = generator(n).map((g) => LOG[g]);
  // Products of each leading byte with the whole generator, filled as needed.
  const table = new Uint8Array(256 * n);
  const made = new Uint8Array(256);
  made[0] = 1;
  return (data: Uint8Array): Uint8Array => {
    const r = new Uint8Array(data.length + n);
    for (let i = 0; i < data.length; i++) {
      const f = data[i] ^ r[i];
      if (!f) continue;
      const o = f * n;
      if (!made[f]) {
        made[f] = 1;
        const lf = LOG[f];
        for (let j = 0; j < n; j++) table[o + j] = EXP[logs[j] + lf];
      }
      for (let j = 0; j < n; j++) r[i + 1 + j] ^= table[o + j];
    }
    return r.subarray(data.length);
  };
}

export const reedSolomon = (data: number[], n: number) =>
  Array.from(corrector(n)(Uint8Array.from(data)));

function interleave(data: Uint8Array, v: number, level: Level): Uint8Array {
  const { ecc, blocks, total } = layoutOf(v, level);
  const short = Math.floor(total / blocks) - ecc;
  const long = total % blocks;
  const fix = corrector(ecc);
  const parts: Uint8Array[] = [];
  const checks: Uint8Array[] = [];
  for (let b = 0, at = 0; b < blocks; b++) {
    const len = short + (b >= blocks - long ? 1 : 0);
    const part = data.subarray(at, at + len);
    parts.push(part);
    checks.push(fix(part));
    at += len;
  }
  const out = new Uint8Array(total);
  let k = 0;
  for (let i = 0; i <= short; i++)
    for (let b = 0; b < blocks; b++) if (i < parts[b].length) out[k++] = parts[b][i];
  for (let i = 0; i < ecc; i++) for (let b = 0; b < blocks; b++) out[k++] = checks[b][i];
  return out;
}

// ---- Matrix ----

/** BCH remainder of `value` for the format and version information. */
function bch(value: number, poly: number, bits: number) {
  let r = value;
  for (let i = 0; i < bits; i++) r = (r << 1) ^ ((r >> (bits - 1)) * poly);
  return (value << bits) | r;
}
export const formatBits = (level: Level, mask: number) =>
  bch((LEVEL_BITS[LEVELS.indexOf(level)] << 3) | mask, 0x537, 10) ^ 0x5412;
export const versionBits = (v: number) => bch(v, 0x1f25, 12);

/** Whether mask `m` flips the module in row `i` and column `j`. */
function flips(m: number, i: number, j: number): number {
  const p = i * j;
  switch (m) {
    case 0:
      return (i + j + 1) & 1;
    case 1:
      return (i + 1) & 1;
    case 2:
      return j % 3 ? 0 : 1;
    case 3:
      return (i + j) % 3 ? 0 : 1;
    case 4:
      return ((i >> 1) + ((j / 3) | 0) + 1) & 1;
    case 5:
      return (p & 1) + (p % 3) ? 0 : 1;
    case 6:
      return ((p & 1) + (p % 3) + 1) & 1;
    default:
      return (((i + j) & 1) + (p % 3) + 1) & 1;
  }
}

/** Every mask repeats after 12 rows and 6 columns. */
function tile(m: number): Uint8Array {
  const t = new Uint8Array(72);
  for (let i = 0; i < 72; i++) t[i] = flips(m, (i / 6) | 0, i % 6);
  return t;
}

class Matrix {
  n: number;
  /** 1 for dark. */
  cells: Uint8Array;
  /** 1 for fixed patterns, which masks leave alone. */
  fixed: Uint8Array;
  constructor(n: number) {
    this.n = n;
    this.cells = new Uint8Array(n * n);
    this.fixed = new Uint8Array(n * n);
  }
  put(x: number, y: number, dark: number | boolean) {
    const k = y * this.n + x;
    this.cells[k] = dark ? 1 : 0;
    this.fixed[k] = 1;
  }
  format(level: Level, mask: number) {
    const bits = formatBits(level, mask);
    const n = this.n;
    const bit = (i: number) => (bits >> i) & 1;
    for (let i = 0; i < 6; i++) this.put(8, i, bit(i));
    this.put(8, 7, bit(6));
    this.put(8, 8, bit(7));
    this.put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.put(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.put(8, n - 15 + i, bit(i));
    this.put(8, n - 8, 1);
  }
}

function drawFixed(g: Matrix, v: number) {
  const n = g.n;
  for (let i = 0; i < n; i++) {
    g.put(6, i, (i & 1) === 0);
    g.put(i, 6, (i & 1) === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const [x, y] = [cx + dx, cy + dy];
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && y >= 0 && x < n && y < n) g.put(x, y, d !== 2 && d !== 4);
      }
  const at = alignment(v);
  const last = at.length - 1;
  at.forEach((cy, a) => {
    at.forEach((cx, b) => {
      if ((a === 0 && (b === 0 || b === last)) || (a === last && b === 0)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          g.put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    });
  });
  g.format('L', 0);
  if (v >= 7) {
    const bits = versionBits(v);
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      g.put(a, b, (bits >> i) & 1);
      g.put(b, a, (bits >> i) & 1);
    }
  }
}

/** Places codewords in two-column strips, snaking from the bottom right. */
function place(g: Matrix, words: Uint8Array) {
  const n = g.n;
  const total = words.length * 8;
  let k = 0;
  let up = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let s = 0; s < n; s++) {
      const y = up ? n - 1 - s : s;
      for (let x = right; x >= right - 1; x--) {
        const at = y * n + x;
        if (g.fixed[at] || k >= total) continue;
        g.cells[at] = (words[k >> 3] >> (7 - (k & 7))) & 1;
        k++;
      }
    }
    up = !up;
  }
}

// Penalty scoring works on 16 modules packed into one number. Line `i` occupies words
// i*W … i*W+W-1, with the earliest module in bit 0 and zeros past the end.

const ONES = new Uint8Array(256);
for (let i = 1; i < 256; i++) ONES[i] = ONES[i >> 1] + (i & 1);
const ones = (x: number) => ONES[x & 255] + ONES[(x >> 8) & 255];

/** Packs rows, and columns into `cols`, 16 modules to a word. */
function pack(c: Uint8Array, n: number, W: number, rows: Int32Array, cols: Int32Array) {
  rows.fill(0);
  cols.fill(0);
  for (let y = 0; y < n; y++) {
    const rb = y * W;
    const cw = y >> 4;
    const cb = 1 << (y & 15);
    for (let x = 0; x < n; x++)
      if (c[y * n + x]) {
        rows[rb + (x >> 4)] |= 1 << (x & 15);
        cols[x * W + cw] |= cb;
      }
  }
}

/**
 * Penalties for runs of five or more and for finder-like 1:1:3:1:1 patterns beside four light
 * modules. Beyond either end counts as light.
 */
function linePenalty(a: Int32Array, n: number, W: number): number {
  let score = 0;
  for (let base = 0; base < n * W; base += W) {
    let prev = 0;
    let cur = a[base];
    for (let k = 0; k < W; k++) {
      const next = k + 1 < W ? a[base + k + 1] : 0;
      // 32 modules from bit 0 of this word on.
      const v = cur | (next << 16);
      const left = n - k * 16;
      const inside = left >= 16 ? 0xffff : left > 0 ? (1 << left) - 1 : 0;
      // e has a 1 wherever a module equals the one after it.
      const e = ~(v ^ (v >>> 1));
      const e2 = e & (e >>> 1);
      const e4 = e2 & (e2 >>> 2);
      const e5 = e4 & (e >>> 4);
      const in5 = left >= 20 ? 0xffff : left > 4 ? (1 << (left - 4)) - 1 : 0;
      const in6 = left >= 21 ? 0xffff : left > 5 ? (1 << (left - 5)) - 1 : 0;
      score += 3 * ones(e4 & in5) - 2 * ones(e5 & in6);
      // 1011101 starting at each bit.
      const nv = ~v;
      const f =
        v & (nv >>> 1) & (v >>> 2) & (v >>> 3) & (v >>> 4) & (nv >>> 5) & (v >>> 6) & inside;
      if (f) {
        // Four light modules before or after. Before the first word all is light.
        const u = (prev >>> 12) | (cur << 4) | ((next & 0xfff) << 20);
        const before = ~u & (~u >>> 1) & (~u >>> 2) & (~u >>> 3);
        const after = (nv >>> 7) & (nv >>> 8) & (nv >>> 9) & (nv >>> 10);
        score += 40 * ones(f & (before | after) & 0xffff);
      }
      prev = cur;
      cur = next;
    }
  }
  return score;
}

function scoreOf(rows: Int32Array, cols: Int32Array, n: number, W: number): number {
  let score = linePenalty(rows, n, W) + linePenalty(cols, n, W);
  let dark = 0;
  for (let y = 0; y < n; y++)
    for (let k = 0; k < W; k++) {
      const at = y * W + k;
      const r = rows[at];
      dark += ones(r);
      if (y === n - 1) continue;
      const left = n - k * 16 - 1;
      if (left <= 0) continue;
      const v = r | ((k + 1 < W ? rows[at + 1] : 0) << 16);
      const w = rows[at + W] | ((k + 1 < W ? rows[at + W + 1] : 0) << 16);
      const diff = (v ^ (v >>> 1)) | (v ^ w) | (w ^ (w >>> 1));
      score += 3 * ones(~diff & (left >= 16 ? 0xffff : (1 << left) - 1));
    }
  const total = n * n;
  // Ten points for each full 5% away from half dark.
  return score + 10 * Math.floor(Math.abs(dark * 20 - total * 10) / total);
}

export function penalty(c: Uint8Array, n: number): number {
  const W = (n >> 4) + 1;
  const rows = new Int32Array(n * W);
  const cols = new Int32Array(n * W);
  pack(c, n, W, rows, cols);
  return scoreOf(rows, cols, n, W);
}

function applyMask(g: Matrix, m: number) {
  const n = g.n;
  const t = tile(m);
  for (let y = 0; y < n; y++) {
    const tb = (y % 12) * 6;
    for (let x = 0, q = 0, at = y * n; x < n; x++, at++) {
      g.cells[at] ^= t[tb + q] & (g.fixed[at] ^ 1);
      if (++q === 6) q = 0;
    }
  }
}

/** The mask with the lowest penalty; the lowest number wins a tie. */
function bestMask(g: Matrix, level: Level): number {
  const n = g.n;
  const W = (n >> 4) + 1;
  const rows = new Int32Array(n * W);
  const cols = new Int32Array(n * W);
  const fr = new Int32Array(n * W);
  const fc = new Int32Array(n * W);
  pack(g.fixed, n, W, fr, fc);
  for (let y = 0; y < n; y++)
    for (let k = 0; k < W; k++) {
      const left = n - k * 16;
      const inside = left >= 16 ? 0xffff : left > 0 ? (1 << left) - 1 : 0;
      fr[y * W + k] = ~fr[y * W + k] & inside;
      fc[y * W + k] = ~fc[y * W + k] & inside;
    }
  pack(g.cells, n, W, rows, cols);
  // Format modules change with each mask, so they are written into the packed copy.
  const spots: number[] = [];
  for (let i = 0; i < 9; i++) spots.push(i, 8, 8, i);
  for (let i = 0; i < 8; i++) spots.push(n - 1 - i, 8, 8, n - 1 - i);
  const mr = new Int32Array(n * W);
  const mc = new Int32Array(n * W);
  // Packed masks: each row pattern repeats every 48 modules, three words.
  const pat = new Int32Array(12 * 3);
  const patc = new Int32Array(6 * 3);
  let best = Infinity;
  let mask = 0;
  for (let m = 0; m < 8; m++) {
    g.format(level, m);
    for (let i = 0; i < spots.length; i += 2) {
      const x = spots[i];
      const y = spots[i + 1];
      const b = g.cells[y * n + x];
      const ri = y * W + (x >> 4);
      const ci = x * W + (y >> 4);
      rows[ri] = (rows[ri] & ~(1 << (x & 15))) | (b << (x & 15));
      cols[ci] = (cols[ci] & ~(1 << (y & 15))) | (b << (y & 15));
    }
    const t = tile(m);
    pat.fill(0);
    patc.fill(0);
    for (let b = 0; b < 48; b++) {
      for (let y = 0; y < 12; y++) if (t[y * 6 + (b % 6)]) pat[y * 3 + (b >> 4)] |= 1 << (b & 15);
      for (let x = 0; x < 6; x++) if (t[(b % 12) * 6 + x]) patc[x * 3 + (b >> 4)] |= 1 << (b & 15);
    }
    for (let y = 0; y < n; y++) {
      const rb = (y % 12) * 3;
      const cb = (y % 6) * 3;
      for (let k = 0, q = 0, at = y * W; k < W; k++, at++) {
        mr[at] = rows[at] ^ (pat[rb + q] & fr[at]);
        mc[at] = cols[at] ^ (patc[cb + q] & fc[at]);
        if (++q === 3) q = 0;
      }
    }
    const p = scoreOf(mr, mc, n, W);
    if (p < best) {
      best = p;
      mask = m;
    }
  }
  return mask;
}

// ---- Encoding ----

export interface Options {
  level: Level;
  /** Smallest version to use. */
  minVersion?: number;
  maxVersion?: number;
  mask?: number | null;
  /** Force one mode; otherwise split into the cheapest mix. */
  mode?: Mode | 'auto';
  /** Raise the error correction level while the same version still fits. */
  boost?: boolean;
  /** Mark non-ASCII text as UTF-8 with an ECI header. */
  eci?: boolean;
}

export interface Qr {
  version: number;
  level: Level;
  mask: number;
  size: number;
  cells: Uint8Array;
  modes: Mode[];
  eci: boolean;
  usedBits: number;
  dataCodewords: number;
  eccCodewords: number;
  blocks: number;
}

export type Failure = { error: 'mode'; mode: Mode } | { error: 'long'; mode: Mode; eci: boolean };

export function encode(text: string, o: Options): Qr | Failure {
  const t = readText(text);
  const n = t.cps.length;
  let widest = 0;
  let narrowest = 2;
  for (let i = 0; i < n; i++) {
    const k = t.kind[i];
    if (k > widest) widest = k;
    if (k < narrowest) narrowest = k;
  }
  const forced = o.mode && o.mode !== 'auto' ? MODES.indexOf(o.mode) : -1;
  if (forced >= 0 && widest > forced) return { error: 'mode', mode: MODES[forced] };
  let eci = false;
  if (o.eci) for (let i = 0; i < n && !eci; i++) eci = t.len[i] > 1;
  const single: Seg[] = [{ mode: forced >= 0 ? forced : widest, from: 0, to: n }];

  const plans: { segs: Seg[]; bits: number }[] = [];
  const plan = (v: number) => {
    const r = rangeOf(v);
    if (!plans[r]) {
      let segs = single;
      let bits = bitsOf(t, single, r, eci);
      if (forced < 0 && narrowest < widest) {
        const mixed = segment(t, r);
        const b = bitsOf(t, mixed, r, eci);
        if (b < bits) [segs, bits] = [mixed, b];
      }
      plans[r] = { segs, bits };
    }
    return plans[r];
  };

  const max = o.maxVersion ?? 40;
  let v = o.minVersion ?? 1;
  while (v <= max && plan(v).bits > layoutOf(v, o.level).data * 8) v++;
  if (v > max) return { error: 'long', mode: MODES[single[0].mode], eci };
  const { segs, bits } = plan(v);
  let level = o.level;
  if (o.boost)
    for (const l of LEVELS.slice(LEVELS.indexOf(level) + 1))
      if (bits <= layoutOf(v, l).data * 8) level = l;

  const lay = layoutOf(v, level);
  const data = new Uint8Array(lay.data);
  let k = 0;
  const push = (value: number, len: number) => {
    // Up to 16 bits land in at most three bytes.
    const w = value << (24 - len - (k & 7));
    const at = k >> 3;
    data[at] |= w >> 16;
    if (at + 1 < lay.data) data[at + 1] |= (w >> 8) & 255;
    if (at + 2 < lay.data) data[at + 2] |= w & 255;
    k += len;
  };
  if (eci) {
    push(7, 4);
    push(26, 8);
  }
  const r = rangeOf(v);
  for (const s of segs) {
    push(MODE_BITS[s.mode], 4);
    push(countOf(t, s), COUNT_BITS[s.mode][r]);
    if (s.mode === 0)
      for (let i = s.from; i < s.to; i += 3) {
        const len = Math.min(3, s.to - i);
        let x = 0;
        for (let j = 0; j < len; j++) x = x * 10 + t.cps[i + j] - 48;
        push(x, len * 3 + 1);
      }
    else if (s.mode === 1) {
      const val = (i: number) => ALNUM_AT[t.cps[i]];
      for (let i = s.from; i < s.to; i += 2)
        if (i + 1 < s.to) push(val(i) * 45 + val(i + 1), 11);
        else push(val(i), 6);
    } else
      for (let i = s.from; i < s.to; i++) {
        const c = t.cps[i];
        if (c < 128) push(c, 8);
        else for (const b of utf8(String.fromCodePoint(c))) push(b, 8);
      }
  }
  // Up to four zero bits end the data; the rest is padding.
  for (let i = Math.ceil((k + 4) / 8), p = 0; i < lay.data; i++, p++) data[i] = p & 1 ? 0x11 : 0xec;

  const g = new Matrix(sizeOf(v));
  drawFixed(g, v);
  place(g, interleave(data, v, level));

  const mask = o.mask ?? bestMask(g, level);
  applyMask(g, mask);
  g.format(level, mask);

  return {
    version: v,
    level,
    mask,
    size: g.n,
    cells: g.cells,
    modes: MODES.filter((_, m) => segs.some((s) => s.mode === m)),
    eci,
    usedBits: bits,
    dataCodewords: lay.data,
    eccCodewords: lay.ecc * lay.blocks,
    blocks: lay.blocks,
  };
}

/**
 * One path through every dark run, drawn as a stroke one module wide along the middle of
 * each row.
 */
export function pathOf(cells: Uint8Array, n: number): string {
  let d = '';
  let px = 0;
  let py = 0;
  for (let y = 0; y < n; y++) {
    const row = y * n;
    let x = 0;
    while (x < n) {
      if (!cells[row + x]) {
        x++;
        continue;
      }
      const s = x;
      while (x < n && cells[row + x]) x++;
      const dx = s - px;
      d += d ? `m${dx}${y === py ? ' 0' : ` ${y - py}`}h${x - s}` : `M${s} ${y}h${x - s}`;
      px = x;
      py = y;
    }
  }
  return d;
}
