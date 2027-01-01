export interface Room {
  size: number[];
  avoid: number[][];
  cap: number[];
  goal: 'fewest' | 'even';
}

export interface Plan {
  at: number[] | null;
  done: boolean;
}

/** What the search minimizes: tables in use, or Σ (guests² ÷ seats) over tables. */
export function costOf(r: Room, at: ArrayLike<number>) {
  const load = r.cap.map(() => 0);
  for (let b = 0; b < r.size.length; b++) load[at[b]] += r.size[b];
  return r.goal === 'fewest'
    ? load.filter((l) => l > 0).length
    : load.reduce((s, l, t) => s + (l * l) / r.cap[t], 0);
}

/** The least cost any seating could have, ignoring groups and rules. */
export function floorOf(r: Room) {
  const total = r.size.reduce((a, b) => a + b, 0);
  const caps = r.cap.slice().sort((a, b) => b - a);
  if (r.goal === 'fewest') {
    let k = 0;
    for (let s = 0; s < total; k++) s += caps[k];
    return k;
  }
  // Fill seat by seat, always where the next guest adds least.
  const load = caps.map(() => 0);
  let cost = 0;
  for (let i = 0; i < total; i++) {
    let pick = 0;
    let low = Infinity;
    for (let t = 0; t < caps.length; t++) {
      if (load[t] >= caps[t]) continue;
      const add = (2 * load[t] + 1) / caps[t];
      if (add < low) {
        low = add;
        pick = t;
      }
    }
    load[pick]++;
    cost += low;
  }
  return cost;
}

export function seat(r: Room, limit: number): Plan {
  const m = r.size.length;
  const k = r.cap.length;
  const fewest = r.goal === 'fewest';
  const total = r.size.reduce((a, b) => a + b, 0);
  const floor = floorOf(r);
  const eps = fewest ? 0.5 : 1e-9 * Math.max(1, floor);

  const at = new Int32Array(m).fill(-1);
  const load = new Int32Array(k);
  const fits = (b: number, t: number) => {
    if (load[t] + r.size[b] > r.cap[t]) return false;
    const av = r.avoid[b];
    for (let i = 0; i < av.length; i++) if (at[av[i]] === t) return false;
    return true;
  };
  const add = (b: number, t: number) =>
    fewest ? (load[t] === 0 ? 1 : 0) : (r.size[b] * (2 * load[t] + r.size[b])) / r.cap[t];

  // Larger tables first when saving tables.
  const tables = r.cap.map((_, t) => t);
  if (fewest) tables.sort((a, b) => r.cap[b] - r.cap[a] || a - b);
  const ids = r.size.map((_, b) => b);
  const bySize = ids
    .slice()
    .sort((a, b) => r.size[b] - r.size[a] || r.avoid[b].length - r.avoid[a].length || a - b);
  const byRules = ids
    .slice()
    .sort((a, b) => r.avoid[b].length - r.avoid[a].length || r.size[b] - r.size[a] || a - b);

  let best: number[] | null = null;
  let bestCost = Infinity;
  let steps = 0;

  const ruled = r.avoid.some((a) => a.length > 0);
  const candidates = (b: number, tight: boolean, after = -1) => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (const t of tables) {
      steps += 2;
      if (t < after || !fits(b, t)) continue;
      // Interchangeable tables: skip all but one.
      const sig = r.cap[t] * 100000 + load[t];
      if (load[t] === 0 || !ruled) {
        if (seen.has(sig)) continue;
        seen.add(sig);
      }
      out.push(t);
    }
    if (fewest)
      out.sort((x, y) => {
        const ux = load[x] > 0 ? 0 : 1;
        const uy = load[y] > 0 ? 0 : 1;
        if (ux !== uy) return ux - uy;
        if (ux) return r.cap[y] - r.cap[x];
        return tight ? r.cap[x] - load[x] - (r.cap[y] - load[y]) : 0;
      });
    else out.sort((x, y) => add(b, x) - add(b, y) || x - y);
    return out;
  };

  // Quick greedy seatings give a starting answer.
  for (const order of [bySize, byRules])
    for (const tight of fewest ? [true, false] : [true]) {
      at.fill(-1);
      load.fill(0);
      let ok = true;
      for (const b of order) {
        const c = candidates(b, tight);
        if (!c.length) {
          ok = false;
          break;
        }
        at[b] = c[0];
        load[c[0]] += r.size[b];
      }
      if (!ok) continue;
      if (!fewest) polish(r, at, load, fits);
      const c = costOf(r, at);
      if (c < bestCost - (fewest ? 0.5 : eps)) {
        bestCost = c;
        best = Array.from(at);
      }
      if (bestCost <= floor + eps) return { at: best, done: true };
    }

  // Both goals fall back on the same search, so they agree on whether any seating exists.
  if (!best) {
    const any = anySeating(r, limit * 0.75);
    steps += any.steps;
    if (!any.at) return { at: null, done: any.done };
    at.set(any.at);
    load.fill(0);
    for (let b = 0; b < m; b++) load[at[b]] += r.size[b];
    if (!fewest) polish(r, at, load, fits);
    best = Array.from(at);
    bestCost = costOf(r, at);
    if (bestCost <= floor + eps) return { at: best, done: true };
  }

  // Branch and bound.
  at.fill(-1);
  load.fill(0);
  const order = bySize;
  const rest = new Float64Array(m + 1);
  for (let d = m - 1; d >= 0; d--) rest[d] = rest[d + 1] + r.size[order[d]];
  const allSeats = r.cap.reduce((a, b) => a + b, 0);
  let cut = false;
  let found = false;

  const bound = (d: number, cost: number) => {
    if (fewest) {
      let open = 0;
      for (let t = 0; t < k; t++) if (load[t] > 0) open += r.cap[t] - load[t];
      let need = rest[d] - open;
      let more = 0;
      for (let i = 0; i < k && need > 0; i++) {
        const t = tables[i];
        if (load[t] === 0) {
          need -= r.cap[t];
          more++;
        }
      }
      return cost + more;
    }
    // Spreading the rest like water bounds the cost; tables above that level keep their load.
    steps += 3 * k;
    let room = allSeats;
    let fixed = 0;
    const level = sorted(k, load, r.cap);
    let idx = k - 1;
    let pool = total;
    while (idx >= 0) {
      const t = level[idx];
      if (load[t] * room <= pool * r.cap[t]) break;
      fixed += (load[t] * load[t]) / r.cap[t];
      pool -= load[t];
      room -= r.cap[t];
      idx--;
    }
    return fixed + (room > 0 ? (pool * pool) / room : 0);
  };

  const go = (d: number, cost: number) => {
    if (d === m) {
      if (cost < bestCost - eps) {
        bestCost = cost;
        best = Array.from(at);
        if (bestCost <= floor + eps) found = true;
      }
      return;
    }
    steps += k;
    if (bound(d, cost) >= bestCost - eps) return;
    const b = order[d];
    // Two alike groups without rules can go in either order; try only one.
    const prev = d > 0 ? order[d - 1] : -1;
    const after =
      prev >= 0 && r.size[prev] === r.size[b] && !r.avoid[prev].length && !r.avoid[b].length
        ? at[prev]
        : -1;
    for (const t of candidates(b, true, after)) {
      if (steps > limit) {
        cut = true;
        return;
      }
      steps += 4;
      const c = cost + add(b, t);
      if (c >= bestCost - eps) continue;
      at[b] = t;
      load[t] += r.size[b];
      go(d + 1, c);
      load[t] -= r.size[b];
      at[b] = -1;
      if (cut || found) return;
    }
  };
  go(0, 0);
  return { at: best, done: !cut };
}

