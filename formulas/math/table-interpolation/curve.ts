export type Method = 'linear' | 'spline' | 'pchip' | 'previous' | 'next' | 'nearest';

/** Slopes at each knot of a natural cubic spline (zero curvature at both ends). */
function natural(h: number[], d: number[]): number[] {
  const n = h.length + 1;
  const m = new Array<number>(n).fill(0);
  const up = new Array<number>(n).fill(0);
  const rhs = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const diag = 2 * (h[i - 1] + h[i]) - h[i - 1] * up[i - 1];
    up[i] = h[i] / diag;
    rhs[i] = (6 * (d[i] - d[i - 1]) - h[i - 1] * rhs[i - 1]) / diag;
  }
  for (let i = n - 2; i > 0; i--) m[i] = rhs[i] - up[i] * m[i + 1];
  const s = new Array<number>(n);
  for (let i = 0; i < n - 1; i++) s[i] = d[i] - (h[i] * (2 * m[i] + m[i + 1])) / 6;
  s[n - 1] = d[n - 2] + (h[n - 2] * (m[n - 2] + 2 * m[n - 1])) / 6;
  return s;
}

/** End slope of the Fritsch–Carlson method, limited so the end piece keeps its shape. */
function edge(h0: number, h1: number, d0: number, d1: number): number {
  const s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
  if (Math.sign(s) !== Math.sign(d0)) return 0;
  if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
  return s;
}

/** Slopes of a shape-preserving piecewise cubic (PCHIP). */
function monotone(h: number[], d: number[]): number[] {
  const n = h.length + 1;
  if (n === 2) return [d[0], d[0]];
  const s = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const [a, b] = [d[i - 1], d[i]];
    if (a === 0 || b === 0 || a > 0 !== b > 0) continue;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    s[i] = (w1 + w2) / (w1 / a + w2 / b);
  }
  s[0] = edge(h[0], h[1], d[0], d[1]);
  s[n - 1] = edge(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
  return s;
}

/** Index of the piece holding `q`, clamped to the end pieces. */
export function piece(xs: number[], q: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= q) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** A curve through sorted points. Outside the points it continues the end piece. */
export function curve(xs: number[], ys: number[], method: Method) {
  const h: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const s = method === 'spline' ? natural(h, d) : method === 'pchip' ? monotone(h, d) : d;
  const last = xs.length - 1;
  return (q: number): { y: number; slope: number } => {
    const i = piece(xs, q);
    const w = h[i];
    const t = (q - xs[i]) / w;
    switch (method) {
      case 'previous':
        return { y: q >= xs[last] ? ys[last] : ys[i], slope: 0 };
      case 'next':
        return { y: q <= xs[i] ? ys[i] : ys[i + 1], slope: 0 };
      case 'nearest':
        return { y: q <= xs[i] + w / 2 ? ys[i] : ys[i + 1], slope: 0 };
      case 'linear':
        return { y: q === xs[i + 1] ? ys[i + 1] : ys[i] + t * (ys[i + 1] - ys[i]), slope: d[i] };
    }
    if (q === xs[i]) return { y: ys[i], slope: s[i] };
    if (q === xs[i + 1]) return { y: ys[i + 1], slope: s[i + 1] };
    const a = (s[i] + s[i + 1] - 2 * d[i]) / (w * w);
    const b = (3 * d[i] - 2 * s[i] - s[i + 1]) / w;
    const u = q - xs[i];
    return { y: ys[i] + u * (s[i] + u * (b + u * a)), slope: s[i] + u * (2 * b + 3 * a * u) };
  };
}

/** Points that draw the curve between `from` and `to`. */
export function trace(
  xs: number[],
  ys: number[],
  method: Method,
  at: (q: number) => number,
  from: number,
  to: number,
): [number, number][] {
  const out: [number, number][] = [];
  const add = (x: number, y = at(x)) => out.push([x, y]);
  const last = xs.length - 1;
  const step = method === 'previous' || method === 'next' || method === 'nearest';
  if (step) {
    add(from, ys[0]);
    for (let i = 0; i < last; i++) {
      const jump =
        method === 'previous' ? xs[i + 1] : method === 'next' ? xs[i] : (xs[i] + xs[i + 1]) / 2;
      add(jump, ys[i]);
      add(jump, ys[i + 1]);
    }
    add(to, ys[last]);
    return out;
  }
  const per = method === 'linear' ? 1 : Math.max(1, Math.min(16, Math.floor(240 / last)));
  const tail = (a: number, b: number, k: number) => {
    for (let j = 0; j < k; j++) add(a + ((b - a) * j) / k);
  };
  const ends = method === 'linear' ? 1 : 12;
  if (from < xs[0]) tail(from, xs[0], ends);
  for (let i = 0; i < last; i++) tail(xs[i], xs[i + 1], per);
  if (to > xs[last]) tail(xs[last], to, ends);
  add(to);
  return out;
}
