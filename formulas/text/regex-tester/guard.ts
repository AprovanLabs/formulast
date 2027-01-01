// Estimates how much backtracking a pattern may cause on a given text.

type Node =
  | { t: 'ch'; src: string }
  | { t: 'nil'; src: string }
  | { t: 'ref' }
  | { t: 'grp'; alts: Node[][]; look: '' | 'ahead' | 'behind' }
  | { t: 'rep'; body: Node; min: number; max: number };

export type Parsed = { root: Node; names: (string | null)[] };

/** A forgiving parser for patterns the engine has already accepted. */
export function parse(p: string, flags: string): Parsed {
  const uni = flags.includes('u');
  const named = /\(\?<[^=!]/.test(p);
  const names: (string | null)[] = [];
  let i = 0;

  const escaped = (): Node => {
    const s = i;
    const c = p[i + 1];
    i += 2;
    if (c === 'b' || c === 'B') return { t: 'nil', src: p.slice(s, i) };
    if (c === 'k' && (uni || named) && p[i] === '<') {
      i = p.indexOf('>', i) + 1;
      return { t: 'ref' };
    }
    if (c >= '1' && c <= '9') {
      while (p[i] >= '0' && p[i] <= '9') i++;
      return { t: 'ref' };
    }
    if ((c === 'p' || c === 'P') && uni) i = p.indexOf('}', i) + 1;
    else if (c === 'u' && p[i] === '{' && uni) i = p.indexOf('}', i) + 1;
    else if (c === 'u' && /^[0-9a-fA-F]{4}/.test(p.slice(i, i + 4))) {
      i += 4;
      if (uni && /^\\u[dD][c-fC-F]/.test(p.slice(i, i + 5)) && /^\\u[dD][89abAB]/.test(p.slice(s)))
        i += 6;
    } else if (c === 'x' && /^[0-9a-fA-F]{2}/.test(p.slice(i, i + 2))) i += 2;
    else if (c === 'c' && /[a-zA-Z]/.test(p[i] ?? '')) i++;
    else if (c === '0') while (!uni && p[i] >= '0' && p[i] <= '7') i++;
    else if (uni && p.codePointAt(s + 1)! > 0xffff) i++;
    return { t: 'ch', src: p.slice(s, i) };
  };

  const cls = (): Node => {
    const s = i++;
    while (i < p.length && p[i] !== ']') i += p[i] === '\\' ? 2 : 1;
    i++;
    return { t: 'ch', src: p.slice(s, i) };
  };

  const quant = (): [number, number] | null => {
    const c = p[i];
    let q: [number, number] | null = null;
    if (c === '*') q = [0, Infinity];
    else if (c === '+') q = [1, Infinity];
    else if (c === '?') q = [0, 1];
    if (q) i++;
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(p.slice(i));
      if (m) {
        i += m[0].length;
        const lo = Number(m[1]);
        q = [lo, m[2] === undefined ? lo : m[3] === '' ? Infinity : Number(m[3])];
      }
    }
    if (q && p[i] === '?') i++;
    return q;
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
        let look: '' | 'ahead' | 'behind' = '';
        if (p[i] !== '?') names.push(null);
        else {
          const d = p[i + 1];
          if (d === '=' || d === '!') {
            look = 'ahead';
            i += 2;
          } else if (d === '<' && (p[i + 2] === '=' || p[i + 2] === '!')) {
            look = 'behind';
            i += 3;
          } else if (d === '<') {
            const e = p.indexOf('>', i);
            names.push(p.slice(i + 2, e));
            i = e + 1;
          } else i = p.indexOf(':', i) + 1;
        }
        n = { t: 'grp', alts: alts(), look };
        i++;
      } else if (c === '[') n = cls();
      else if (c === '\\') n = escaped();
      else if (c === '^' || c === '$') {
        n = { t: 'nil', src: c };
        i++;
      } else {
        const len = uni && p.codePointAt(i)! > 0xffff ? 2 : 1;
        n = { t: 'ch', src: p.slice(i, i + len) };
        i += len;
      }
      const q = quant();
      if (q) n = { t: 'rep', body: n, min: q[0], max: q[1] };
      out[out.length - 1].push(n);
    }
    return out;
  };
  return { root: { t: 'grp', alts: alts(), look: '' }, names };
}

const CAP = 1e12;
const cap = (x: number) => Math.min(x, CAP);

/** Largest product of nested repeat counts. */
export function repeatProduct(n: Node): number {
  if (n.t === 'rep') {
    const k = n.max === Infinity ? Math.max(1, n.min) : Math.max(1, n.max);
    return cap(k * repeatProduct(n.body));
  }
  if (n.t !== 'grp') return 1;
  let most = 1;
  for (const a of n.alts) for (const x of a) most = Math.max(most, repeatProduct(x));
  return most;
}

