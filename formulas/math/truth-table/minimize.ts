// Quine–McCluskey minimization.

/** A product term: the bits in `care` must equal those in `bits`. */
export interface Term {
  bits: number;
  care: number;
}

const ones = (x: number) => {
  let c = 0;
  for (; x; x &= x - 1) c++;
  return c;
};

/**
 * Every prime implicant of the true rows. Cubes are grouped by the bits they ignore, and a
 * cube is an implicant when both halves one level down are.
 */
export function primes(on: number[], n: number): Term[] {
  const N = 1 << n;
  const full = N - 1;
  // imp[care][bits] is 1 for an implicant and 2 once a larger one absorbs it.
  const imp: (Uint8Array | undefined)[] = new Array(N);
  const base = new Uint8Array(N);
  for (const m of on) base[m] = 1;
  imp[full] = base;
  const live: number[][] = new Array(N);
  live[full] = on.slice();
  const out: Term[] = [];
  for (let care = full; care >= 0; care--) {
    const here = imp[care];
    if (!here) continue;
    const list = live[care];
    for (let b = 1; b < N; b <<= 1) {
      if (!(care & b)) continue;
      const up = care ^ b;
      let dest = imp[up];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (m & b || !here[m | b]) continue;
        here[m] = here[m | b] = 2;
        if (!dest) {
          dest = imp[up] = new Uint8Array(N);
          live[up] = [];
        }
        if (!dest[m]) {
          dest[m] = 1;
          live[up].push(m);
        }
      }
    }
    for (const m of list) if (here[m] === 1) out.push({ bits: m, care });
    imp[care] = undefined;
  }
  return out;
}

/**
 * The fewest terms, then the fewest literals, that cover every true row.
 * `exact` is false when the search hit its step limit.
 */
export function minimize(
  on: number[],
  n: number,
  limit = 20000,
): { terms: Term[]; exact: boolean } {
  if (!on.length) return { terms: [], exact: true };
  const P = primes(on, n);
  const N = 1 << n;
  // One term outweighs any number of literals.
  const W = 4096;
  const cost = P.map((t) => W + ones(t.care));
  const covers: number[][] = [];
  const by: number[][] = Array.from({ length: N }, () => []);
  P.forEach((t, p) => {
    const free = (N - 1) ^ t.care;
    const list: number[] = [];
    for (let s = free; ; s = (s - 1) & free) {
      list.push(t.bits | s);
      by[t.bits | s].push(p);
      if (!s) break;
    }
    covers.push(list);
  });

  const gain = covers.map((c) => c.length);
  const left = new Uint8Array(N);
  for (const m of on) left[m] = 1;
  let open = on.length;
  let work = limit;
  const take = (p: number) => {
    const got: number[] = [];
    for (const m of covers[p])
      if (left[m]) {
        left[m] = 0;
        got.push(m);
        for (const q of by[m]) gain[q]--;
        work -= by[m].length;
      }
    open -= got.length;
    return got;
  };
  const undo = (got: number[]) => {
    for (const m of got) {
      left[m] = 1;
      for (const q of by[m]) gain[q]++;
    }
    open += got.length;
  };

  const chosen: number[] = [];
  for (const m of on)
    if (left[m] && by[m].length === 1) {
      chosen.push(by[m][0]);
      take(by[m][0]);
    }
  const rest = on.filter((m) => left[m]).sort((a, b) => by[a].length - by[b].length);

  let best: number[] = [];
  let bestCost = 0;
  let exact = true;
  if (open) {
    // A greedy cover bounds the exact search and stands in if it runs out of steps.
    const live = P.map((_, p) => p).filter((p) => gain[p] > 0);
    const trail: number[][] = [];
    while (open) {
      let pick = live[0];
      for (const p of live)
        if (gain[p] > gain[pick] || (gain[p] === gain[pick] && cost[p] < cost[pick])) pick = p;
      best.push(pick);
      bestCost += cost[pick];
      trail.push(take(pick));
    }
    for (const got of trail) undo(got);
    work = limit;

    const path: number[] = [];
    const mark = new Int32Array(P.length);
    let stamp = 0;
    const search = (spent: number) => {
      if (!open) {
        if (spent < bestCost) {
          bestCost = spent;
          best = path.slice();
        }
        return;
      }
      if (spent + W >= bestCost) return;
      if (work <= 0) {
        exact = false;
        return;
      }
      // Lower bound: rows that share no implicant each need a term of their own.
      stamp++;
      let bound = spent;
      let row = -1;
      for (const m of rest) {
        if (!left[m]) continue;
        if (row < 0) row = m;
        const list = by[m];
        work -= 1 + list.length;
        let hit = false;
        for (const p of list)
          if (mark[p] === stamp) {
            hit = true;
            break;
          }
        if (hit) continue;
        bound += W;
        if (bound >= bestCost) return;
        for (const p of list) mark[p] = stamp;
      }
      const options = by[row].slice().sort((a, b) => gain[b] - gain[a] || cost[a] - cost[b]);
      for (const p of options) {
        const got = take(p);
        path.push(p);
        search(spent + cost[p]);
        path.pop();
        undo(got);
        if (!exact) return;
      }
    };
    search(0);
  }
  const terms = [...chosen, ...best].map((p) => P[p]);
  terms.sort((a, b) => b.care - a.care || b.bits - a.bits);
  return { terms, exact };
}
