import type { Random } from 'formulast/lib/random';

export type Pattern = 'any' | 'noSwaps' | 'oneLoop';

/** `to[g]` lists everyone giver g may give to. */
export type Graph = number[][];

/** A maximum matching of givers to receivers. Returns the giver for each receiver. */
export function matchAll(to: Graph, skipGiver?: boolean[], taken?: boolean[]) {
  const n = to.length;
  const giver = new Array<number>(n).fill(-1);
  const seen = new Int32Array(n);
  let stamp = 0;
  const tryGiver = (g: number): boolean => {
    for (const r of to[g]) {
      if (seen[r] === stamp || taken?.[r]) continue;
      seen[r] = stamp;
      if (giver[r] < 0 || tryGiver(giver[r])) {
        giver[r] = g;
        return true;
      }
    }
    return false;
  };
  let missing = -1;
  for (let g = 0; g < n; g++) {
    if (skipGiver?.[g]) continue;
    stamp++;
    if (!tryGiver(g)) {
      missing = g;
      break;
    }
  }
  return { giver, missing };
}

/** Givers who, between them, have fewer possible receivers than they number. */
export function bottleneck(to: Graph, giver: number[], start: number) {
  const givers = new Set([start]);
  const receivers = new Set<number>();
  const todo = [start];
  while (todo.length) {
    const g = todo.pop()!;
    for (const r of to[g]) {
      if (receivers.has(r)) continue;
      receivers.add(r);
      const h = giver[r];
      if (h >= 0 && !givers.has(h)) {
        givers.add(h);
        todo.push(h);
      }
    }
  }
  return {
    givers: [...givers].sort((a, b) => a - b),
    receivers: [...receivers].sort((a, b) => a - b),
  };
}

/** Drops gifts that no complete draw can contain. `giver` is a full matching of `to`. */
export function usable(to: Graph, giver: number[]) {
  const n = to.length;
  // g→r is usable when r's current giver can reach g along alternating gifts.
  const reach = to.map((_, start) => {
    const seen = new Uint8Array(n);
    seen[start] = 1;
    const todo = [start];
    while (todo.length)
      for (const r of to[todo.pop()!]) {
        const h = giver[r];
        if (!seen[h]) {
          seen[h] = 1;
          todo.push(h);
        }
      }
    return seen;
  });
  return to.map((xs, g) => xs.filter((r) => reach[giver[r]][g]));
}

/**
 * Rejection sampling: every valid draw is equally likely. Attempts come from one of two
 * proposals, each of which proposes every valid draw with the same probability. The
 * choice between them depends only on the rules.
 */
export function uniformDraw(
  to: Graph,
  allowed: (g: number, r: number) => boolean,
  pattern: Pattern,
  rnd: Random,
  budget: number,
) {
  const n = to.length;
  const give = new Array<number>(n).fill(-1);
  const used = new Array<boolean>(n).fill(false);
  // Most constrained givers first, so doomed attempts end early.
  const order = to.map((_, i) => i).sort((a, b) => to[a].length - to[b].length);
  let logFree = 0;
  let logOwn = 0;
  for (let i = 0; i < n; i++) {
    if (pattern !== 'oneLoop' || i > 0) logFree += Math.log(i + (pattern === 'oneLoop' ? 0 : 1));
    logOwn += Math.log(to[i].length);
  }
  const own = logOwn < logFree;
  const pool = to.map((_, i) => i);
  let left = budget;
  while (left > 0) {
    used.fill(false);
    give.fill(-1);
    let ok = true;
    let size = n;
    if (pattern === 'oneLoop') {
      const t = pool[0];
      const z = pool.indexOf(0);
      pool[z] = t;
      pool[0] = 0;
    }
    let at = 0;
    for (let k = 0; k < n; k++) {
      left -= 2;
      const g = pattern === 'oneLoop' ? at : order[k];
      let r: number;
      if (own) r = to[g][Math.floor(rnd.next() * to[g].length)];
      else if (pattern === 'oneLoop') {
        if (k === n - 1) r = 0;
        else {
          const j = k + 1 + Math.floor(rnd.next() * (n - k - 1));
          r = pool[j];
          pool[j] = pool[k + 1];
          pool[k + 1] = r;
        }
      } else {
        const j = Math.floor(rnd.next() * size);
        r = pool[j];
        pool[j] = pool[--size];
        pool[size] = r;
      }
      if (pattern === 'oneLoop') {
        if (!allowed(g, r) || (k < n - 1 ? r === 0 || used[r] : r !== 0)) {
          ok = false;
          break;
        }
      } else if (!allowed(g, r) || used[r] || (pattern === 'noSwaps' && give[r] === g)) {
        ok = false;
        break;
      }
      give[g] = r;
      used[r] = true;
      at = r;
    }
    if (ok) return give;
  }
  return null;
}

