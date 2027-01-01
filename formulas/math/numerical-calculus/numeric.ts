import { type Fn, type Meter, minimize } from '../_shared/w2-expressions-numerics';

// Gauss–Kronrod 7–15 rule (QUADPACK qk15). Odd indices are the Gauss nodes.
const XK = [
  0.9914553711208126, 0.9491079123427585, 0.8648644233597691, 0.7415311855993945,
  0.5860872354676911, 0.4058451513773972, 0.2077849550078985,
];
const WK = [
  0.022935322010529224, 0.06309209262997854, 0.10479001032225017, 0.14065325971552592,
  0.1690047266392679, 0.19035057806478542, 0.20443294007529889, 0.2094821410847278,
];
const WG = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];

interface Part {
  a: number;
  b: number;
  v: number;
  err: number;
  abs: number;
  depth: number;
}

export interface Integral {
  value: number;
  error: number;
  /** Integral of |f|. */
  abs: number;
  converged: boolean;
  method: string;
  /** Where the function had no value. */
  bad?: number;
  /** The hardest stretch, when it did not converge. */
  worst?: [number, number];
}

/** Evaluates, stepping just aside from an isolated hole such as sin(x)/x at 0. */
function sampler(
  fn: Fn,
  state: { bad?: number },
  lo: number,
  hi: number,
): (x: number, h: number) => number {
  return (x, h) => {
    let v = fn(x);
    if (Number.isFinite(v)) return v;
    const d = Math.max(h * 1e-7, 8 * Number.EPSILON * Math.abs(x));
    const [l, r] = [fn(x - d), fn(x + d)];
    if (Number.isFinite(l) && Number.isFinite(r)) {
      v = (l + r) / 2;
      return v;
    }
    // A node rounded onto an end of the interval, just outside the domain.
    const near = 1e-9 * (hi - lo) + 8 * Number.EPSILON * Math.abs(x);
    if (x - lo <= near && Number.isFinite(r)) return r;
    if (hi - x <= near && Number.isFinite(l)) return l;
    state.bad ??= x;
    return NaN;
  };
}

function gk(f: (x: number, h: number) => number, a: number, b: number, depth: number): Part {
  const c = (a + b) / 2;
  const h = (b - a) / 2;
  const fc = f(c, h);
  const vals = [fc];
  let k = fc * WK[7];
  let g = fc * WG[3];
  let abs = Math.abs(k);
  for (let i = 0; i < 7; i++) {
    const dx = h * XK[i];
    const l = f(c - dx, h);
    const r = f(c + dx, h);
    vals.push(l, r);
    k += WK[i] * (l + r);
    abs += WK[i] * (Math.abs(l) + Math.abs(r));
    if (i % 2) g += WG[i >> 1] * (l + r);
  }
  const mean = k / 2;
  let asc = WK[7] * Math.abs(fc - mean);
  for (let i = 0; i < 7; i++)
    asc += WK[i] * (Math.abs(vals[2 * i + 1] - mean) + Math.abs(vals[2 * i + 2] - mean));
  abs *= h;
  asc *= h;
  let err = Math.abs((k - g) * h);
  if (asc !== 0 && err !== 0) err = asc * Math.min(1, ((200 * err) / asc) ** 1.5);
  err = Math.max(err, 50 * Number.EPSILON * abs);
  return { a, b, v: k * h, err, abs, depth };
}