/** Any valid seating, whatever the goal. `done` without one proves none exists. */
function anySeating(r: Room, limit: number): Plan & { steps: number } {
  const { size, avoid, cap } = r;
  const m = size.length;
  const k = cap.length;
  const total = size.reduce((a, b) => a + b, 0);
  const slack = cap.reduce((a, b) => a + b, 0) - total;
  const ruled = avoid.some((a) => a.length > 0);
  const tables = cap.map((_, t) => t).sort((a, b) => cap[b] - cap[a] || a - b);
  const ids = size.map((_, b) => b);
  const bySize = ids
    .slice()
    .sort((a, b) => size[b] - size[a] || avoid[b].length - avoid[a].length || a - b);
  const byRules = ids
    .slice()
    .sort((a, b) => avoid[b].length - avoid[a].length || size[b] - size[a] || a - b);
  const at = new Int32Array(m).fill(-1);
  const load = new Int32Array(k);
  let steps = 0;
  let stop = limit;
  let cut = false;
  const reset = () => {
    at.fill(-1);
    load.fill(0);
  };
  const fits = (b: number, t: number) => {
    if (load[t] + size[b] > cap[t]) return false;
    const av = avoid[b];
    for (let i = 0; i < av.length; i++) if (at[av[i]] === t) return false;
    return true;
  };
  const put = (b: number, t: number) => {
    at[b] = t;
    load[t] += size[b];
  };
  const take = (b: number, t: number) => {
    at[b] = -1;
    load[t] -= size[b];
  };
  const hit = () => ({ at: Array.from(at), done: true, steps });

  // Greedy: fullest first, first open, and emptiest first.
  const rank = [
    (_b: number, t: number) => (load[t] ? cap[t] - load[t] : 1000 - cap[t]),
    (_b: number, t: number) => (load[t] ? 0 : 1000 - cap[t]),
    (b: number, t: number) => (size[b] * (2 * load[t] + size[b])) / cap[t],
  ];
  for (const order of ruled ? [bySize, byRules] : [bySize])
    for (const key of rank) {
      reset();
      let ok = true;
      for (const b of order) {
        let pick = -1;
        let low = Infinity;
        for (const t of tables) {
          steps++;
          if (fits(b, t) && key(b, t) < low) {
            low = key(b, t);
            pick = t;
          }
        }
        if (pick < 0) {
          ok = false;
          break;
        }
        put(b, pick);
      }
      if (ok) return hit();
    }

  // One table at a time: seat the largest group left and fill around it.
  const fillTables = (waste: number): boolean => {
    let d = 0;
    while (d < m && at[bySize[d]] >= 0) d++;
    steps += 2 + (d >> 3);
    if (d === m) return true;
    const b = bySize[d];
    let last = -1;
    for (const t of tables) {
      if (load[t] || cap[t] === last || cap[t] < size[b]) continue;
      last = cap[t];
      put(b, t);
      if (fill(t, d + 1, waste)) return true;
      take(b, t);
      if (cut) return false;
    }
    return false;
  };
  const fill = (t: number, from: number, waste: number): boolean => {
    if (steps > stop) {
      cut = true;
      return false;
    }
    const room = cap[t] - load[t];
    let tried = -1;
    for (let d = from; d < m && room > 0; d++) {
      const b = bySize[d];
      steps++;
      if (at[b] >= 0) continue;
      if (size[b] === tried && !avoid[b].length) continue;
      if (!fits(b, t)) continue;
      tried = avoid[b].length ? -1 : size[b];
      steps += 4;
      put(b, t);
      if (fill(t, d + 1, waste)) return true;
      take(b, t);
      if (cut) return false;
    }
    // Closing this table leaves its free seats empty for good.
    if (waste + room > slack) return false;
    return fillTables(waste + room);
  };

  // One group at a time, fullest table first.
  const byGroup = (order: number[]) => {
    const least = new Int32Array(m + 1).fill(1000);
    for (let d = m - 1; d >= 0; d--) least[d] = Math.min(least[d + 1], size[order[d]]);
    const go = (d: number): boolean => {
      if (d === m) return true;
      if (steps > stop) {
        cut = true;
        return false;
      }
      let dead = 0;
      for (let t = 0; t < k; t++) if (cap[t] - load[t] < least[d]) dead += cap[t] - load[t];
      steps += k;
      if (dead > slack) return false;
      const b = order[d];
      const opts: number[] = [];
      const seen = new Set<number>();
      for (const t of tables) {
        if (!fits(b, t)) continue;
        const sig = cap[t] * 100000 + load[t];
        if (load[t] === 0 || !ruled) {
          if (seen.has(sig)) continue;
          seen.add(sig);
        }
        opts.push(t);
      }
      opts.sort((x, y) => rank[0](b, x) - rank[0](b, y));
      for (const t of opts) {
        steps += 4;
        put(b, t);
        if (go(d + 1)) return true;
        take(b, t);
        if (cut) return false;
      }
      return false;
    };
    return go(0);
  };

  const tries: [number, () => boolean][] = ruled
    ? [
        [0.4, () => fillTables(0)],
        [0.7, () => byGroup(byRules)],
        [1, () => byGroup(bySize)],
      ]
    : [
        [0.7, () => fillTables(0)],
        [1, () => byGroup(bySize)],
      ];
  const start = steps;
  for (const [share, attempt] of tries) {
    reset();
    cut = false;
    stop = start + share * (limit - start);
    if (attempt()) return hit();
    if (!cut) return { at: null, done: true, steps };
  }
  return { at: null, done: false, steps };
}

