// Estimates how much backtracking a pattern causes on given texts by running
// the same search in a small interpreter that counts its steps.

type Node =
  | { t: 'ch'; src: string; fl: string }
  | { t: 'nil'; src: string; fl: string }
  | { t: 'ref'; ref: string; fl: string }
  | { t: 'grp'; alts: Node[][]; look: string; cap: number }
  | { t: 'rep'; body: Node; min: number; max: number; lazy: boolean };

export type Parsed = { root: Node; names: (string | null)[]; refs: boolean };

export const decode = (n: string) =>
  n.replace(/\\u(?:\{([0-9a-fA-F]+)\}|([0-9a-fA-F]{4}))/g, (_, a, b) =>
    String.fromCodePoint(Number.parseInt(a ?? b, 16)),
  );

/** A forgiving parser for patterns the engine has already accepted. */
export function parse(p: string, flags: string): Parsed {
  const uni = flags.includes('u');
  const named = /\(\?<[^=!]/.test(p);
  const names: (string | null)[] = [];
  let refs = false;
  const total = (
    p.replace(/\\[\s\S]|\[(?:\\[\s\S]|[^\]\\])*\]/g, '').match(/\((?!\?(?:[^<]|<[=!]))/g) || []
  ).length;
  let i = 0;
  let fl = flags.replace(/[^imsu]/g, '');

  const ch = (src: string): Node => ({ t: 'ch', src, fl });

  const escaped = (): Node => {
    const s = i;
    const c = p[i + 1];
    i += 2;
    if (c === 'b' || c === 'B') return { t: 'nil', src: p.slice(s, i), fl };
    if (c === 'k' && (uni || named) && p[i] === '<') {
      i = p.indexOf('>', i) + 1;
      refs = true;
      return { t: 'ref', ref: decode(p.slice(s + 3, i - 1)), fl };
    }
    if (c >= '1' && c <= '9') {
      while (p[i] >= '0' && p[i] <= '9') i++;
      const d = p.slice(s + 1, i);
      if (Number(d) <= total) {
        refs = true;
        return { t: 'ref', ref: `#${Number(d)}`, fl };
      }
      // Without the u flag, a reference to a missing group stands for one character.
      i = s + 2;
      if (c < '8') while (i < s + (c < '4' ? 4 : 3) && p[i] >= '0' && p[i] <= '7') i++;
      return ch(p.slice(s, i));
    }
    if (uni && (c === 'p' || c === 'P' || (c === 'u' && p[i] === '{'))) i = p.indexOf('}', i) + 1;
    else if (c === 'u' && /^[0-9a-fA-F]{4}/.test(p.slice(i, i + 4))) {
      i += 4;
      if (uni && /^\\u[dD][c-fC-F]/.test(p.slice(i, i + 5)) && /^\\u[dD][89abAB]/.test(p.slice(s)))
        i += 6;
    } else if (c === 'x' && /^[0-9a-fA-F]{2}/.test(p.slice(i, i + 2))) i += 2;
    else if (c === 'c' && /[a-zA-Z]/.test(p[i] ?? '')) i++;
    else if (c === '0') while (!uni && p[i] >= '0' && p[i] <= '7' && i < s + 4) i++;
    else if (uni && p.codePointAt(s + 1)! > 0xffff) i++;
    return ch(p.slice(s, i));
  };

  const cls = (): Node => {
    const s = i++;
    while (i < p.length && p[i] !== ']') i += p[i] === '\\' ? 2 : 1;
    i++;
    return ch(p.slice(s, i));
  };

  const quant = (body: Node): Node => {
    const c = p[i];
    let min = 0;
    let max = 0;
    if (c === '*') max = Infinity;
    else if (c === '+') {
      min = 1;
      max = Infinity;
    } else if (c === '?') max = 1;
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(p.slice(i));
      if (!m) return body;
      i += m[0].length - 1;
      min = Number(m[1]);
      max = m[2] === undefined ? min : m[3] === '' ? Infinity : Number(m[3]);
    } else return body;
    i++;
    const lazy = p[i] === '?';
    if (lazy) i++;
    return { t: 'rep', body, min, max, lazy };
  };

  const alts = (): Node[][] => {
    const out: Node[][] = [[]];
    while (i < p.length && p[i] !== ')') {
      const c = p[i];
      let n: Node;
      if (c === '|') {
        out.push([]);
        i++;
        continue;
      }
      if (c === '(') {
        i++;
        let look = '';
        let cap = 0;
        const outer = fl;
        const m = /^\?(<?[=!]|<([^>]*)>|([a-z-]*)?:)/.exec(p.slice(i));
        if (!m) cap = names.push(null);
        else {
          i += m[0].length;
          if (m[2] !== undefined) cap = names.push(m[2]);
          else if (/[=!]$/.test(m[1])) look = m[1];
          else if (m[3]) {
            const [on, off = ''] = m[3].split('-');
            for (const x of on) if (!fl.includes(x)) fl += x;
            for (const x of off) fl = fl.replace(x, '');
          }
        }
        n = { t: 'grp', alts: alts(), look, cap };
        fl = outer;
        i++;
      } else if (c === '[') n = cls();
      else if (c === '\\') {
        if (p[i + 1] === 'c' && !/[a-zA-Z]/.test(p[i + 2] ?? '')) {
          // A lone backslash before c is a literal backslash.
          out[out.length - 1].push(ch('\\\\'));
          i++;
          continue;
        }
        n = escaped();
      } else if (c === '^' || c === '$') {
        n = { t: 'nil', src: c, fl };
        i++;
      } else {
        const len = uni && p.codePointAt(i)! > 0xffff ? 2 : 1;
        n = ch(p.slice(i, i + len));
        i += len;
      }
      out[out.length - 1].push(quant(n));
    }
    return out;
  };
  return { root: { t: 'grp', alts: alts(), look: '', cap: 0 }, names, refs };
}