/** Globally adaptive Gauss–Kronrod quadrature on [a, b]. */
export function adaptive(
  fn: Fn,
  a: number,
  b: number,
  rel: number,
  meter: Meter,
  reserve: number,
  most = 150,
): Integral {
  const state: { bad?: number } = {};
  const f = sampler(fn, state, a, b);
  const method = 'Adaptive Gauss–Kronrod (7–15)';
  // Start from uneven slices so that a periodic integrand can't hide between nodes.
  const cuts = [0, 0.23, 0.5, 0.77, 1].map((t) => (t === 1 ? b : a + (b - a) * t));
  const parts: Part[] = [];
  for (let i = 0; i < 4; i++) parts.push(gk(f, cuts[i], cuts[i + 1], 0));
  const fail = (): Integral => ({
    value: NaN,
    error: NaN,
    abs: NaN,
    converged: false,
    method,
    bad: state.bad,
  });
  if (state.bad !== undefined) return fail();
  const frozen: Part[] = [];
  const total = (k: 'v' | 'err' | 'abs') => {
    let s = 0;
    for (const p of parts) s += p[k];
    for (const p of frozen) s += p[k];
    return s;
  };
  let converged = false;
  for (let n = 0; ; n++) {
    const [v, err, abs] = [total('v'), total('err'), total('abs')];
    if (!Number.isFinite(v) || !Number.isFinite(abs)) return fail();
    if (err <= Math.max(rel * Math.abs(v), rel * 1e-2 * abs, 100 * Number.EPSILON * abs)) {
      converged = true;
      break;
    }
    if (n >= most || meter.left < reserve || !parts.length) break;
    let w = 0;
    for (let i = 1; i < parts.length; i++) if (parts[i].err > parts[w].err) w = i;
    const p = parts[w];
    const m = (p.a + p.b) / 2;
    if (p.depth > 60 || m === p.a || m === p.b) {
      frozen.push(p);
      parts.splice(w, 1);
      continue;
    }
    const l = gk(f, p.a, m, p.depth + 1);
    const r = gk(f, m, p.b, p.depth + 1);
    if (state.bad !== undefined) return fail();
    parts[w] = l;
    parts.push(r);
  }
  let worst: Part | undefined;
  if (!converged) for (const p of [...parts, ...frozen]) if (!worst || p.err > worst.err) worst = p;
  return {
    value: total('v'),
    error: total('err'),
    abs: total('abs'),
    converged,
    method,
    worst: worst && [worst.a, worst.b],
  };
}

/** Whether mass per e-fold, sampled at shrinking distances, holds steady or grows. */
function persists(mass: number[]): boolean {
  const n = mass.length;
  if (n < 5) return false;
  const [p, q, r] = [mass[n - 5], mass[n - 3], mass[n - 1]];
  // Over a factor of 16 in distance, x^-0.98 loses 5% and 1/x loses nothing.
  return r > 0 && r >= 0.97 * q && q >= 0.97 * p;
}

/** Whether the integral blows up at `p`, approached from the side `dir` over `room`. */
export function divergesAt(fn: Fn, p: number, dir: number, room: number): boolean {
  const least = Math.max(1e-12 * room, 1e4 * Number.EPSILON * Math.abs(p));
  const mass: number[] = [];
  let first = 0;
  let last = 0;
  for (let d = room / 8; d >= least && mass.length < 16; d /= 4) {
    const y = Math.abs(fn(p + dir * d));
    if (y === Infinity) return mass.length > 0;
    if (Number.isNaN(y)) break;
    if (!mass.length) first = y;
    last = y;
    mass.push(y * d);
  }
  return last > 50 * first && persists(mass);
}

/**
 * Judges a tail far from `start`. Returns Infinity when it diverges, otherwise a rough
 * size of what lies beyond the reach of the quadrature.
 */
export function tailMass(fn: Fn, start: number, dir: number): number {
  const mass: number[] = [];
  let d = 1e2;
  for (let i = 0; i < 18; i++, d *= 4.3) {
    // The largest of a few nearby samples, so that oscillation isn't read at a zero.
    let y = 0;
    for (const k of [1, 1.0137, 1.0291]) {
      const v = Math.abs(fn(start + dir * d * k));
      if (v === Infinity) return Infinity;
      if (Number.isNaN(v)) return 0;
      y = Math.max(y, v);
    }
    mass.push(y * d);
  }
  if (persists(mass)) return Infinity;
  const [q, r] = [mass[13], mass[17]];
  if (!(r > 0) || !(q > r)) return r;
  const rate = Math.log(q / r) / (4 * Math.log(4.3));
  return r / rate;
}

/** Looks for a divergent singularity at either end of [a, b] or near `worst`. */
export function findBlowup(fn: Fn, a: number, b: number, worst?: [number, number]): number | null {
  const w = b - a;
  if (divergesAt(fn, a, 1, w)) return a;
  if (divergesAt(fn, b, -1, w)) return b;
  if (!worst) return null;
  const pad = Math.max(worst[1] - worst[0], 1e-6 * w) * 2;
  const [l, r] = [Math.max(a, worst[0] - pad), Math.min(b, worst[1] + pad)];
  const height = (x: number) => {
    const y = Math.abs(fn(x));
    return Number.isNaN(y) || y === Infinity ? -1e300 : -Math.log(y + 1e-300);
  };
  let best = l;
  let top = Infinity;
  for (let i = 0; i <= 24; i++) {
    const x = l + ((r - l) * i) / 24;
    const h = height(x);
    if (h < top) [best, top] = [x, h];
  }
  const step = (r - l) / 24;
  let p = minimize(height, Math.max(a, best - step), Math.min(b, best + step), 1e-15 * w, 90).x;
  for (const digits of [4, 6, 9, 12]) {
    const q = Math.round(p / (w / 10 ** digits)) * (w / 10 ** digits);
    const nice = Number(q.toPrecision(12));
    if (nice >= a && nice <= b && height(nice) <= height(p)) {
      p = nice;
      break;
    }
  }
  const room = Math.min(p - a, b - p);
  if (room <= 1e-9 * w) return null;
  return divergesAt(fn, p, 1, room) || divergesAt(fn, p, -1, room) ? p : null;
}

