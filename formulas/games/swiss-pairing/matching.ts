/**
 * Minimum-cost perfect matching in a general graph, by Edmonds' blossom algorithm in its
 * O(n³) primal-dual form. `cost[i * n + j]` is a whole number, or negative when i and j
 * may not pair. Returns each vertex's partner, or null when no perfect matching exists.
 */
export function perfectMatching(n: number, cost: ArrayLike<number>): number[] | null {
  if (n === 0) return [];
  if (n % 2) return null;
  let top = 0;
  for (let i = 0; i < n * n; i++) if (cost[i] > top) top = cost[i];
  // Lifting every weight makes one more pair worth more than any saving.
  const lift = (top + 1) * (n / 2 + 1);

  const N = 2 * n + 2;
  const W = new Float64Array(N * N);
  const U = new Int32Array(N * N);
  const V = new Int32Array(N * N);
  const from = new Int32Array(N * N);
  const lab = new Float64Array(N);
  const match = new Int32Array(N);
  const slack = new Int32Array(N);
  const st = new Int32Array(N);
  const pa = new Int32Array(N);
  const S = new Int32Array(N);
  const vis = new Int32Array(N);
  const flo: number[][] = Array.from({ length: N }, () => []);
  let nx = n;
  let stamp = 0;
  let q: number[] = [];

  const set = (a: number, b: number, u: number, v: number, w: number) => {
    const k = a * N + b;
    U[k] = u;
    V[k] = v;
    W[k] = w;
  };
  const copy = (to: number, src: number) => {
    U[to] = U[src];
    V[to] = V[src];
    W[to] = W[src];
  };
  const delta = (k: number) => lab[U[k]] + lab[V[k]] - 2 * W[k];

  for (let i = 1; i <= n; i++) {
    st[i] = i;
    for (let j = 1; j <= n; j++) {
      const c = cost[(i - 1) * n + j - 1];
      set(i, j, i, j, i !== j && c >= 0 ? lift + top - c : 0);
      if (i === j) from[i * N + j] = i;
    }
  }
  for (let i = 1; i <= n; i++) lab[i] = lift + top;

  const update = (u: number, x: number) => {
    if (!slack[x] || delta(u * N + x) < delta(slack[x] * N + x)) slack[x] = u;
  };
  const reslack = (x: number) => {
    slack[x] = 0;
    for (let u = 1; u <= n; u++)
      if (W[u * N + x] > 0 && st[u] !== x && S[st[u]] === 0) update(u, x);
  };
  const push = (x: number) => {
    if (x <= n) q.push(x);
    else for (const y of flo[x]) push(y);
  };
  const own = (x: number, b: number) => {
    st[x] = b;
    if (x > n) for (const y of flo[x]) own(y, b);
  };
  const flip = (b: number) => {
    flo[b] = [flo[b][0], ...flo[b].slice(1).reverse()];
  };
  const side = (b: number, xr: number) => {
    const pr = flo[b].indexOf(xr);
    if (pr % 2 === 0) return pr;
    flip(b);
    return flo[b].length - pr;
  };
  const join = (u: number, v: number) => {
    const k = u * N + v;
    match[u] = V[k];
    if (u <= n) return;
    const xr = from[u * N + U[k]];
    const pr = side(u, xr);
    for (let i = 0; i < pr; i++) join(flo[u][i], flo[u][i ^ 1]);
    join(xr, v);
    flo[u] = [...flo[u].slice(pr), ...flo[u].slice(0, pr)];
  };
  const augment = (u: number, v: number) => {
    for (;;) {
      const next = st[match[u]];
      join(u, v);
      if (!next) return;
      join(next, st[pa[next]]);
      u = st[pa[next]];
      v = next;
    }
  };
  const lca = (u: number, v: number) => {
    for (stamp++; u || v; [u, v] = [v, u]) {
      if (!u) continue;
      if (vis[u] === stamp) return u;
      vis[u] = stamp;
      u = st[match[u]];
      if (u) u = st[pa[u]];
    }
    return 0;
  };
  const shrink = (u: number, base: number, v: number) => {
    let b = n + 1;
    while (b <= nx && st[b]) b++;
    if (b > nx) nx++;
    lab[b] = 0;
    S[b] = 0;
    match[b] = match[base];
    flo[b] = [base];
    for (let x = u; x !== base; ) {
      const y = st[match[x]];
      flo[b].push(x, y);
      push(y);
      x = st[pa[y]];
    }
    flip(b);
    for (let x = v; x !== base; ) {
      const y = st[match[x]];
      flo[b].push(x, y);
      push(y);
      x = st[pa[y]];
    }
    own(b, b);
    for (let x = 1; x <= nx; x++) W[b * N + x] = W[x * N + b] = 0;
    for (let x = 1; x <= n; x++) from[b * N + x] = 0;
    for (const xs of flo[b]) {
      for (let x = 1; x <= nx; x++) {
        const e = xs * N + x;
        if (W[e] > 0 && (W[b * N + x] === 0 || delta(e) < delta(b * N + x))) {
          copy(b * N + x, e);
          copy(x * N + b, x * N + xs);
        }
      }
      for (let x = 1; x <= n; x++) if (from[xs * N + x]) from[b * N + x] = xs;
    }
    reslack(b);
  };
  const expand = (b: number) => {
    for (const xs of flo[b]) own(xs, xs);
    const xr = from[b * N + U[b * N + pa[b]]];
    const pr = side(b, xr);
    for (let i = 0; i < pr; i += 2) {
      const xs = flo[b][i];
      const xns = flo[b][i + 1];
      pa[xs] = U[xns * N + xs];
      S[xs] = 1;
      S[xns] = 0;
      slack[xs] = 0;
      reslack(xns);
      push(xns);
    }
    S[xr] = 1;
    pa[xr] = pa[b];
    for (let i = pr + 1; i < flo[b].length; i++) {
      S[flo[b][i]] = -1;
      reslack(flo[b][i]);
    }
    st[b] = 0;
  };
  const found = (k: number) => {
    const eu = U[k];
    const u = st[eu];
    const v = st[V[k]];
    if (S[v] === -1) {
      pa[v] = eu;
      S[v] = 1;
      const nu = st[match[v]];
      slack[v] = slack[nu] = 0;
      S[nu] = 0;
      push(nu);
    } else if (S[v] === 0) {
      const base = lca(u, v);
      if (!base) {
        augment(u, v);
        augment(v, u);
        return true;
      }
      shrink(u, base, v);
    }
    return false;
  };
  const grow = () => {
    for (let x = 1; x <= nx; x++) {
      S[x] = -1;
      slack[x] = 0;
    }
    q = [];
    for (let x = 1; x <= nx; x++)
      if (st[x] === x && !match[x]) {
        pa[x] = 0;
        S[x] = 0;
        push(x);
      }
    if (!q.length) return false;
    for (;;) {
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        if (S[st[u]] === 1) continue;
        for (let v = 1; v <= n; v++) {
          const k = u * N + v;
          if (W[k] > 0 && st[u] !== st[v]) {
            if (delta(k) === 0) {
              if (found(k)) return true;
            } else update(u, st[v]);
          }
        }
      }
      let d = Infinity;
      for (let b = n + 1; b <= nx; b++) if (st[b] === b && S[b] === 1) d = Math.min(d, lab[b] / 2);
      for (let x = 1; x <= nx; x++)
        if (st[x] === x && slack[x]) {
          if (S[x] === -1) d = Math.min(d, delta(slack[x] * N + x));
          else if (S[x] === 0) d = Math.min(d, delta(slack[x] * N + x) / 2);
        }
      if (d === Infinity) return false;
      for (let u = 1; u <= n; u++) {
        if (S[st[u]] === 0) {
          if (lab[u] <= d) return false;
          lab[u] -= d;
        } else if (S[st[u]] === 1) lab[u] += d;
      }
      for (let b = n + 1; b <= nx; b++)
        if (st[b] === b) {
          if (S[b] === 0) lab[b] += 2 * d;
          else if (S[b] === 1) lab[b] -= 2 * d;
        }
      q = [];
      for (let x = 1; x <= nx; x++)
        if (st[x] === x && slack[x] && st[slack[x]] !== x && delta(slack[x] * N + x) === 0)
          if (found(slack[x] * N + x)) return true;
      for (let b = n + 1; b <= nx; b++) if (st[b] === b && S[b] === 1 && lab[b] === 0) expand(b);
    }
  };

  let made = 0;
  while (made < n / 2 && grow()) made++;
  if (made < n / 2) return null;
  return Array.from({ length: n }, (_, i) => match[i + 1] - 1);
}