/** A valid draw of any shape: a randomized matching, then random trades that stay valid. */
export function guidedDraw(to: Graph, allowed: (g: number, r: number) => boolean, rnd: Random) {
  const n = to.length;
  const perm = rnd.shuffle(to.map((_, i) => i));
  const { giver } = matchAll(perm.map((g) => rnd.shuffle(to[g])));
  const give = new Array<number>(n).fill(-1);
  giver.forEach((g, r) => {
    give[perm[g]] = r;
  });
  const from = new Array<number>(n).fill(-1);
  give.forEach((r, g) => {
    from[r] = g;
  });
  for (let t = 0; t < 20 * n; t++) {
    const a = Math.floor(rnd.next() * n);
    const r = to[a][Math.floor(rnd.next() * to[a].length)];
    const b = from[r];
    const s = give[a];
    if (a !== b && allowed(b, s)) {
      give[a] = r;
      give[b] = s;
      from[r] = a;
      from[s] = b;
    }
  }
  return give;
}

/** Whether every person can reach every other along allowed gifts. */
export function connected(to: Graph) {
  const n = to.length;
  const back: Graph = to.map(() => []);
  to.forEach((xs, g) => {
    for (const r of xs) back[r].push(g);
  });
  return [to, back].every((adj) => {
    const seen = new Set([0]);
    const todo = [0];
    while (todo.length)
      for (const r of adj[todo.pop()!])
        if (!seen.has(r)) {
          seen.add(r);
          todo.push(r);
        }
    return seen.size === n;
  });
}

type Allowed = (g: number, r: number) => boolean;

/**
 * Repairs a valid draw by trading recipients until it has the wanted shape: one loop, or no
 * swaps. Trading between two loops joins them. When no trade helps, a sideways trade or a
 * fresh draw moves the search on. Returns null when the budget runs out.
 */
export function reshape(
  to: Graph,
  allowed: Allowed,
  pattern: Pattern,
  rnd: Random,
  budget: number,
) {
  const n = to.length;
  const ids = to.map((_, i) => i);
  const from = new Int32Array(n);
  const loop = new Int32Array(n);
  const len = new Int32Array(n);
  let give = guidedDraw(to, allowed, rnd);
  let loops = 0;
  let left = budget;
  const label = () => {
    loop.fill(-1);
    loops = 0;
    for (let i = 0; i < n; i++) {
      from[give[i]] = i;
      if (loop[i] >= 0) continue;
      let k = 0;
      for (let j = i; loop[j] < 0; j = give[j]) {
        loop[j] = loops;
        k++;
      }
      len[loops++] = k;
    }
    left -= 3 * n;
  };
  const bad = (i: number) => pattern === 'oneLoop' || len[loop[i]] === 2;
  const trade = (a: number, c: number) => {
    const t = give[a];
    give[a] = give[c];
    give[c] = t;
  };

  /** Joins two loops, at least one of them unwanted, with one trade. */
  const join = (order: number[]) => {
    for (const a of order) {
      const ra = give[a];
      for (const r of to[a]) {
        left -= 2;
        const c = from[r];
        if (loop[c] === loop[a] || !(bad(a) || bad(c)) || !allowed(c, ra)) continue;
        trade(a, c);
        return true;
      }
    }
    return false;
  };

  /** Passes recipients around three givers when that helps. */
  const rotate = (order: number[]) => {
    const stop = left - 20 * n;
    for (const a of order) {
      if (!bad(a)) continue;
      const ra = give[a];
      for (const rc of to[a]) {
        const c = from[rc];
        if (c === a) continue;
        for (const re of to[c]) {
          left -= 2;
          if (left < stop) return false;
          const e = from[re];
          if (e === a || e === c || !allowed(e, ra)) continue;
          if (loop[c] === loop[a] && loop[e] === loop[a]) continue;
          const before = count();
          give[a] = rc;
          give[c] = re;
          give[e] = ra;
          label();
          if (count() < before) return true;
          give[a] = ra;
          give[c] = rc;
          give[e] = re;
          label();
        }
      }
    }
    return false;
  };
  const count = () => {
    if (pattern === 'oneLoop') return loops - 1;
    let k = 0;
    for (let l = 0; l < loops; l++) if (len[l] === 2) k++;
    return k;
  };

  let stale = 0;
  label();
  while (count() > 0) {
    if (left < 0) return null;
    const order = rnd.shuffle(ids);
    left -= 2 * n;
    if (join(order)) {
      label();
      continue;
    }
    if (stale % 4 === 3 && rotate(order)) continue;
    if (++stale > 40) {
      give = guidedDraw(to, allowed, rnd);
      left -= 60 * n;
      stale = 0;
    } else {
      // A trade inside one loop splits it, opening other ways to join.
      for (let t = 0; t < 4 * n; t++) {
        left -= 2;
        const a = Math.floor(rnd.next() * n);
        const c = from[to[a][Math.floor(rnd.next() * to[a].length)]];
        if (a !== c && allowed(c, give[a])) {
          trade(a, c);
          break;
        }
      }
    }
    label();
  }
  return give;
}

