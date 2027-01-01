// Two-phase simplex on a dense tableau.

export interface Row {
  a: number[];
  op: '<=' | '>=' | '=';
  b: number;
}

export type Solution =
  | { status: 'infeasible' | 'unbounded' | 'limit'; pivots: number }
  | {
      status: 'optimal';
      pivots: number;
      x: number[];
      /** Change in the maximized objective per unit increase of each row's `b`. */
      dual: number[];
      /** Change in the maximized objective per unit forced into each variable. */
      reduced: number[];
    };

const EPS = 1e-9;

/** Maximizes c·x subject to the rows and x ≥ 0. */
export function simplex(c: number[], rows: Row[], maxPivots = 1500, maxWork = 400_000): Solution {
  const n = c.length;
  const m = rows.length;
  // Scale so that tolerances mean the same for every model.
  let cmax = 0;
  for (const v of c) cmax = Math.max(cmax, Math.abs(v));
  cmax ||= 1;
  const scale: number[] = [];
  const flip: number[] = [];
  const width = n + 2 * m + 1;
  const rhs = width - 1;
  const T: Float64Array[] = [];
  const basis: number[] = [];
  let arts = 0;
  rows.forEach((r, i) => {
    let s = 0;
    for (const v of r.a) s = Math.max(s, Math.abs(v));
    s ||= 1;
    const f = r.b < 0 ? -1 : 1;
    scale.push(s);
    flip.push(f);
    const t = new Float64Array(width);
    for (let j = 0; j < n; j++) t[j] = (f * r.a[j]) / s;
    t[rhs] = (f * r.b) / s;
    const op = f === 1 || r.op === '=' ? r.op : r.op === '<=' ? '>=' : '<=';
    // Column n+i is the slack of row i; n+m+i is its artificial, which also records the dual.
    t[n + m + i] = 1;
    if (op === '<=') {
      t[n + i] = 1;
      basis.push(n + i);
    } else {
      if (op === '>=') t[n + i] = -1;
      basis.push(n + m + i);
      arts++;
    }
    T.push(t);
  });
  // Artificial columns of <= rows only track the inverse basis and never enter.
  const usable = (j: number) => j < n + m;

  let pivots = 0;
  let work = 0;
  const pivot = (r: number, k: number, obj: Float64Array) => {
    const p = T[r];
    const d = p[k];
    for (let j = 0; j < width; j++) p[j] /= d;
    p[k] = 1;
    for (let i = 0; i <= m; i++) {
      if (i === r) continue;
      const t = i === m ? obj : T[i];
      const g = t[k];
      if (g === 0) continue;
      for (let j = 0; j < width; j++) t[j] -= g * p[j];
      t[k] = 0;
    }
    basis[r] = k;
    pivots++;
    work += (m + 1) * width;
  };

  const optimize = (obj: Float64Array): 'optimal' | 'unbounded' | 'limit' => {
    let stalled = 0;
    for (;;) {
      const bland = stalled > 30;
      let k = -1;
      let best = EPS;
      for (let j = 0; j < n + m; j++)
        if (obj[j] > best) {
          k = j;
          best = obj[j];
          if (bland) break;
        }
      if (k < 0) return 'optimal';
      let r = -1;
      let ratio = Infinity;
      for (let i = 0; i < m; i++) {
        const a = T[i][k];
        if (a <= EPS) continue;
        const q = Math.max(0, T[i][rhs]) / a;
        if (r < 0 || q < ratio - 1e-12 * Math.max(1, ratio)) {
          r = i;
          ratio = q;
        } else if (q <= ratio + 1e-12 * Math.max(1, ratio)) {
          // Prefer driving out an artificial, then Bland's rule.
          const out = !usable(basis[i]) && usable(basis[r]);
          const keep = usable(basis[i]) && !usable(basis[r]);
          if (out || (!keep && basis[i] < basis[r])) {
            r = i;
            ratio = Math.min(ratio, q);
          }
        }
      }
      if (r < 0) return 'unbounded';
      if (pivots >= maxPivots || work > maxWork) return 'limit';
      stalled = ratio <= EPS ? stalled + 1 : 0;
      pivot(r, k, obj);
    }
  };

  const objective = (cost: (j: number) => number) => {
    const obj = new Float64Array(width);
    for (let j = 0; j < rhs; j++) obj[j] = cost(j);
    for (let i = 0; i < m; i++) {
      const g = cost(basis[i]);
      if (g === 0) continue;
      for (let j = 0; j < width; j++) obj[j] -= g * T[i][j];
    }
    return obj;
  };

  if (arts) {
    const obj = objective((j) => (j >= n + m ? -1 : 0));
    if (optimize(obj) === 'limit') return { status: 'limit', pivots };
    for (let i = 0; i < m; i++) {
      if (usable(basis[i])) continue;
      if (T[i][rhs] > 1e-7 * Math.max(1, Math.abs(rows[i].b) / scale[i]))
        return { status: 'infeasible', pivots };
      // A redundant row: swap in any real column, or leave the artificial at zero.
      T[i][rhs] = 0;
      for (let j = 0; j < n + m; j++)
        if (Math.abs(T[i][j]) > 1e-7) {
          pivot(i, j, obj);
          break;
        }
    }
  }

  const obj = objective((j) => (j < n ? c[j] / cmax : 0));
  const end = optimize(obj);
  if (end !== 'optimal') return { status: end, pivots };
  const x = new Array<number>(n).fill(0);
  for (let i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = Math.max(0, T[i][rhs]);
  return {
    status: 'optimal',
    pivots,
    x,
    dual: rows.map((_, i) => (-obj[n + m + i] * cmax * flip[i]) / scale[i]),
    reduced: x.map((_, j) => obj[j] * cmax),
  };
}