/**
 * For an odd number of vertices, which single vertex can sit out while all others pair.
 * Empty when no such pairing exists. These are the vertices an even-length alternating
 * path reaches from the one left over by a maximum matching.
 */
export function canSitOut(n: number, ok: (i: number, j: number) => boolean): boolean[] {
  const mate = new Array<number>(n).fill(-1);
  const adj = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => j).filter((j) => j !== i && ok(i, j)),
  );
  let base: number[] = [];
  let prev: number[] = [];
  let outer: boolean[] = [];
  const search = (root: number) => {
    base = Array.from({ length: n }, (_, i) => i);
    prev = new Array<number>(n).fill(-1);
    outer = new Array<boolean>(n).fill(false);
    outer[root] = true;
    const q = [root];
    const common = (a: number, b: number) => {
      const seen = new Set<number>();
      for (;;) {
        a = base[a];
        seen.add(a);
        if (mate[a] < 0) break;
        a = prev[mate[a]];
      }
      for (;;) {
        b = base[b];
        if (seen.has(b)) return b;
        b = prev[mate[b]];
      }
    };
    const mark = (v: number, b: number, child: number, inside: boolean[]) => {
      while (base[v] !== b) {
        inside[base[v]] = inside[base[mate[v]]] = true;
        prev[v] = child;
        child = mate[v];
        v = prev[mate[v]];
      }
    };
    for (let h = 0; h < q.length; h++) {
      const v = q[h];
      for (const to of adj[v]) {
        if (base[v] === base[to] || mate[v] === to) continue;
        if (to === root || (mate[to] >= 0 && prev[mate[to]] >= 0)) {
          const b = common(v, to);
          const inside = new Array<boolean>(n).fill(false);
          mark(v, b, to, inside);
          mark(to, b, v, inside);
          for (let i = 0; i < n; i++)
            if (inside[base[i]]) {
              base[i] = b;
              if (!outer[i]) {
                outer[i] = true;
                q.push(i);
              }
            }
        } else if (prev[to] < 0) {
          prev[to] = v;
          if (mate[to] < 0) return to;
          outer[mate[to]] = true;
          q.push(mate[to]);
        }
      }
    }
    return -1;
  };
  let left = -1;
  for (let i = 0; i < n; i++) {
    if (mate[i] >= 0) continue;
    let v = search(i);
    if (v < 0) {
      if (left >= 0) return [];
      left = i;
      continue;
    }
    while (v >= 0) {
      const p = prev[v];
      const next = mate[p];
      mate[v] = p;
      mate[p] = v;
      v = next;
    }
  }
  search(left);
  return outer;
}