/** Largest product of nested repeat counts. */
export function repeatProduct(n: Node): number {
  if (n.t === 'rep') {
    const k = n.max === Infinity ? Math.max(1, n.min) : Math.max(1, n.max);
    return Math.min(1e12, k * repeatProduct(n.body));
  }
  if (n.t !== 'grp') return 1;
  let most = 1;
  for (const a of n.alts) for (const x of a) most = Math.max(most, repeatProduct(x));
  return most;
}

// Instructions, four numbers each.
const [DONE, CHAR, FORK, JUMP, MANY, TEST, MARK, BACK, LOOP, NEXT, SAVE, REF, LOOK] = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
];
// Stack frames below zero. Others resume at that instruction.
const [GIVE, TAKE, UNDO, LEFT] = [-1, -2, -3, -4];
const INF = 1e9;
const CUT = -2;
const FUEL = 4000;
const EACH = 800;
const WIN = 48;
const PROBE = 2000;

const nullable = (n: Node): boolean =>
  n.t === 'ch'
    ? false
    : n.t === 'rep'
      ? n.min === 0 || nullable(n.body)
      : n.t !== 'grp' || n.look !== '' || n.alts.some((a) => a.every(nullable));

const walk = (n: Node, f: (n: Node) => void) => {
  f(n);
  if (n.t === 'rep') walk(n.body, f);
  else if (n.t === 'grp') for (const a of n.alts) for (const x of a) walk(x, f);
};

/**
 * Estimates the backtracking steps needed to run the pattern on each text.
 * Gives up soon after the estimate passes `limit`.
 */
