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

/** Removes swaps from a draw by trading recipients, when a trade is allowed. */
export function unswap(give: number[], allowed: (g: number, r: number) => boolean, rnd: Random) {
  const out = give.slice();
  const order = rnd.shuffle(out.map((_, i) => i));
  for (const a of order) {
    const b = out[a];
    if (out[b] !== a) continue;
    let fixed = false;
    for (const c of order) {
      const d = out[c];
      if (c === a || c === b) continue;
      // a→d and c→b
      if (allowed(a, d) && allowed(c, b) && out[d] !== a && out[b] !== c) {
        out[a] = d;
        out[c] = b;
        fixed = true;
        break;
      }
    }
    if (!fixed) return null;
  }
  return out;
}

export type Found = { give: number[] } | { give: null; exhausted: boolean };

/** Depth-first search in random order for a draw without swaps, or in one loop. */
export function searchDraw(to: Graph, pattern: Pattern, rnd: Random, budget: number): Found {
  const n = to.length;
  const give = new Array<number>(n).fill(-1);
  const from = new Array<number>(n).fill(-1);
  const opts = to.map((xs) => rnd.shuffle(xs));
  let left = budget;

  if (pattern === 'oneLoop') {
    const path = [0];
    const next = new Array<number>(n).fill(0);
    const on = new Array<boolean>(n).fill(false);
    on[0] = true;
    // Try receivers with few options first.
    for (const xs of opts) xs.sort((a, b) => to[a].length - to[b].length);
    while (path.length) {
      const at = path[path.length - 1];
      if (path.length === n) {
        if (to[at].includes(0)) {
          give[at] = 0;
          return { give };
        }
      } else {
        let moved = false;
        while (next[at] < opts[at].length) {
          if (--left < 0) return { give: null, exhausted: false };
          const r = opts[at][next[at]++];
          if (on[r]) continue;
          on[r] = true;
          give[at] = r;
          next[r] = 0;
          path.push(r);
          moved = true;
          break;
        }
        if (moved) continue;
      }
      on[at] = false;
      path.pop();
    }
    return { give: null, exhausted: true };
  }

  const open = (g: number, r: number) => from[r] < 0 && give[r] !== g;
  const stack: { g: number; k: number }[] = [];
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
  stack.push({ g, k: 0 });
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
      if (open(g, c)) {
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
    if (h >= 0) stack.push({ g: h, k: 0 });
  }
  return { give: null, exhausted: true };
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