/**
 * One loop when the only rules split people into separate groups and none holds more than
 * half: laying the groups out largest first over every other seat keeps each group apart.
 */
export function interleave(to: Graph, allowed: Allowed, rnd: Random) {
  const n = to.length;
  const groups: number[][] = [];
  const placed = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (placed[i]) continue;
    const g: number[] = [];
    for (let j = 0; j < n; j++) if (!allowed(i, j)) g.push(j);
    if (g.length * 2 > n) return null;
    for (const j of g) {
      if (placed[j] || to[j].length !== n - g.length || g.some((x) => allowed(j, x))) return null;
      placed[j] = 1;
    }
    groups.push(g);
  }
  const line = rnd
    .shuffle(groups)
    .sort((a, b) => b.length - a.length)
    .flatMap((g) => rnd.shuffle(g));
  const seats = new Array<number>(n);
  let k = 0;
  for (let i = 0; i < n; i += 2) seats[i] = line[k++];
  for (let i = 1; i < n; i += 2) seats[i] = line[k++];
  const give = new Array<number>(n);
  for (let i = 0; i < n; i++) give[seats[i]] = seats[(i + 1) % n];
  return give;
}

export type Found = { give: number[] } | { give: null; exhausted: boolean };

/** People with exactly the same rules are interchangeable in a search. */
function twinsOf(to: Graph) {
  const n = to.length;
  const key = to.map((xs) => {
    const row = new Uint8Array(n);
    for (const r of xs) row[r] = 1;
    return row;
  });
  const twin = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (twin[i] >= 0) continue;
    for (let j = i; j < n; j++) {
      if (twin[j] >= 0 || key[i][j] || key[j][i]) continue;
      let same = true;
      for (let x = 0; x < n && same; x++)
        if (x !== i && x !== j) same = key[i][x] === key[j][x] && key[x][i] === key[x][j];
      if (same) twin[j] = i;
    }
  }
  return twin;
}

/** Depth-first search in random order for one loop, trying the most hemmed-in receiver first. */
function searchLoop(to: Graph, rnd: Random, budget: number): Found {
  const n = to.length;
  const twin = twinsOf(to);
  const opts = to.map((xs) => rnd.shuffle(xs));
  const back: Graph = to.map(() => []);
  to.forEach((xs, g) => {
    for (const r of xs) back[r].push(g);
  });
  let root = 0;
  for (let i = 1; i < n; i++)
    if (to[i].length + back[i].length < to[root].length + back[root].length) root = i;
  const on = new Uint8Array(n);
  // outs[v]: receivers v may still take. ins[v]: givers who may still give to v.
  const outs = Int32Array.from(to, (xs) => xs.length);
  const ins = Int32Array.from(back, (xs) => xs.length);
  const give = new Array<number>(n).fill(-1);
  let left = budget;
  let cut = false;
  on[root] = 1;

  const go = (at: number, depth: number): boolean => {
    if (depth === n) {
      if (!back[root].includes(at)) return false;
      give[at] = root;
      return true;
    }
    // From here on, only receivers nobody has taken and givers still to give count.
    left -= to[at].length;
    let alone = -1;
    let dead = false;
    for (const r of to[at])
      if (--ins[r] === 0 && (!on[r] || r === root)) {
        if (alone >= 0 || r === root) dead = true;
        alone = r;
      }
    let found = false;
    if (!dead) {
      const next: number[] = [];
      const seen = new Set<number>();
      for (const r of opts[at]) {
        left--;
        if (on[r] || seen.has(twin[r]) || (alone >= 0 && r !== alone)) continue;
        seen.add(twin[r]);
        next.push(r);
      }
      if (next.length > 1) {
        left -= 4 * next.length;
        next.sort((x, y) => outs[x] + ins[x] - (outs[y] + ins[y]));
      }
      for (const r of next) {
        left -= 6 + back[r].length;
        if (left < 0) {
          cut = true;
          break;
        }
        on[r] = 1;
        give[at] = r;
        let ok = true;
        for (const g of back[r]) if (--outs[g] === 0 && !on[g]) ok = false;
        if (ok && go(r, depth + 1)) {
          found = true;
          break;
        }
        for (const g of back[r]) outs[g]++;
        on[r] = 0;
        if (cut) break;
      }
    }
    for (const r of to[at]) ins[r]++;
    return found;
  };
  return go(root, 1) ? { give } : { give: null, exhausted: !cut };
}