export function estimate(parsed: Parsed, flags: string, texts: string[], limit: number): number {
  const uni = flags.includes('u');
  const global = flags.includes('g');
  const sticky = flags.includes('y');
  const refs = parsed.refs;

  let behind = false;
  walk(parsed.root, (n) => {
    if (n.t === 'grp' && n.look[0] === '<') behind = true;
  });
  // Each distinct character gets a number. 0 surrounds every text, and 1
  // stands for all characters past the first 200.
  let size = 4 * WIN + 1;
  for (const t of texts) size += t.length + 1;
  const T = new Int32Array(behind ? 2 * size : size);
  const chars = ['', '\ufffd'];
  const low = new Int32Array(128);
  const high: Record<string, number> = {};
  let rest = '';
  const spans: number[] = [];
  let at = 1;
  for (const t of texts) {
    spans.push(at);
    for (let i = 0; i < t.length; i++) {
      let c = t.charCodeAt(i);
      let id = c < 128 ? low[c] : 0;
      if (id === 0) {
        if (uni && c > 0xd7ff) {
          c = t.codePointAt(i)!;
          if (c > 0xffff) i++;
        }
        id = high[`_${c}`] || 0;
        if (id === 0) {
          const ch = String.fromCodePoint(c);
          if (c < 128 || chars.length < 200) id = chars.push(ch) - 1;
          else {
            id = 1;
            if (rest.length < 64) rest += ch;
          }
          if (c < 128) low[c] = id;
          else if (id > 1) high[`_${c}`] = id;
        }
      }
      T[at++] = id;
    }
    spans.push(at++);
  }
  if (rest) chars[1] = rest[0];
  // Room for shortened copies, then a mirrored copy for lookbehind.
  const M = 2 * size;
  if (behind) for (let i = 0; i < at; i++) T[M - 1 - i] = T[i];

  const K = chars.length;
  const joined = chars.slice(2).join('');
  const where: number[] = [];
  for (let i = 2; i < K; i++) for (let j = 0; j < chars[i].length; j++) where.push(i);
  // oks[a][id] says whether atom a accepts character id.
  const oks: Uint8Array[] = [];
  const seen = new Map<string, number>();
  const atom = (n: { src: string; fl: string }) => {
    const fl = n.fl.replace('m', '');
    const key = `${fl}/${n.src}`;
    let a = seen.get(key);
    if (a === undefined) {
      const ok = new Uint8Array(K);
      try {
        const re = new RegExp(n.src, `${fl}g`);
        for (let m = re.exec(joined); m?.[0]; m = re.exec(joined)) ok[where[m.index]] = 1;
        re.lastIndex = 0;
        if (rest && re.test(rest)) ok[1] = 1;
      } catch {
        ok.fill(1, 1);
      }
      a = oks.push(ok) - 1;
      seen.set(key, a);
    }
    return a;
  };

  const P: number[] = [];
  const X: number[] = []; // fifth operand
  const D: number[] = []; // mark that must lie behind for the cost ahead to be reusable; -2 never
  let dep = -1;
  const emit = (op: number, a = 0, b = 0, c = 0, x = 0) => {
    X.push(x);
    D.push(dep);
    return P.push(op, a, b, c) - 4;
  };
  let nregs = 2 * parsed.names.length + 2;
  let room = 400;
  const sets: number[][] = [];
  const later: [number, Node[][], boolean][] = [];
  const bare = (n: Node): Node =>
    n.t === 'grp' && !n.look && !(refs && n.cap) && n.alts.length === 1 && n.alts[0].length === 1
      ? bare(n.alts[0][0])
      : n;
  const weight = (n: Node) => {
    let w = 0;
    walk(n, () => w++);
    return w;
  };
  const seq = (l: Node[], back: boolean) => {
    for (let i = 0; i < l.length; i++) gen(l[back ? l.length - 1 - i : i], back);
  };
  const alts = (l: Node[][], back: boolean) => {
    const out: number[] = [];
    l.forEach((a, i) => {
      const last = i === l.length - 1;
      const f = last ? 0 : emit(FORK);
      seq(a, back);
      if (!last) {
        out.push(emit(JUMP));
        P[f + 1] = P.length;
      }
    });
    for (const j of out) P[j + 1] = P.length;
  };
  /** `times` optional passes, or endless ones when times is INF. */
  const opt = (body: Node, times: number, lazy: number, back: boolean) => {
    const heads: number[] = [];
    const outer = dep;
    const r = nullable(body) ? nregs++ : -1;
    for (let i = 0; i < times; i++) {
      const h = emit(FORK, 0, lazy);
      heads.push(h);
      if (r >= 0) {
        emit(MARK, r);
        if (outer !== -2) dep = r;
      }
      gen(body, back);
      dep = outer;
      if (times === INF) {
        emit(BACK, h, r);
        break;
      }
      if (r >= 0) emit(BACK, -1, r);
    }
    for (const h of heads) P[h + 1] = P.length;
  };
  function gen(node: Node, back: boolean): void {
    const n = bare(node);
    switch (n.t) {
      case 'ch':
        emit(CHAR, atom(n));
        return;
      case 'nil': {
        const k = ['^', '$', '\\b', '\\B'].indexOf(n.src);
        emit(TEST, k + ((k < 2 ? n.fl.includes('m') : uni && n.fl.includes('i')) ? 4 : 0));
        return;
      }
      case 'ref': {
        const s: number[] = [];
        parsed.names.forEach((x, i) => {
          if (n.ref === `#${i + 1}` || (x !== null && decode(x) === n.ref)) s.push(i + 1);
        });
        emit(REF, sets.push(s) - 1, n.fl.includes('i') ? 1 : 0);
        return;
      }
      case 'grp': {
        if (n.look) {
          const b = n.look.length > 1;
          later.push([emit(LOOK, 0, n.look.endsWith('!') ? 1 : 0, b ? 1 : 0), n.alts, b]);
          return;
        }
        const keep = refs && n.cap;
        if (keep) emit(SAVE, 2 * n.cap);
        alts(n.alts, back);
        if (keep) emit(SAVE, 2 * n.cap + 1);
        return;
      }
    }
    const { min } = n;
    const max = Math.min(n.max, INF);
    const lazy = n.lazy ? 1 : 0;
    const body = bare(n.body);
    if (max === 0) return;
    if (max === 1 && min === 1) gen(body, back);
    else if (body.t === 'ch') {
      emit(MANY, atom(body), min, max, lazy);
      if (max > 1 && depth > deepest) {
        deepest = depth;
        driver = atom(body);
      }
    } else if (body.t === 'grp' && body.look) {
      gen(body, back);
      // The engine still evaluates an optional lookahead, then ignores it.
      if (min === 0) P[P.length - 2] = 2;
    } else repeat(body, min, max, lazy, back);
  }
  function repeat(body: Node, min: number, max: number, lazy: number, back: boolean) {
    depth++;
    const copies = max === INF ? min : max;
    const cost = copies * (weight(body) + 2);
    if (copies <= 1 || cost <= room) {
      if (copies > 1) room -= cost;
      for (let i = 0; i < min; i++) gen(body, back);
      if (max > min) opt(body, max === INF ? INF : max - min, lazy, back);
    } else {
      const r = nregs;
      nregs += 3;
      emit(MARK, r, 1);
      const outer = dep;
      dep = -2;
      const h = emit(LOOP, r, min, max, lazy);
      gen(body, back);
      emit(NEXT, h);
      dep = outer;
      loops[h >> 2] = P.length;
    }
    depth--;
  }
  // The most deeply repeated character, used to find long stretches.
  let depth = 0;
  let deepest = -1;
  let driver = -1;
  const loops: number[] = [];
  gen(parsed.root, false);
  emit(DONE);
  const rev: number[] = [];
  for (let i = 0; i < later.length; i++) {
    const [k, l, b] = later[i];
    P[k + 1] = P.length;
    alts(l, b);
    emit(DONE, 1);
    if (b) for (let j = P[k + 1]; j < P.length; j += 4) rev[j >> 2] = 1;
  }

  // Per character: 1 for word characters, 2 for those added by iu, 4 for line breaks.
  const kind = chars.map((c, i) =>
    !i
      ? 0
      : (/\w/.test(c) ? 1 : 0) |
        (/[\u017f\u212a]/.test(c) ? 2 : 0) |
        (/[\n\r\u2028\u2029]/.test(c) ? 4 : 0),
  );
  const holds = (k: number, p: number): boolean => {
    const a = T[p - 1];
    const b = T[p];
    if ((k & 3) < 2) {
      const x = k & 1 ? b : a;
      return x === 0 || (k > 3 && (kind[x] & 4) > 0);
    }
    const w = k > 3 ? 3 : 1;
    return ((kind[a] & w) > 0 !== (kind[b] & w) > 0) !== ((k & 1) === 1);
  };

  // What must hold right after each simple repeat: an atom, or -10 - a test.
  const F = new Int32Array(P.length >> 2).fill(-1);
  for (let k = 0; k < P.length; k += 4) {
    if (P[k] !== MANY) continue;
    let j = k + 4;
    for (let h = 0; h < 6 && (P[j] === JUMP || P[j] === SAVE); h++)
      j = P[j] === JUMP ? P[j + 1] : j + 4;
    if (P[j] === CHAR || (P[j] === MANY && P[j + 2] > 0)) F[k >> 2] = P[j + 1];
    else if (P[j] === TEST && !rev[k >> 2]) F[k >> 2] = -10 - P[j + 1];
  }

  let fuel = 0;
  let budget = FUEL;
  const charge = (n: number) => {
    budget -= n >> 3;
    fuel -= Math.min(n >> 3, 20);
  };
  let work = 0;
  // Caches of the latest answers, which nearby starts tend to share.
  const runA = new Int32Array(oks.length);
  const runB = new Int32Array(oks.length).fill(-1);
  const runEnd = (a: number, p: number) => {
    if (p >= runA[a] && p <= runB[a]) return runB[a];
    const ok = oks[a];
    let e = p;
    while (ok[T[e]]) e++;
    charge(e - p);
    runA[a] = p;
    runB[a] = e;
    return e;
  };
  // Remembers, per follower and direction, a stretch [from, to) with no fit and what ended it.
  const G = new Int32Array((oks.length + 8) * 6);
  const near = (f: number, p: number, to: number, d: number) => {
    const ok = f >= 0 ? oks[f] : null;
    if (ok ? ok[T[p]] : holds(-10 - f, p)) return p;
    const g = (f >= 0 ? f : oks.length - 10 - f) * 6 + (d > 0 ? 3 : 0);
    let q = p;
    let from = p;
    if ((p - G[g]) * d >= 0 && (G[g + 1] - p) * d > 0) {
      from = G[g];
      q = G[g + 1];
      if ((to - q) * d < 0) return -1;
      if (G[g + 2]) return q;
    }
    const q0 = q;
    if (ok) while ((to - q) * d >= 0 && ok[T[q]] === 0) q += d;
    else while ((to - q) * d >= 0 && !holds(-10 - f, q)) q += d;
    const n = (q - q0) * d;
    charge(n);
    const hit = (to - q) * d >= 0;
    if (n > 4 || from !== p) {
      G[g] = from;
      G[g + 1] = q;
      G[g + 2] = hit ? 1 : 0;
    }
    return hit ? q : -1;
  };
  const forget = () => {
    runB.fill(-1);
    G.fill(0);
  };

  const R = new Int32Array(nregs).fill(-1);
  // No step pushes more than three frames.
  const S = new Int32Array(12 * PROBE);
  let sp = 0;
  const push = (a: number, b: number, c = 0, d = 0) => {
    S[sp] = a;
    S[sp + 1] = b;
    S[sp + 2] = c;
    S[sp + 3] = d;
    sp += 4;
  };
  const set = (r: number, v: number) => {
    push(UNDO, r, R[r]);
    R[r] = v;
  };
  const same = (x: number, y: number, ci: number) =>
    x === y || (ci > 0 && y > 0 && chars[x].toUpperCase() === chars[y].toUpperCase());

  let far = 0;
  let moved = 0; // work when `far` last grew
  let hot = 0;
  const reach = (p: number, back: boolean) => {
    if (p > far && !back) {
      far = p;
      moved = work;
    }
  };
  let stop = INF;
  // While probing, every path is followed and the cost from each fork is remembered.
  let memo: Float64Array | null = null;
  let width = 0;
  const site = new Int32Array(P.length >> 2).fill(-1);
  let sites = 0;
  for (let k = 0; k < P.length; k += 4)
    if (P[k] === LOOK || ((P[k] === FORK || P[k] === MANY) && D[k >> 2] !== -2))
      site[k >> 2] = sites++;
  const opened: number[] = [];

  const exec = (pc: number, pos: number, back: boolean): number => {
    const base = sp;
    for (;;) {
      run: for (;;) {
        if (--fuel < 0 || ++work > stop) {
          hot = back ? M - pos : pos;
          return CUT;
        }
        const op = P[pc];
        if (op === CHAR) {
          if (oks[P[pc + 1]][T[pos]] === 0) break;
          pos++;
          pc += 4;
          continue;
        }
        if (memo !== null) {
          const i = pc >> 2;
          if (site[i] >= 0 && op !== LOOK && (D[i] < 0 || R[D[i]] !== pos)) {
            const key = site[i] * width + (back ? M - pos : pos) - at;
            if (memo[key] > 0) {
              work += memo[key];
              break;
            }
            opened.push(work);
            push(LEFT, key);
          }
        }
        if (op === FORK) {
          const lazy = P[pc + 2];
          push(lazy ? pc + 4 : P[pc + 1], pos);
          pc = lazy ? P[pc + 1] : pc + 4;
        } else if (op === BACK) {
          const r = P[pc + 2];
          if (r >= 0 && R[r] === pos) break;
          reach(pos, back);
          pc = P[pc + 1] < 0 ? pc + 4 : P[pc + 1];
        } else if (op === JUMP) pc = P[pc + 1];
        else if (op === MANY) {
          const a = P[pc + 1];
          const lo = pos + P[pc + 2];
          const f = F[pc >> 2];
          const lazy = X[pc >> 2];
          if (lazy && f === -1) {
            const ok = oks[a];
            while (pos < lo && ok[T[pos]]) pos++;
            if (pos < lo) break;
            work += P[pc + 2];
            if (P[pc + 3] > P[pc + 2] && ok[T[pos]])
              push(TAKE, pc, pos + 1, pos - P[pc + 2] + P[pc + 3]);
            pc += 4;
            continue;
          }
          let e = runEnd(a, pos);
          if (e < lo) {
            work += e - pos;
            break;
          }
          if (e - pos > P[pc + 3]) e = pos + P[pc + 3];
          const d = lazy ? 1 : -1;
          const from = lazy ? lo : e;
          const to = lazy ? e : lo;
          const q = f === -1 ? from : near(f, from, to, d);
          const end = q < 0 ? to : q;
          work += lazy ? end - pos : (e - pos) / 2 + e - end;
          reach(lazy ? end : e, back);
          if (q < 0) break;
          if (q !== to) push(lazy ? TAKE : GIVE, pc, q + d, to);
          pos = q;
          pc += 4;
        } else if (op === TEST) {
          if (!holds(P[pc + 1], back ? M - pos : pos)) break;
          pc += 4;
        } else if (op === DONE) {
          if (memo !== null && !P[pc + 1]) break;
          return pos;
        } else if (op === MARK) {
          set(P[pc + 1], P[pc + 2] ? 0 : pos);
          pc += 4;
        } else if (op === LOOP) {
          const r = P[pc + 1];
          const out = loops[pc >> 2];
          if (R[r] >= P[pc + 3]) pc = out;
          else {
            set(r + 1, pos);
            pc += 4;
            if (R[r] < P[pc - 2]) R[r + 2] = sp;
            else if (X[(pc >> 2) - 1]) {
              push(pc, pos);
              pc = out;
            } else push(out, pos);
          }
        } else if (op === NEXT) {
          const h = P[pc + 1];
          const r = P[h + 1];
          let n = R[r] + 1;
          if (R[r + 1] === pos) {
            if (n > P[h + 2]) break;
            // An empty pass that left no choice behind repeats unchanged.
            let i = R[r + 2];
            while (i < sp && S[i] === UNDO) i += 4;
            if (i === sp) {
              work += P[h + 2] - n;
              n = P[h + 2];
            }
          }
          set(r, n);
          reach(pos, back);
          pc = h;
        } else if (op === SAVE) {
          set(P[pc + 1], back ? M - pos : pos);
          pc += 4;
        } else if (op === REF) {
          let a = 0;
          let n = 0;
          for (const g of sets[P[pc + 1]])
            if (R[2 * g] >= 0 && R[2 * g + 1] >= 0) {
              a = Math.min(R[2 * g], R[2 * g + 1]);
              n = Math.abs(R[2 * g] - R[2 * g + 1]);
            }
          const b = back ? M - pos - n : pos;
          for (let i = 0; i < n; i++)
            if (b < 1 || !same(T[a + i], T[b + i], P[pc + 2])) {
              work += i;
              break run;
            }
          work += n;
          fuel -= n >> 2;
          pos += n;
          pc += 4;
        } else {
          const abs = back ? M - pos : pos;
          const inner = P[pc + 3] === 1;
          const mark = sp;
          const depth = opened.length;
          const key = memo !== null ? site[pc >> 2] * width + abs - at : 0;
          const known = memo !== null ? memo[key] : 0;
          let got = known > 0 ? 0 : -1;
          if (known) work += Math.abs(known);
          else {
            const w0 = work;
            got = exec(P[pc + 1], inner ? M - abs : abs, inner);
            if (got === CUT) return CUT;
            if (memo !== null) memo[key] = (work - w0 + 1) * (got >= 0 ? 1 : -1);
          }
          const neg = P[pc + 2];
          if (got >= 0) {
            opened.length = depth;
            let w = mark;
            if (refs)
              for (let i = neg ? sp - 4 : mark; i >= mark && i < sp; ) {
                if (S[i] === UNDO) {
                  if (neg) R[S[i + 1]] = S[i + 2];
                  else {
                    S.copyWithin(w, i, i + 4);
                    w += 4;
                  }
                }
                i += neg ? -4 : 4;
              }
            sp = w;
          }
          if ((got >= 0 ? 1 : 0) === neg) break;
          pc += 4;
        }
      }
      reach(pos, back);
      for (;;) {
        if (sp === base) return -1;
        sp -= 4;
        const k = S[sp];
        if (k >= 0) {
          pc = k;
          pos = S[sp + 1];
          break;
        }
        if (k === UNDO) {
          R[S[sp + 1]] = S[sp + 2];
          continue;
        }
        if (k === LEFT) {
          memo![S[sp + 1]] = work - opened.pop()! + 1;
          continue;
        }
        const i = S[sp + 1];
        const d = k === GIVE ? -1 : 1;
        const to = S[sp + 3];
        const f = F[i >> 2];
        let q = S[sp + 2];
        if (f !== -1) {
          const r = near(f, q, to, d);
          work += ((r < 0 ? to : r) - q) * d + 1;
          if (r < 0) continue;
          q = r;
        }
        reach(q, back);
        if (q !== to && (f !== -1 || d < 0 || oks[P[i + 1]][T[q]])) {
          S[sp + 2] = q + d;
          sp += 4;
        }
        pc = i + 4;
        pos = q;
        break;
      }
    }
  };

  // Characters that can begin a match, and all characters the pattern can consume.
  const first = new Uint8Array(K);
  const any = new Uint8Array(K);
  for (const ok of oks) for (let i = 1; i < K; i++) any[i] |= ok[i];
  let open = false;
  const lead = (n: Node): boolean => {
    if (n.t === 'ch') {
      const ok = oks[atom(n)];
      for (let i = 1; i < K; i++) first[i] |= ok[i];
      return false;
    }
    if (n.t === 'rep') return n.max === 0 || lead(n.body) || n.min === 0;
    if (n.t !== 'grp') return true;
    if (n.look) {
      walk(n, (x) => {
        if (x.t === 'rep' || x.t === 'ref') open = true;
      });
      return true;
    }
    let pass = false;
    for (const a of n.alts) if (a.every(lead)) pass = true;
    return pass;
  };
  if (lead(parsed.root)) open = true;
  const top = bare(parsed.root);
  const pinned = (n: Node | undefined) => {
    const x = n && bare(n);
    return !!x && x.t === 'nil' && x.src === '^' && !x.fl.includes('m');
  };
  const once =
    sticky || pinned(top) || (top.t === 'grp' && !top.look && top.alts.every((a) => pinned(a[0])));

  let lo = 0;
  let hi = 0;
  let end = -1;
  const go = (s: number, f: number, cap: number) => {
    sp = 0;
    if (refs) R.fill(-1);
    far = s;
    moved = 0;
    work = 0;
    fuel = f;
    stop = cap;
    const e = exec(0, s, false);
    budget -= f - fuel + 4;
    return e;
  };

  let won = false;
  let h = 0;
  let limitHere = 0;
  /** Cost from `s` when [s, z) is cut down to `w` characters. With `all`, every path counts. */
  const probe = (s: number, z: number, w: number, all: boolean) => {
    let b = at + 1;
    const pre = Math.min(s - lo, 8);
    const post = Math.min(hi - z, 8);
    if (s - lo > pre) T[b++] = T[s - pre - 1];
    for (let i = s - pre; i < s; i++) T[b++] = T[i];
    const start = b;
    if (w >= z - s) for (let i = s; i < z; i++) T[b++] = T[i];
    else {
      // Join the start to a later stretch, cutting where their characters line up.
      const late = h >= s + w;
      let head = late ? w >> 2 : w - 16;
      const j = late ? Math.min(z - (w - head), Math.max(s + head, h - (w >> 2))) : z - 16;
      let best = -1;
      for (let o = 0, h0 = head; o < 12; o++) {
        let m = 0;
        for (let i = -3; i < 3; i++) if (T[s + h0 - o + i] === T[j + i]) m++;
        if (m > best) {
          best = m;
          head = h0 - o;
        }
      }
      for (let i = 0; i < head; i++) T[b++] = T[s + i];
      for (let i = j; i < j + w - head && i < z; i++) T[b++] = T[i];
    }
    for (let i = 0; i < post; i++) T[b++] = T[z + i];
    T[b] = 0;
    if (behind) for (let i = at; i <= b; i++) T[M - 1 - i] = T[i];
    forget();
    if (all) {
      width = b - at + 1;
      memo = new Float64Array(sites * width);
      opened.length = 0;
    }
    const e = go(start, all ? PROBE : EACH, limitHere);
    memo = null;
    forget();
    won = e >= 0;
    return e === CUT && work <= limitHere ? -1 : work;
  };

  let reachZ = 0;
  let lastZ = -1;
  let lastS = 0;
  let lastC = 0;
  let lastK = 1;
  const guess = (s: number, cap: number): number => {
    const spent = work;
    won = false;
    limitHere = cap;
    const going = spent - moved < EACH / 2;
    h = going || hot < s + WIN ? s : Math.max(hot, s + 2 * WIN);
    const seenTo = Math.max(1, far - s);
    let z = far;
    if (going) while (z < hi && any[T[z]]) z++;
    const len = z - s;
    reachZ = z;
    // Nearby starts that run into the same end cost about the same.
    if (z === lastZ && s > lastS && lastZ - lastS > 2 * WIN)
      return Math.max(spent, lastC * (len / (lastZ - lastS)) ** lastK);
    const w = Math.min(len, 2 * WIN);
    const scale = len / Math.max(w, 1);
    if (going || refs) {
      const c = probe(s, z, w, false);
      if (c >= 0 && won) return Math.max(spent, c * scale);
      won = false;
      if (refs)
        return c < 0 || (!going && spent > 20 * (len + 10))
          ? cap + 1
          : Math.max(spent, (spent * len) / seenTo);
    }
    if (len <= 2 * WIN) {
      const c = probe(s, z, len, true);
      return c < 0 ? cap + 1 : Math.max(c, spent);
    }
    let v = WIN;
    let c2 = probe(s, z, 2 * v, true);
    while (c2 < 0 && v > 24) {
      v >>= 1;
      c2 = probe(s, z, 2 * v, true);
    }
    if (c2 < 0) return cap + 1;
    if (c2 > cap) return c2;
    const c1 = Math.max(1, probe(s, z, v, true));
    lastK = Math.min(8, Math.max(1, Math.log2(c2 / c1)));
    lastC = Math.max(spent, c2 * (len / (2 * v)) ** lastK);
    lastZ = z;
    lastS = s;
    return lastC;
  };

  let guesses = 0;
  const attempt = (s: number, cap: number) => {
    end = go(s, EACH, cap);
    if (end !== CUT || work > cap) return work;
    const spent = work;
    if (guesses >= 6 && !(far === lastZ && s > lastS)) {
      end = -1;
      return spent - moved < EACH / 2 ? spent * 2 : spent * 20;
    }
    guesses++;
    const w = guess(s, cap);
    end = won ? reachZ : -1;
    return w;
  };

  let total = 0;
  let done = false;
  const seek = (s: number) => {
    if (open || once) return s;
    while (s < hi && !first[T[s]]) s++;
    return s < hi ? s : hi + 1;
  };
  /** Tries starts from s up to `to` while the budget lasts, and returns where it stopped. */
  const sweep = (s: number, to: number, floor: number) => {
    while (s < to) {
      total += attempt(s, limit - total);
      if (total > limit || (end >= 0 ? !global : once) || (once && !sticky)) {
        done = true;
        return to;
      }
      s = seek(end > s ? end : s + 1);
      if (budget < floor) break;
    }
    return s;
  };

  // Longest texts first, so that a cut-short survey has seen the likeliest trouble.
  const order = texts.map((_, i) => 2 * i);
  if (order.length > 1) order.sort((x, y) => spans[y + 1] - spans[y] - (spans[x + 1] - spans[x]));
  let covered = 0;
  for (let n = 0; n < order.length; n++) {
    const t = order[n];
    lo = spans[t];
    hi = spans[t + 1];
    if (n > 0 && budget < 0) return total * Math.sqrt(at / covered);
    covered += hi - lo + 1;
    done = false;
    lastZ = -1;
    const mine = order.length > 1 ? Math.max(400, budget / Math.min(4, order.length - n)) : budget;
    const s = sweep(seek(lo), hi + 1, budget - mine * 0.5);
    if (total > limit) break;
    if (done || s > hi) continue;
    // Look at the longest stretch of repeated characters, then sample the rest.
    if (order.length === 1) {
      const run = oks[driver];
      let best = 16;
      let from = -1;
      if (run)
        for (let i = s, r = s; i <= hi; i++)
          if (i === hi || !run[T[i]]) {
            if (i - r > best) {
              best = i - r;
              from = r;
            }
            r = i + 1;
          }
      if (from >= 0 && seek(from) <= hi) total += attempt(seek(from), limit - total);
    }
    const parts = order.length > 1 ? 2 : 6;
    const step = (hi + 1 - s) / parts;
    const each = Math.max(100, (mine * 0.5) / parts);
    for (let i = 0; i < parts && !done && total <= limit; i++) {
      const a = Math.floor(s + i * step);
      const b = Math.floor(s + (i + 1) * step);
      if (b <= a) continue;
      const before = total;
      const q = sweep(seek(a), b, budget - each);
      if (q < b) total += ((total - before) * (b - q)) / Math.max(1, q - a);
    }
    if (total > limit) break;
  }
  return total;
}