/**
 * Tanh-sinh quadrature, which copes with integrable singularities at the ends.
 * `f(t, fromA, fromB)` gets the position and its exact distances to both ends.
 */
export function tanhSinh(
  f: (x: number, da: number, db: number) => number,
  a: number,
  b: number,
  rel: number,
  meter: Meter,
  reserve: number,
): Integral | null {
  const half = (b - a) / 2;
  const c = (a + b) / 2;
  let sum = 0;
  let abs = 0;
  let prev = NaN;
  let err = Infinity;
  let h = 1;
  let used = 1;
  let broken = false;
  const point = (t: number): boolean => {
    const u = (Math.PI / 2) * Math.sinh(t);
    const q = Math.exp(-2 * Math.abs(u));
    const dist = (2 * q) / (1 + q); // 1 - tanh|u|
    const w = ((Math.PI / 2) * Math.cosh(t) * 4 * q) / ((1 + q) * (1 + q));
    if (dist < 1e-280 || w === 0) return false;
    const d = dist * half;
    const x = t === 0 ? c : t < 0 ? a + d : b - d;
    if (t !== 0 && (x === a || x === b)) return false;
    const v = t < 0 ? f(x, d, b - a - d) : f(x, b - a - d, d);
    if (!Number.isFinite(v)) {
      if (dist > 1e-6) broken = true;
      return false;
    }
    sum += w * v;
    abs += w * Math.abs(v);
    return true;
  };
  point(0);
  for (let level = 0; level < 8; level++) {
    const stride = level === 0 ? 1 : 2;
    for (const s of [-1, 1]) for (let k = 1; k * h < 6.5; k += stride) if (!point(s * k * h)) break;
    if (broken) return null;
    used = h;
    const v = sum * h * half;
    if (level > 1) {
      err = Math.abs(v - prev);
      if (err <= Math.max(rel * Math.abs(v), rel * 1e-2 * abs * h * half)) {
        return {
          value: v,
          error: Math.max(err, 50 * Number.EPSILON * abs * h * half),
          abs: abs * h * half,
          converged: true,
          method: 'Tanh-sinh quadrature',
        };
      }
    }
    prev = v;
    if (meter.left < reserve) break;
    h /= 2;
  }
  return Number.isFinite(prev) && Number.isFinite(err)
    ? {
        value: prev,
        error: err,
        abs: abs * used * half,
        converged: false,
        method: 'Tanh-sinh quadrature',
      }
    : null;
}

// ---------------------------------------------------------------- Derivatives

export interface Slope {
  value: number;
  error: number;
  method: string;
  /** True when the two sides disagree, as at a corner. */
  kink?: boolean;
  /** True when the slope keeps growing as the step shrinks. */
  vertical?: boolean;
}

/** Ridders' extrapolation of a difference formula over shrinking steps. */
function ridders(est: (h: number) => number, h0: number, order: number) {
  const R = 1.4;
  const F = R ** order;
  let h = h0;
  let col = [est(h)];
  let best = col[0];
  let err = Infinity;
  for (let i = 1; i < 14; i++) {
    h /= R;
    const next = [est(h)];
    if (!Number.isFinite(next[0])) break;
    let fac = F;
    for (let j = 1; j <= i; j++) {
      const v = (next[j - 1] * fac - col[j - 1]) / (fac - 1);
      next.push(v);
      fac *= F;
      const e = Math.max(Math.abs(v - next[j - 1]), Math.abs(v - col[j - 1]));
      if (e <= err) {
        err = e;
        best = v;
      }
    }
    if (Math.abs(next[i] - col[i - 1]) >= 2 * err && i > 4) break;
    col = next;
  }
  return { value: best, error: err };
}