type Info = {
  /** Atoms for every character the node can consume. */
  chars: string[];
  first: string[];
  last: string[];
  empty: boolean;
  min: number;
  /** Ways to match from one start that stay open for whatever follows. */
  ways: number;
  /** Steps spent when what follows fails. */
  work: number;
  /** Steps spent even when what follows succeeds. */
  own: number;
  /** Two alternatives can match the same text. */
  split: boolean;
  /** Atoms of variable repeats reachable from the start and from the end. */
  head: string[];
  tail: string[];
  boom: boolean;
  /** The same for the case where what follows fails. */
  worst: string[];
  /** Atoms of the repeat that drives the cost, and its limit. */
  driver: string[];
  limit: number;
};

const union = (a: string[], b: string[]) => {
  if (!a.length) return b;
  if (!b.length || a === b) return a;
  const out = a.slice();
  for (const x of b) if (!out.includes(x)) out.push(x);
  return out;
};

const leaf = (o: Partial<Info>): Info => ({
  chars: [],
  first: [],
  last: [],
  empty: true,
  min: 0,
  ways: 1,
  work: 1,
  own: 1,
  split: false,
  head: [],
  tail: [],
  boom: false,
  worst: [],
  driver: [],
  limit: Infinity,
  ...o,
});

/** Builds a function that estimates backtracking steps for a parsed pattern on `text`. */
export function estimator(flags: string, text: string) {
  const base = flags.replace(/[gydm]/g, '');
  const uni = base.includes('u');
  const multi = flags.includes('m');
  const alphabet: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < text.length && alphabet.length < 128; i++) {
    const c = uni ? String.fromCodePoint(text.codePointAt(i)!) : text[i];
    i += c.length - 1;
    if (!seen.has(c)) {
      seen.add(c);
      alphabet.push(c);
    }
  }
  const make = (src: string, extra = '') => {
    try {
      return new RegExp(src, base + extra);
    } catch {
      return null;
    }
  };
  const masks = new Map<string, number[]>();
  const mask = (src: string) => {
    let m = masks.get(src);
    if (!m) {
      m = [];
      const re = make(`^(?:${src})$`);
      for (let i = 0; i < alphabet.length; i++) if (!re || re.test(alphabet[i])) m.push(i);
      masks.set(src, m);
    }
    return m;
  };
  const meets = (a: string[], b: string[]) => {
    for (const x of a) {
      const p = mask(x);
      if (!p.length) continue;
      for (const y of b) {
        if (x === y) return true;
        const q = mask(y);
        let i = 0;
        let j = 0;
        while (i < p.length && j < q.length) {
          if (p[i] === q[j]) return true;
          if (p[i] < q[j]) i++;
          else j++;
        }
      }
    }
    return false;
  };
  const any = (chars: string[]) => `(?:${chars.join('|')})`;

  // [longest run, sum of squared run lengths, total length]
  const runs = new Map<string, number[]>();
  const runsOf = (chars: string[]) => {
    if (!chars.length) return [0, 0, 0];
    const key = chars.join('\u0000');
    let r = runs.get(key);
    if (!r) {
      r = [0, 0, 0];
      const re = make(`${any(chars)}+`, 'g');
      if (!re) r = [text.length, text.length * text.length, text.length];
      else {
        const found = text.match(re) ?? [];
        // Long lists of runs are sampled to keep the estimate cheap.
        const step = found.length > 400 ? Math.ceil(found.length / 400) : 1;
        for (let i = 0; i < found.length; i += step) {
          const n = found[i].length;
          if (n > r[0]) r[0] = n;
          r[1] += n * n * step;
          r[2] += n * step;
        }
      }
      runs.set(key, r);
    }
    return r;
  };
  const counts = new Map<string, number>();
  const count = (src: string) => {
    let n = counts.get(src);
    if (n === undefined) {
      const re = make(src, 'g');
      n = re ? (text.match(re) ?? []).length : text.length;
      counts.set(src, n);
    }
    return n;
  };

  const isLook = (n: Node) => n.t === 'grp' && n.look !== '';

  /** Whether nothing in `nodes` can make the match fail. */
  const safe = (nodes: Node[], from: number): boolean => {
    for (let i = from; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.t === 'nil') {
        if (n.src === '\\b' && i > 0) continue;
        return false;
      }
      if (n.t === 'ref' || n.t === 'ch' || isLook(n)) return false;
      if (n.t === 'rep') {
        if (n.min > 0 && !info(n.body).empty) return false;
        if (isLook(n.body) && n.min > 0) return false;
      } else if (!n.alts.some((a) => safe(a, 0))) return false;
    }
    return true;
  };

  const seq = (nodes: Node[]): Info => {
    const r = leaf({ work: 0, own: 0 });
    let open = 1;
    let live: string[] = [];
    let atHead = true;
    let best = 0;
    let top = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const x = info(n);
      if (n.t === 'nil' || isLook(n) || (n.t === 'rep' && isLook(n.body))) {
        r.work = cap(r.work + open * x.work);
        r.own = cap(r.own + x.own);
        if (x.work > top && x.worst.length) {
          top = x.work;
          r.worst = x.worst;
        }
        if (x.work > best) {
          best = x.work;
          r.boom = x.boom;
          r.driver = x.driver;
          r.limit = x.limit;
        }
        continue;
      }
      if (!x.chars.length && x.empty) continue;
      if (!x.empty && live.length && !meets(live, x.first)) {
        open = 1;
        live = [];
      }
      const w = cap(open * x.work);
      r.work = cap(r.work + w);
      let spent = safe(nodes, i + 1) ? x.own : w;
      let eased = 0;
      if (spent === w && w > 100 && !x.boom && x.driver.length) {
        // A required literal that keeps turning up ends each attempt early.
        const next = prefix(nodes.slice(i + 1));
        if (next.length && nodes[i + 1].t === 'ch') {
          const hits = count(next.join(''));
          const covered = runsOf(x.driver)[2];
          if (hits > 1) {
            const gapLen = Math.max(1, covered / hits);
            spent = Math.min(w, open > 1 ? gapLen * gapLen : gapLen);
            eased = gapLen;
          }
        }
      }
      r.own = cap(r.own + spent);
      if (w > top && x.worst.length) {
        top = w;
        r.worst = x.worst;
      }
      if (spent > best && x.driver.length) {
        best = spent;
        r.driver = x.driver;
        r.limit = x.limit;
        r.boom = x.boom;
      }
      open = cap(open * (eased ? Math.min(x.ways, eased) : x.ways));
      if (x.tail.length) live = x.empty ? union(live, x.tail) : x.tail;
      else if (!x.empty) {
        open = 1;
        live = [];
      }
      if (atHead) {
        r.head = union(r.head, x.head);
        if (!x.empty) atHead = false;
      }
      r.tail = x.empty ? union(r.tail, x.tail) : x.tail;
      if (r.empty) r.first = union(r.first, x.first);
      r.last = x.empty ? union(r.last, x.last) : x.last;
      r.chars = union(r.chars, x.chars);
      r.empty = r.empty && x.empty;
      r.min += x.min;
      r.split = r.split || x.split;
    }
    r.ways = open;
    r.work = Math.max(1, r.work);
    r.own = Math.max(1, r.own);
    return r;
  };

  const prefix = (nodes: Node[]) => {
    const out: string[] = [];
    for (const n of nodes) {
      if (n.t === 'ch') out.push(n.src);
      else if (n.t !== 'nil') {
        if (n.t === 'rep' && n.min >= 1 && n.body.t === 'ch') out.push(n.body.src);
        break;
      }
    }
    return out;
  };
  const clash = (a: Node[], x: Info, b: Node[], y: Info) => {
    if (x.empty || y.empty || !meets(x.first, y.first)) return false;
    const p = prefix(a);
    const q = prefix(b);
    for (let i = 0; i < Math.min(p.length, q.length); i++) if (!meets([p[i]], [q[i]])) return false;
    return true;
  };

  const group = (alts: Node[][]): Info => {
    if (alts.length === 1) return seq(alts[0]);
    const all = alts.map((a) => seq(a));
    const r = leaf({ empty: false, min: Infinity, work: 0 });
    let overlap = false;
    let sum = 0;
    for (let i = 0; i < all.length; i++) {
      const x = all[i];
      for (let j = 0; j < i && !overlap; j++)
        if (clash(alts[i], x, alts[j], all[j])) overlap = true;
      r.chars = union(r.chars, x.chars);
      r.first = union(r.first, x.first);
      r.last = union(r.last, x.last);
      r.head = union(r.head, x.head);
      r.tail = union(r.tail, x.tail);
      r.empty = r.empty || x.empty;
      r.min = Math.min(r.min, x.min);
      r.ways = Math.max(r.ways, x.ways);
      sum = cap(sum + x.ways);
      if (x.work > r.work) r.worst = x.worst;
      r.work = Math.max(r.work, x.work);
      if (x.own >= r.own && x.driver.length) {
        r.boom = x.boom;
        r.driver = x.driver;
        r.limit = x.limit;
      }
      r.own = Math.max(r.own, x.own);
      r.split = r.split || x.split;
    }
    if (overlap) {
      r.split = true;
      r.ways = sum;
      if (!r.tail.length) r.tail = r.last;
    }
    return r;
  };

  const memo = new Map<Node, Info>();
  function info(n: Node): Info {
    let r = memo.get(n);
    if (!r) {
      r = build(n);
      memo.set(n, r);
    }
    return r;
  }

  function build(n: Node): Info {
    if (n.t === 'ch') {
      const c = [n.src];
      return leaf({ chars: c, first: c, last: c, empty: false, min: 1 });
    }
    if (n.t === 'nil') return leaf({});
    if (n.t === 'ref') {
      const c = ['\\w'];
      return leaf({ chars: c, first: c, last: c });
    }
    if (n.t === 'grp') {
      const g = group(n.alts);
      return n.look
        ? leaf({
            work: g.work,
            own: g.work,
            driver: g.worst,
            worst: g.worst,
            limit: g.limit,
            boom: g.boom,
          })
        : g;
    }
    const b = info(n.body);
    if (isLook(n.body)) return b;
    if (n.max === 0 || !b.chars.length) return leaf({});
    const longest = runsOf(b.chars)[0];
    const unit = Math.max(1, b.min);
    const most = Math.min(n.max, Math.floor(longest / unit));
    const common = {
      chars: b.chars,
      first: b.first,
      last: b.last,
      empty: n.min === 0 || b.empty,
      min: n.min * b.min,
    };
    if (n.max === 1) {
      const opt = n.min === 0;
      return leaf({
        ...common,
        ways: cap(b.ways + (opt && most > 0 ? 1 : 0)),
        work: b.work,
        own: b.own,
        split: b.split,
        head: opt ? union(b.head, b.first) : b.head,
        tail: opt ? union(b.tail, b.last) : b.tail,
        boom: b.boom,
        driver: b.driver.length || !opt ? b.driver : b.chars,
        worst: b.worst.length || !opt ? b.worst : b.chars,
        limit: b.driver.length || !opt ? b.limit : 1,
      });
    }
    const varies = n.max > n.min;
    let ways = varies ? Math.max(0, most - n.min) + 1 : b.ways;
    let work = cap(most + 1 + b.work);
    let own = 1;
    let boom = false;
    if (n.body.t === 'grp') {
      // How long a stretch the ambiguity between iterations can cover.
      let span = 0;
      if (b.split) span = longest;
      else if (b.head.length && meets(b.head, b.last)) span = runsOf(union(b.head, b.last))[0];
      else if (b.tail.length && meets(b.tail, b.first)) span = runsOf(union(b.tail, b.first))[0];
      const k = Math.min(n.max, span);
      if (k > 1) {
        boom = true;
        const grow = cap(4 * 2 ** Math.min(k, 40));
        ways = cap(ways * grow);
        work = cap(work + grow);
      }
      own = cap(b.own);
    }
    let inner = n.body;
    while (inner.t === 'grp' && inner.alts.length === 1 && inner.alts[0].length === 1)
      inner = inner.alts[0][0];
    const single = inner.t !== 'grp';
    return leaf({
      ...common,
      ways,
      work,
      own,
      boom: boom || b.boom,
      head: boom ? b.chars : single ? (varies ? b.chars : []) : b.head,
      tail: single ? (varies ? b.chars : []) : boom ? b.chars : varies ? b.last : b.tail,
      driver: b.chars,
      worst: b.chars,
      limit: n.max === Infinity ? Infinity : n.max * unit,
    });
  }

  return (root: Node): number => {
    if (root.t !== 'grp') return 0;
    let total = text.length;
    const sticky = flags.includes('y') && !flags.includes('g');
    for (const alt of root.alts) {
      const x = seq(alt);
      const per = x.own;
      if (per <= 4 || !x.driver.length) continue;
      const [longest, sq, covered] = runsOf(x.driver);
      if (!longest) continue;
      const lead = alt[0];
      let starts: number;
      if (sticky || (lead?.t === 'nil' && lead.src === '^' && !multi)) starts = 1;
      else if (lead?.t === 'nil' && lead.src === '^') starts = 1 + count('\\n');
      else {
        // Starts inside each run pay about half the worst case on average.
        starts = x.limit < longest ? covered : sq / (2 * longest);
        if (x.boom) starts = Math.min(starts, 2);
        const lit = prefix(alt);
        if (lead?.t === 'nil' && lead.src === '\\b') starts = Math.min(starts, count('\\b'));
        else if (lit.length && lead.t === 'ch') starts = Math.min(starts, count(lit.join('')));
        else if (x.first.length && !x.empty && !isLook(lead))
          starts = Math.min(starts, runsOf(x.first)[2]);
      }
      if (starts > 0) total += per * Math.max(starts, 1);
    }
    return cap(total);
  };
}