/** Depth-first search in random order for a draw without swaps, or in one loop. */
export function searchDraw(to: Graph, pattern: Pattern, rnd: Random, budget: number): Found {
  if (pattern === 'oneLoop') return searchLoop(to, rnd, budget);
  const n = to.length;
  const twin = twinsOf(to);
  const give = new Array<number>(n).fill(-1);
  const from = new Array<number>(n).fill(-1);
  const opts = to.map((xs) => rnd.shuffle(xs));
  let left = budget;
  const open = (g: number, r: number) => from[r] < 0 && give[r] !== g;
  const stack: { g: number; k: number; tried: Set<number> }[] = [];
  const choose = () => {
    let best = -1;
    let fewest = Infinity;
    for (let g = 0; g < n; g++) {
      if (give[g] >= 0) continue;
      let c = 0;
      for (const r of opts[g]) if (open(g, r)) c++;
      left -= 2 + (opts[g].length >> 1);
      if (c < fewest) {
        fewest = c;
        best = g;
        if (c === 0) break;
      }
    }
    return fewest === 0 ? -1 : best;
  };
  let g = choose();
  if (g < 0) return { give: null, exhausted: true };
  stack.push({ g, k: 0, tried: new Set() });
  while (stack.length) {
    if (left < 0) return { give: null, exhausted: false };
    const top = stack[stack.length - 1];
    g = top.g;
    if (give[g] >= 0) {
      from[give[g]] = -1;
      give[g] = -1;
    }
    let r = -1;
    while (top.k < opts[g].length) {
      left--;
      const c = opts[g][top.k++];
      // A twin who has already given is no longer interchangeable.
      const id = give[c] < 0 ? twin[c] : n + c;
      if (open(g, c) && !top.tried.has(id)) {
        top.tried.add(id);
        r = c;
        break;
      }
    }
    if (r < 0) {
      stack.pop();
      continue;
    }
    give[g] = r;
    from[r] = g;
    if (stack.length === n) return { give };
    const h = choose();
    if (h >= 0) stack.push({ g: h, k: 0, tried: new Set() });
  }
  return { give: null, exhausted: true };
}

/** Any valid draw of the wanted shape, for when even sampling finds none in time. */
export function fallbackDraw(
  to: Graph,
  allowed: Allowed,
  giver: number[],
  pattern: Pattern,
  rnd: Random,
  budget: number,
): Found {
  const live = usable(to, giver);
  const n = to.length;
  const can = new Uint8Array(n * n);
  live.forEach((xs, g) => {
    for (const r of xs) can[g * n + r] = 1;
  });
  const linked = connected(live);
  if (pattern === 'oneLoop' && !linked) return { give: null, exhausted: true };
  const open = (g: number, r: number) => can[g * n + r] === 1;
  let give = reshape(live, open, pattern, rnd, budget / 4) ?? interleave(to, allowed, rnd);
  if (give) return { give };
  // Small cases are settled here; larger ones get more repair and fresh starts.
  let res = searchDraw(live, pattern, rnd, budget / 8);
  if (res.give || res.exhausted) return res;
  give = reshape(live, open, pattern, rnd, budget / 2);
  if (give) return { give };
  // One loop through everyone avoids swaps too.
  if (pattern === 'noSwaps' && linked) {
    give = searchDraw(live, 'oneLoop', rnd, budget / 8).give;
    if (give) return { give };
  }
  for (let t = 0; t < 3 && !res.give && !res.exhausted; t++)
    res = searchDraw(live, pattern, rnd, budget / 8);
  return res;
}

/** The closed loops of a draw, each starting at its earliest member. */
export function loopsOf(give: number[]) {
  const seen = new Array<boolean>(give.length).fill(false);
  const loops: number[][] = [];
  for (let i = 0; i < give.length; i++) {
    if (seen[i]) continue;
    const loop: number[] = [];
    for (let j = i; !seen[j]; j = give[j]) {
      seen[j] = true;
      loop.push(j);
    }
    loops.push(loop);
  }
  return loops;
}