/** The derivative of order 1 or 2 at x. `hint` is a typical length scale. */
export function derivative(fn: Fn, x: number, order: 1 | 2, hint = 1): Slope | null {
  const f0 = fn(x);
  if (!Number.isFinite(f0)) return null;
  const ax = Math.abs(x);
  const floor = Math.max(1e-11 * ax, 1e-300);

  const central = (h: number) => {
    const [r, l] = [x + h, x - h];
    const d = (r - l) / 2;
    return order === 1 ? (fn(r) - fn(l)) / (2 * d) : (fn(r) - 2 * f0 + fn(l)) / (d * d);
  };
  const sided = (s: number) => (h: number) => {
    const p = x + s * h;
    const d = Math.abs(p - x);
    const f1 = fn(p);
    const f2 = fn(x + 2 * s * d);
    if (order === 1) return (s * (-3 * f0 + 4 * f1 - f2)) / (2 * d);
    const f3 = fn(x + 3 * s * d);
    return (2 * f0 - 5 * f1 + 4 * f2 - f3) / (d * d);
  };
  type Try = { value: number; error: number; h: number };
  const size = (v: number, h: number) => Math.abs(v) * (order === 1 ? h : h * h);
  const noise = (r: Try) =>
    (8 * Number.EPSILON * Math.max(Math.abs(f0), size(r.value, r.h))) /
    (order === 1 ? r.h : r.h * r.h);

  const attempt = (est: (h: number) => number): Try | null => {
    const starts =
      ax > 0 ? [0.1 * ax, 0.01 * ax, 0.001 * ax] : [0.1 * hint, 0.01 * hint, 0.001 * hint];
    if (ax > 0 && ax < 0.1 * hint) starts.push(0.05 * hint);
    if (ax > 10 * hint) starts.push(0.5 * hint);
    let best: Try | null = null;
    const score = (t: Try) => Math.max(t.error, noise(t));
    const tryAt = (h: number) => {
      if (h < 100 * floor || !Number.isFinite(est(h))) return false;
      const r = { ...ridders(est, h, 2), h };
      if (!Number.isFinite(r.value) || !Number.isFinite(r.error)) return false;
      if (!best || score(r) < score(best)) best = r;
      return r.error <= 1e-11 * Math.abs(r.value);
    };
    for (const h of starts) if (tryAt(h)) return best;
    // Close to a pole or a sharp feature, only much smaller steps behave.
    for (let h = starts[2] / 10, i = 0; i < 5; i++, h /= 10) {
      const b = best as Try | null;
      if (b && (b.error <= 1e-7 * Math.abs(b.value) || b.error <= 10 * noise(b))) break;
      if (tryAt(h)) break;
    }
    return best;
  };
  const finish = (r: Try, method: string, est: (h: number) => number): Slope => {
    const out: Slope = { value: r.value, error: Math.max(r.error, noise(r)), method };
    if (order === 1 && r.error > 1e-4 * Math.abs(r.value)) {
      const h = Math.max(r.h, 1e5 * floor);
      const [s1, s2, s3, s4] = [h, h / 8, h / 64, h / 512].map((k) => Math.abs(est(k)));
      if (s1 > 0 && s2 > 1.3 * s1 && s3 > 1.3 * s2 && s4 > 1.3 * s3) out.vertical = true;
    }
    return out;
  };

  const c = attempt(central);
  if (c) {
    const out = finish(c, "Ridders' extrapolation", central);
    if (order === 1) {
      // Compare one-sided slopes to catch a corner such as |x| at 0.
      const h = Math.max(c.h / 20, 1e3 * floor);
      const [l1, r1] = [sided(-1)(h), sided(1)(h)];
      const [l2, r2] = [sided(-1)(h / 4), sided(1)(h / 4)];
      const [g1, g2] = [Math.abs(l1 - r1), Math.abs(l2 - r2)];
      const big = Math.max(Math.abs(l2), Math.abs(r2));
      const fuzz = (800 * Number.EPSILON * Math.abs(f0)) / (h / 4);
      if (g2 > 1e-4 * big + fuzz && g2 > 0.6 * g1) {
        out.kink = true;
        out.error = Math.max(out.error, g2 / 2);
      }
    }
    return out;
  }
  for (const s of [1, -1]) {
    const r = attempt(sided(s));
    if (r)
      return finish(
        r,
        s > 0 ? 'One-sided differences (right)' : 'One-sided differences (left)',
        sided(s),
      );
  }
  return null;
}
