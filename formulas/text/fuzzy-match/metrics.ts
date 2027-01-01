// String similarity scores in [0, 1] over sequences of small integer ids.

export type Seq = Int32Array;

export function seqOf(s: string): Seq {
  const out = new Int32Array(s.length);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      c = s.codePointAt(i)!;
      if (c > 0xffff) i++;
    }
    out[n++] = c;
  }
  return n === s.length ? out : out.subarray(0, n);
}

/**
 * Turns text into sequences of small ids, so that any alphabet compares as fast as ASCII.
 * Ids below 256 are the Latin-1 characters themselves.
 */
export function encoder() {
  // Prefixed keys on a plain object stay fast with thousands of entries in QuickJS.
  const ids: Record<string, number | undefined> = {};
  let next = 256;
  return {
    size: () => next,
    encode(s: string): Seq {
      const out = seqOf(s);
      for (let i = 0; i < out.length; i++) {
        const c = out[i];
        if (c < 256) continue;
        const key = `_${c}`;
        let id = ids[key];
        if (id === undefined) {
          id = next++;
          ids[key] = id;
        }
        out[i] = id;
      }
      return out;
    },
  };
}

/** A pattern prepared for bit-parallel comparisons. */
export type Pattern = { m: number; seq: Seq; blocks: number; table: Int32Array };

/** `size` is the number of ids in use. A `reuse` pattern is overwritten. */
export function prepare(p: Seq, size = 256, reuse?: Pattern): Pattern {
  const m = p.length;
  const blocks = Math.max(1, (m + 31) >> 5);
  let table: Int32Array;
  if (reuse && reuse.blocks === blocks) {
    table = reuse.table;
    for (let i = 0; i < reuse.m; i++) {
      const c = reuse.seq[i];
      table[c * blocks + (i >> 5)] = 0;
    }
  } else table = new Int32Array(size * blocks);
  for (let i = 0; i < m; i++) table[p[i] * blocks + (i >> 5)] |= 1 << (i & 31);
  return { m, seq: p, blocks, table };
}

export type Scratch = { pv: Int32Array; mv: Int32Array; fa: Int32Array; fb: Int32Array };
/** Working memory for sequences of up to 256 code points. */
export const scratch = (): Scratch => ({
  pv: new Int32Array(8),
  mv: new Int32Array(8),
  fa: new Int32Array(8),
  fb: new Int32Array(8),
});

/** Levenshtein distance by Myers' bit-vector algorithm. */
export function levenshtein(p: Pattern, t: Seq, w: Scratch): number {
  const m = p.m;
  const n = t.length;
  if (!m) return n;
  const table = p.table;
  const top = 1 << ((m - 1) & 31);
  let score = m;
  if (m <= 32) {
    let P = -1;
    let M = 0;
    for (let j = 0; j < n; j++) {
      const eq = table[t[j]];
      const xv = eq | M;
      const xh = (((eq & P) + P) ^ P) | eq;
      let ph = M | ~(xh | P);
      let mh = P & xh;
      if (ph & top) score++;
      else if (mh & top) score--;
      ph = (ph << 1) | 1;
      mh <<= 1;
      P = mh | ~(xv | ph);
      M = ph & xv;
    }
    return score;
  }
  if (m <= 64) {
    let P0 = -1;
    let M0 = 0;
    let P1 = -1;
    let M1 = 0;
    for (let j = 0; j < n; j++) {
      const at = t[j] << 1;
      let eq = table[at];
      let xv = eq | M0;
      let xh = (((eq & P0) + P0) ^ P0) | eq;
      let ph = M0 | ~(xh | P0);
      let mh = P0 & xh;
      const up = ph >>> 31;
      const down = mh >>> 31;
      ph = (ph << 1) | 1;
      P0 = (mh << 1) | ~(xv | ph);
      M0 = ph & xv;
      eq = table[at + 1];
      xv = eq | M1;
      eq |= down;
      xh = (((eq & P1) + P1) ^ P1) | eq;
      ph = M1 | ~(xh | P1);
      mh = P1 & xh;
      if (ph & top) score++;
      else if (mh & top) score--;
      ph = (ph << 1) | up;
      P1 = (mh << 1) | down | ~(xv | ph);
      M1 = ph & xv;
    }
    return score;
  }
  const { pv, mv } = w;
  const blocks = p.blocks;
  for (let b = 0; b < blocks; b++) {
    pv[b] = -1;
    mv[b] = 0;
  }
  const last = blocks - 1;
  for (let j = 0; j < n; j++) {
    const base = t[j] * blocks;
    let up = 1;
    let down = 0;
    for (let b = 0; b <= last; b++) {
      const P = pv[b];
      const M = mv[b];
      let eq = table[base + b];
      const xv = eq | M;
      eq |= down;
      const xh = (((eq & P) + P) ^ P) | eq;
      let ph = M | ~(xh | P);
      const mh = P & xh;
      const shift = b === last ? (m - 1) & 31 : 31;
      const nu = (ph >>> shift) & 1;
      const nd = (mh >>> shift) & 1;
      ph = (ph << 1) | up;
      pv[b] = (mh << 1) | down | ~(xv | ph);
      mv[b] = ph & xv;
      up = nu;
      down = nd;
    }
    score += up - down;
  }
  return score;
}