/** Tables from emptiest to fullest share. */
function sorted(k: number, load: Int32Array, cap: number[]) {
  return Array.from({ length: k }, (_, t) => t).sort((a, b) => load[a] / cap[a] - load[b] / cap[b]);
}

/** Moves and swaps groups while that evens out the tables. */
function polish(
  r: Room,
  at: Int32Array,
  load: Int32Array,
  fits: (b: number, t: number) => boolean,
) {
  const m = r.size.length;
  const k = r.cap.length;
  const c = (l: number, t: number) => (l * l) / r.cap[t];
  let work = 0;
  for (let pass = 0; pass < 8 && work < 20000; pass++) {
    let moved = false;
    for (let a = 0; a < m && work < 20000; a++) {
      const s = at[a];
      for (let t = 0; t < k; t++) {
        work++;
        if (t === s) continue;
        const z = r.size[a];
        if (
          c(load[s] - z, s) + c(load[t] + z, t) < c(load[s], s) + c(load[t], t) - 1e-9 &&
          fits(a, t)
        ) {
          load[s] -= z;
          load[t] += z;
          at[a] = t;
          moved = true;
          break;
        }
      }
      for (let b = a + 1; b < m; b++) {
        work++;
        const x = at[a];
        const y = at[b];
        const dz = r.size[b] - r.size[a];
        if (x === y || dz === 0) continue;
        if (c(load[x] + dz, x) + c(load[y] - dz, y) >= c(load[x], x) + c(load[y], y) - 1e-9)
          continue;
        at[a] = at[b] = -1;
        load[x] -= r.size[a];
        load[y] -= r.size[b];
        if (fits(a, y) && fits(b, x)) {
          at[a] = y;
          at[b] = x;
          load[y] += r.size[a];
          load[x] += r.size[b];
          moved = true;
        } else {
          at[a] = x;
          at[b] = y;
          load[x] += r.size[a];
          load[y] += r.size[b];
        }
      }
    }
    if (!moved) break;
  }
}
