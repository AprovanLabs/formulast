import { seeded } from 'formulast';

export interface Estimate {
  lo: number;
  mode: number;
  hi: number;
  before: number[];
}

/** Mean duration under the chosen distribution. */
export const expected = (e: Estimate, pert: boolean) =>
  pert ? (e.lo + 4 * e.mode + e.hi) / 6 : (e.lo + e.mode + e.hi) / 3;

/** Length of the longest path for fixed durations. Tasks come in dependency order. */
export function longest(tasks: Estimate[], d: number[]) {
  const ef: number[] = [];
  let total = 0;
  tasks.forEach((t, i) => {
    let s = 0;
    for (const p of t.before) if (ef[p] > s) s = ef[p];
    ef.push(s + d[i]);
    if (ef[i] > total) total = ef[i];
  });
  return total;
}

const CELLS = 256;
const GRID = 256;

/**
 * Quantiles of a beta distribution with both shapes at least 1, at evenly spaced
 * probabilities. The density is bounded there, so midpoint sums over a fine grid give the
 * cumulative distribution.
 */
export function betaQuantiles(a: number, b: number) {
  const out = new Float64Array(CELLS + 1);
  const cdf = new Float64Array(GRID + 1);
  let sum = 0;
  for (let g = 0; g < GRID; g++) {
    const x = (g + 0.5) / GRID;
    sum += Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x));
    cdf[g + 1] = sum;
  }
  out[CELLS] = 1;
  let g = 0;
  for (let c = 1; c < CELLS; c++) {
    const want = (c / CELLS) * sum;
    while (g < GRID - 1 && cdf[g + 1] < want) g++;
    const span = cdf[g + 1] - cdf[g];
    out[c] = (g + (span > 0 ? (want - cdf[g]) / span : 0)) / GRID;
  }
  return out;
}

/**
 * Runs `trials` passes over a network given in dependency order. Keeps running sums so that
 * memory stays flat.
 */
export function simulate(tasks: Estimate[], pert: boolean, trials: number, seed: number) {
  const next = seeded(seed);
  const n = tasks.length;

  const lo = new Float64Array(n);
  const w = new Float64Array(n);
  const p1 = new Float64Array(n);
  const tables: Float64Array[] = [];
  const known = new Map<number, Float64Array>();
  const from = new Int32Array(n + 1);
  const preds: number[] = [];
  const sink = new Uint8Array(n).fill(1);
  tasks.forEach((t, i) => {
    tables.push(new Float64Array(0));
    lo[i] = t.lo;
    w[i] = t.hi - t.lo;
    if (w[i] > 0) {
      const r = (t.mode - t.lo) / w[i];
      p1[i] = r;
      if (pert) {
        let q = known.get(r);
        if (!q) {
          q = betaQuantiles(1 + 4 * r, 1 + 4 * (1 - r));
          known.set(r, q);
        }
        tables[i] = q;
      }
    }
    for (const p of t.before) {
      preds.push(p);
      sink[p] = 0;
    }
    from[i + 1] = preds.length;
  });
  const pred = Int32Array.from(preds);

  const dur = new Float64Array(n);
  const es = new Float64Array(n);
  const ef = new Float64Array(n);
  const on = new Uint8Array(n);
  const hits = new Float64Array(n);
  const sx = new Float64Array(n);
  const sxx = new Float64Array(n);
  const sxy = new Float64Array(n);
  const sf = new Float64Array(n);
  const totals = new Float64Array(trials);
  // Shift sums toward typical values to keep the correlation stable.
  const base = longest(
    tasks,
    tasks.map((t) => expected(t, pert)),
  );
  const mid = Float64Array.from(tasks, (t) => expected(t, pert));
  let sy = 0;
  let syy = 0;

  for (let k = 0; k < trials; k++) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      let d = lo[i];
      const wi = w[i];
      if (wi > 0) {
        if (pert) {
          const u = next() * CELLS;
          const c = u | 0;
          const q = tables[i];
          d += wi * (q[c] + (q[c + 1] - q[c]) * (u - c));
        } else {
          const u = next();
          const r = p1[i];
          d += u < r ? wi * Math.sqrt(u * r) : wi * (1 - Math.sqrt((1 - u) * (1 - r)));
        }
      }
      let s = 0;
      for (let j = from[i]; j < from[i + 1]; j++) {
        const v = ef[pred[j]];
        if (v > s) s = v;
      }
      dur[i] = d;
      es[i] = s;
      const e = s + d;
      ef[i] = e;
      if (e > total) total = e;
    }
    const eps = 1e-9 * (1 + total);
    const y = total - base;
    sy += y;
    syy += y * y;
    for (let i = n - 1; i >= 0; i--) {
      const e = ef[i];
      if (sink[i] ? e >= total - eps : on[i] === 1) {
        hits[i]++;
        on[i] = 0;
        const s = es[i] - eps;
        for (let j = from[i]; j < from[i + 1]; j++) if (ef[pred[j]] >= s) on[pred[j]] = 1;
      }
      const x = dur[i] - mid[i];
      sx[i] += x;
      sxx[i] += x * x;
      sxy[i] += x * y;
      sf[i] += e;
    }
    totals[k] = total;
  }

  const vy = syy - (sy * sy) / trials;
  const stats = tasks.map((t, i) => {
    const vx = sxx[i] - (sx[i] * sx[i]) / trials;
    let r = 0;
    if (t.hi > t.lo && vx > 0 && vy > 1e-12 * trials) {
      r = (sxy[i] - (sx[i] * sy) / trials) / Math.sqrt(vx * vy);
      r = Math.max(-1, Math.min(1, r));
    }
    return {
      mean: mid[i] + sx[i] / trials,
      finish: sf[i] / trials,
      criticality: (100 * hits[i]) / trials,
      correlation: r,
    };
  });
  totals.sort();
  return { totals, mean: base + sy / trials, sd: Math.sqrt(Math.max(0, vy / trials)), stats };
}