function bits(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Length of the longest common subsequence, by Hyyrö's bit-vector algorithm. */
export function lcs(p: Pattern, t: Seq, w: Scratch): number {
  const m = p.m;
  if (!m) return 0;
  const table = p.table;
  const n = t.length;
  const mask = m & 31 ? (1 << (m & 31)) - 1 : -1;
  if (m <= 32) {
    let V = -1;
    for (let j = 0; j < n; j++) {
      const u = V & table[t[j]];
      V = (V + u) | 0 | (V & ~u);
    }
    return bits(~V & mask);
  }
  if (m <= 64) {
    let V0 = -1;
    let V1 = -1;
    for (let j = 0; j < n; j++) {
      const at = t[j] << 1;
      const u0 = V0 & table[at];
      const s0 = (V0 + u0) | 0;
      // Carry out of the low word.
      const carry = s0 >>> 0 < V0 >>> 0 ? 1 : 0;
      V0 = s0 | (V0 & ~u0);
      const u1 = V1 & table[at + 1];
      V1 = (V1 + u1 + carry) | 0 | (V1 & ~u1);
    }
    return bits(~V0) + bits(~V1 & mask);
  }
  const v = w.pv;
  const blocks = p.blocks;
  for (let b = 0; b < blocks; b++) v[b] = -1;
  for (let j = 0; j < n; j++) {
    const base = t[j] * blocks;
    let carry = 0;
    for (let b = 0; b < blocks; b++) {
      const V = v[b];
      const u = V & table[base + b];
      const sum = (V + u + carry) | 0;
      carry = sum >>> 0 < V >>> 0 || (carry && sum === V) ? 1 : 0;
      v[b] = sum | (V & ~u);
    }
  }
  let zeros = 0;
  for (let b = 0; b < blocks - 1; b++) zeros += bits(~v[b]);
  return zeros + bits(~v[blocks - 1] & mask);
}

export function editSimilarity(p: Pattern, t: Seq, w: Scratch): number {
  const most = Math.max(p.m, t.length);
  return most ? 1 - levenshtein(p, t, w) / most : 1;
}

/** 1 − indel distance ÷ total length. */
export function indelSimilarity(p: Pattern, t: Seq, w: Scratch): number {
  const all = p.m + t.length;
  return all ? (2 * lcs(p, t, w)) / all : 1;
}

/**
 * Jaro-Winkler similarity. Each character of `a` in turn takes the first free equal
 * character of the pattern within reach.
 */
export function jaroWinkler(a: Seq, p: Pattern, w: Scratch): number {
  const b = p.seq;
  const n = a.length;
  const m = b.length;
  if (!n || !m) return n === m ? 1 : 0;
  const reach = Math.max(0, (Math.max(n, m) >> 1) - 1);
  const table = p.table;
  let hits = 0;
  let swaps = 0;
  if (n <= 32 && m <= 32) {
    let ma = 0;
    let mb = 0;
    const span = reach >= 16 ? -1 : (1 << (2 * reach + 1)) - 1;
    for (let i = 0; i < n; i++) {
      const eq = table[a[i]];
      if (!eq) continue;
      const lo = i - reach;
      const free = eq & ~mb & (reach >= 16 ? -1 : lo >= 0 ? span << lo : span >>> -lo);
      if (free) {
        mb |= free & -free;
        ma |= 1 << i;
        hits++;
      }
    }
    if (!hits) return 0;
    while (ma) {
      if (a[31 - Math.clz32(ma & -ma)] !== b[31 - Math.clz32(mb & -mb)]) swaps++;
      ma &= ma - 1;
      mb &= mb - 1;
    }
  } else {
    const { fa, fb } = w;
    const blocks = p.blocks;
    const na = (n + 31) >> 5;
    fa.fill(0, 0, na);
    fb.fill(0, 0, blocks);
    for (let i = 0; i < n; i++) {
      const base = a[i] * blocks;
      const lo = i > reach ? i - reach : 0;
      const hi = i + reach < m ? i + reach : m - 1;
      for (let k = lo >> 5; k <= hi >> 5 && lo <= hi; k++) {
        let free = table[base + k] & ~fb[k];
        if (!free) continue;
        if (k === lo >> 5) free &= -1 << (lo & 31);
        if (k === hi >> 5 && (hi & 31) !== 31) free &= (1 << ((hi & 31) + 1)) - 1;
        if (free) {
          fb[k] |= free & -free;
          fa[i >> 5] |= 1 << (i & 31);
          hits++;
          break;
        }
      }
    }
    if (!hits) return 0;
    let ka = 0;
    let kb = 0;
    for (let h = 0; h < hits; h++) {
      while (!fa[ka]) ka++;
      while (!fb[kb]) kb++;
      const x = fa[ka];
      const y = fb[kb];
      if (a[(ka << 5) + 31 - Math.clz32(x & -x)] !== b[(kb << 5) + 31 - Math.clz32(y & -y)])
        swaps++;
      fa[ka] = x & (x - 1);
      fb[kb] = y & (y - 1);
    }
  }
  const jaro = (hits / n + hits / m + (hits - (swaps >> 1)) / hits) / 3;
  if (jaro <= 0.7) return jaro;
  let pre = 0;
  const lim = Math.min(4, n, m);
  while (pre < lim && a[pre] === b[pre]) pre++;
  return Math.min(1, jaro + pre * 0.1 * (1 - jaro));
}
