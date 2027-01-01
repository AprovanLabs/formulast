// Recursive splitting of text into bounded, overlapping chunks.

const PARAGRAPH = 0;
const LINE = 1;
const SENTENCE = 2;
const WORD = 3;

const WIDE_END = '。！？｡';
const END = '.!?…।';
const CLOSE = `"'”’»)]」』）】〉》`;

export type Chunk = { start: number; end: number; size: number; shared: number };

/** The boundary that lies in the gap between two words. */
function boundary(text: string, from: number, to: number): number {
  let breaks = 0;
  for (let i = from; i < to; i++) {
    const c = text.charCodeAt(i);
    if (c === 10 || c === 0x2028) breaks++;
    else if (c === 0x2029) breaks += 2;
    else if (c === 13) {
      breaks++;
      if (text.charCodeAt(i + 1) === 10) i++;
    }
    if (breaks > 1) return PARAGRAPH;
  }
  if (breaks) return LINE;
  let k = from - 1;
  while (k > 0 && CLOSE.includes(text[k])) k--;
  const c = text[k];
  return END.includes(c) || WIDE_END.includes(c) ? SENTENCE : WORD;
}

export function chunk(
  text: string,
  limit: number,
  overlap: number,
  byWords: boolean,
  most: number,
): { chunks: Chunk[]; total: number } | null {
  // Position of each UTF-16 offset in code points.
  const cp = new Int32Array(text.length + 1);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const d = text.charCodeAt(i + 1);
    if (c >= 0xd800 && c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff) {
      cp[i + 1] = cp[i];
      cp[i + 2] = cp[i] + 1;
      i++;
    } else cp[i + 1] = cp[i] + 1;
  }
  const advance = (i: number, n: number) => {
    const goal = cp[i] + n;
    while (i < text.length && (cp[i] < goal || cp[i - 1] === cp[i])) i++;
    return i;
  };

  // Atoms: words, and in character mode the sentences inside unspaced text.
  const from: number[] = [];
  const to: number[] = [];
  const level: number[] = [];
  const re = /\S+/g;
  let prev = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let a = m.index;
    const b = a + m[0].length;
    let lv = from.length ? boundary(text, prev, a) : PARAGRAPH;
    if (!byWords && /[。！？｡]/.test(m[0]))
      for (let i = a; i < b - 1; i++) {
        if (!WIDE_END.includes(text[i])) continue;
        while (i < b - 1 && (WIDE_END.includes(text[i + 1]) || CLOSE.includes(text[i + 1]))) i++;
        if (i === b - 1) break;
        from.push(a);
        to.push(i + 1);
        level.push(lv);
        a = i + 1;
        lv = SENTENCE;
      }
    from.push(a);
    to.push(b);
    level.push(lv);
    prev = b;
  }
  const n = from.length;
  const span = (i: number, j: number) => (byWords ? j - i : cp[to[j - 1]] - cp[from[i]]);
  const total = n ? span(0, n) : 0;

  // Leaves, each no longer than the limit, except single words that are cut while packing.
  const L: { a: number; b: number; i: number; j: number }[] = [];
  const split = (i: number, j: number, lv: number) => {
    if (j - i > 1 && span(i, j) > limit)
      for (; lv <= WORD; lv++) {
        let s = i;
        for (let k = i + 1; k < j; k++)
          if (level[k] <= lv) {
            split(s, k, lv + 1);
            s = k;
          }
        if (s !== i) {
          split(s, j, lv + 1);
          return;
        }
      }
    L.push({ a: from[i], b: to[j - 1], i, j });
  };
  if (n) split(0, n, PARAGRAPH);

  const measure = (a: number, i: number, b: number, j: number) => (byWords ? j - i : cp[b] - cp[a]);
  const long = (k: number) => measure(L[k].a, L[k].i, L[k].b, L[k].j) > limit;

  const chunks: Chunk[] = [];
  let k = 0;
  let cut = n ? L[0].a : 0; // Where new content starts.
  let a = cut;
  let i = 0;
  let shared = 0;
  while (k < L.length) {
    let e = k;
    let b: number;
    let inside = false;
    if (long(k)) {
      b = cp[L[k].b] - cp[a] <= limit ? L[k].b : advance(a, limit);
      inside = b < L[k].b;
    } else {
      while (e + 1 < L.length && measure(a, i, L[e + 1].b, L[e + 1].j) <= limit) e++;
      b = L[e].b;
    }
    const j = L[e].j;
    chunks.push({ start: a, end: b, size: measure(a, i, b, j), shared });
    if (chunks.length > most) return null;
    if (inside) {
      cut = b;
      shared = Math.min(overlap, cp[b] - cp[L[k].a]);
      a = advance(a, cp[b] - cp[a] - shared);
      i = L[k].i;
      continue;
    }
    k = e + 1;
    if (k === L.length) break;
    const next = L[k];
    // Room taken by the gap and the least new content that must follow.
    const need = long(k) ? cp[next.a] - cp[b] + 1 : measure(b, j, next.b, next.j);
    const room = Math.min(overlap, limit - need);
    cut = next.a;
    let pick = -1;
    if (room > 0) {
      // The earliest fitting start at each boundary level.
      const best = [-1, -1, -1, -1];
      for (let t = j - 1; t > i; t--) {
        if (from[t] <= a || measure(from[t], t, b, j) > room) break;
        best[level[t]] = t;
      }
      for (let lv = 0; lv <= WORD && pick < 0; lv++) pick = best[lv];
    }
    a = pick < 0 ? cut : from[pick];
    i = pick < 0 ? next.i : pick;
    shared = pick < 0 ? 0 : measure(a, i, b, j);
  }
  return { chunks, total };
}
