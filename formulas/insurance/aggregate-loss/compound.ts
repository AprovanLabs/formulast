import { gammaCdf, lgamma } from '../_shared/gamma';
import { quickCdf, zOf } from '../_shared/normal';

export interface Model {
  freq: number;
  /** Variance of the claim count divided by its mean; 1 is Poisson. */
  disp: number;
  mean: number;
  cv: number;
  shape: 'gamma' | 'lognormal' | 'fixed';
}

export function moments(m: Model) {
  const { freq, disp, mean, cv } = m;
  const c2 = cv * cv;
  const x2 = mean * mean * (1 + c2);
  const x3 = mean ** 3 * (m.shape === 'lognormal' ? (1 + c2) ** 3 : (1 + c2) * (1 + 2 * c2));
  const avg = freq * mean;
  const v = freq * (x2 + (disp - 1) * mean * mean);
  // Third cumulant of a Poisson or negative binomial sum.
  const k = disp - 1;
  const k3 = freq * (x3 + 3 * k * mean * x2 + 2 * k * k * mean ** 3);
  const sd = Math.sqrt(v);
  const p0 = disp === 1 ? Math.exp(-freq) : Math.exp((-freq / k) * Math.log(disp));
  return { avg, sd, skew: k3 / sd ** 3, p0 };
}

function fft(re: Float64Array, im: Float64Array, inv: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const t = re[i];
      re[i] = re[j];
      re[j] = t;
      const u = im[i];
      im[i] = im[j];
      im[j] = u;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let a = i; a < i + half; a++) {
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
  if (inv)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

export interface Dist {
  quantile: (p: number) => number;
  tailMean: (p: number) => number;
}

/** Exact distribution when every claim has the same size. */
function counts(freq: number, disp: number, size: number): Dist {
  const sd = Math.sqrt(freq * disp);
  const r = freq / (disp - 1);
  const logp = (k: number) =>
    disp === 1
      ? k * Math.log(freq) - freq - lgamma(k + 1)
      : lgamma(k + r) - lgamma(r) - lgamma(k + 1) - r * Math.log(disp) + k * Math.log(1 - 1 / disp);
  const lo = Math.max(0, Math.floor(freq - 10 * sd));
  const hi = Math.ceil(freq + 40 * sd + 40 * disp);
  const pmf: number[] = [];
  const cum: number[] = [];
  let acc = 0;
  for (let k = lo; k <= hi; k++) {
    const v = Math.exp(logp(k));
    pmf.push(v);
    acc += v;
    cum.push(acc);
    if (k > freq && v < 1e-13) break;
  }
  const find = (p: number) => {
    for (let i = 0; i < cum.length; i++) if (cum[i] >= p * acc - 1e-12) return i;
    return cum.length - 1;
  };
  return {
    quantile: (p) => (lo + find(p)) * size,
    tailMean: (p) => {
      const i = find(p);
      let s = (cum[i] / acc - p) * (lo + i);
      for (let j = i + 1; j < pmf.length; j++) s += (pmf[j] / acc) * (lo + j);
      return (s / (1 - p)) * size;
    },
  };
}

const N = 4096;

export function distribution(m: Model): Dist {
  const { avg, sd, skew, p0 } = moments(m);
  const { freq, disp, mean, cv } = m;
  if (m.shape === 'fixed') return counts(freq, disp, mean);
  // Upper end of the grid: well beyond the 99.9th percentile.
  const z = 4.5;
  let top = avg + sd * (z + (Math.min(skew, 20) * (z * z - 1)) / 6);
  const sig = Math.sqrt(Math.log(1 + cv * cv));
  const mu = Math.log(mean) - (sig * sig) / 2;
  const alpha = 1 / (cv * cv);
  const theta = mean * cv * cv;
  // Make room for one very large claim.
  const q = Math.min(0.5, 2e-5 / Math.max(freq, 0.05));
  const zq = -zOf(q);
  const big =
    m.shape === 'lognormal'
      ? Math.exp(mu + sig * zq)
      : theta * alpha * (1 - 1 / (9 * alpha) + zq / (3 * Math.sqrt(alpha))) ** 3 +
        (alpha < 1 ? -theta * Math.log(q) : 0);
  top = Math.max(top, avg + big);
  if (freq > 100) return windowed(m, avg, sd);

  const used = N / 2;
  const h = top / used;
  const n = N;
  const f = new Float64Array(n);
  const F =
    m.shape === 'lognormal'
      ? (x: number) => quickCdf((Math.log(x) - mu) / sig)
      : (x: number) => gammaCdf(alpha, x / theta);
  // Limited expected value E[min(X, x)].
  const L =
    m.shape === 'lognormal'
      ? (x: number, c: number) =>
          mean * quickCdf((Math.log(x) - mu - sig * sig) / sig) + x * (1 - c)
      : (x: number, c: number) => mean * gammaCdf(alpha + 1, x / theta) + x * (1 - c);
  // Mean-preserving discretization.
  let prevL = 0;
  let prevMass = 0;
  let c = 0;
  for (let i = 0; i < used; i++) {
    const x = (i + 1) * h;
    c = F(x);
    const l = L(x, c);
    const mass = (l - prevL) / h;
    f[i] = i === 0 ? 1 - mass : prevMass - mass;
    prevL = l;
    prevMass = mass;
    if (c > 1 - 1e-12) {
      f[i + 1] = Math.max(0, mass);
      prevMass = 0;
      break;
    }
  }
  if (prevMass > 0) f[used] = prevMass;
  // Exponential tilting limits aliasing.
  const tilt = 20 / n;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.max(0, f[i]) * Math.exp(-tilt * i);
  fft(re, im, false);
  compound(re, im, freq, disp);
  fft(re, im, true);
  const len = used + 1;
  const g = new Float64Array(len);
  const cum = new Float64Array(len);
  let acc = 0;
  for (let i = 0; i < len; i++) {
    const v = Math.max(i === 0 ? p0 : 0, re[i] * Math.exp(tilt * i));
    g[i] = v < 1e-13 ? 0 : v;
    acc += g[i];
    cum[i] = acc;
  }
  const find = (p: number) => {
    let lo = 0;
    let hi = len - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] >= p - 1e-12) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const quantile = (p: number) => {
    if (p <= p0) return 0;
    const i = find(p);
    // Mass at i stands for the interval around i·h.
    if (i === 0) return 0.5 * h * ((p - p0) / Math.max(1e-300, cum[0] - p0));
    const before = cum[i] - g[i] / 2;
    if (p >= before) {
      const next = i + 1 < len ? cum[i] + g[i + 1] / 2 : 1;
      return (i + Math.min(1, (p - before) / Math.max(1e-300, next - before))) * h;
    }
    if (i === 1) return (0.5 + (0.5 * (p - cum[0])) / Math.max(1e-300, before - cum[0])) * h;
    const prev = cum[i - 1] - g[i - 1] / 2;
    return (i - 1 + (p - prev) / Math.max(1e-300, before - prev)) * h;
  };
  const tailMean = (p: number) => {
    const i = find(p);
    let s = Math.max(0, cum[i] - p) * i * h;
    for (let j = i + 1; j < len; j++) s += g[j] * j * h;
    const rest = Math.max(0, 1 - acc);
    s += rest * (len - 1) * h;
    return Math.max(quantile(p), s / (1 - p));
  };
  return { quantile, tailMean };
}

/** Applies the claim count's generating function to the severity transform in place. */
function compound(re: Float64Array, im: Float64Array, freq: number, disp: number) {
  const b = disp - 1;
  const r = b > 0 ? freq / b : 0;
  for (let i = 0; i < re.length; i++) {
    let er = freq * (re[i] - 1);
    let ei = freq * im[i];
    if (b > 0) {
      // r log(1 / (1 + b (1 − phi)))
      const dr = 1 + b * (1 - re[i]);
      const di = -b * im[i];
      er = -r * 0.5 * Math.log(dr * dr + di * di);
      ei = -r * Math.atan2(di, dr);
    }
    const mag = Math.exp(er);
    re[i] = mag * Math.cos(ei);
    im[i] = mag * Math.sin(ei);
  }
}

/**
 * Convolution for large portfolios on a grid that covers only the range where
 * the total can plausibly fall. Claims larger than the grid are left out of it,
 * so the outcomes they cause lie beyond its end.
 */
function windowed(m: Model, avg: number, sd: number): Dist {
  const { freq, disp, mean, cv } = m;
  const sig = Math.sqrt(Math.log(1 + cv * cv));
  const mu = Math.log(mean) - (sig * sig) / 2;
  const alpha = 1 / (cv * cv);
  const theta = mean * cv * cv;
  const logn = m.shape === 'lognormal';
  // P(X > x) and E[(X − x)+].
  const sf = (x: number) =>
    logn ? quickCdf((mu - Math.log(x)) / sig) : 1 - gammaCdf(alpha, x / theta);
  const excess = (x: number, s: number) =>
    Math.max(
      0,
      mean *
        (logn
          ? quickCdf((mu + sig * sig - Math.log(x)) / sig)
          : 1 - gammaCdf(alpha + 1, x / theta)) -
        x * s,
    );

  // Claim size exceeded with probability q.
  const q = 2e-4 / freq;
  let big: number;
  if (logn) big = Math.exp(mu - sig * zOf(q));
  else {
    let lo = 0;
    let hi = mean + 60 * theta + 10 * mean;
    for (let k = 0; k < 50; k++) {
      const mid = (lo + hi) / 2;
      if (sf(mid) > q) lo = mid;
      else hi = mid;
    }
    big = hi;
  }
  const low = Math.max(0, avg - 7 * sd - 4 * disp * mean);
  const high = avg + Math.max(5 * sd + 10 * (disp - 1) * mean, big + 2 * sd);
  const n = N;
  const used = Math.floor(n * 0.9);
  const h = (high - low) / used;
  const off = Math.floor(low / h);

  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const tilt = 20 / n;
  let prevL = 0;
  let prevMass = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 1) * h;
    const s = sf(x);
    const l = mean - excess(x, s);
    const mass = (l - prevL) / h;
    re[i] = Math.max(0, i === 0 ? 1 - mass : prevMass - mass) * Math.exp(-tilt * i);
    prevL = l;
    prevMass = mass;
    if (s < 1e-13) {
      if (i + 1 < n) re[i + 1] = Math.max(0, mass) * Math.exp(-tilt * (i + 1));
      break;
    }
  }
  fft(re, im, false);
  compound(re, im, freq, disp);
  // Rotate the result so that index 0 holds the total off·h.
  const gain = Math.exp(tilt * off);
  for (let i = 0; i < n; i++) {
    const k = i <= n / 2 ? i : i - n;
    const ang = (2 * Math.PI * ((k * off) % n)) / n;
    const c = Math.cos(ang) * gain;
    const s = Math.sin(ang) * gain;
    const a = re[i];
    const b = im[i];
    re[i] = a * c - b * s;
    im[i] = a * s + b * c;
  }
  fft(re, im, true);
  const g = new Float64Array(used);
  const cum = new Float64Array(used);
  let acc = 0;
  for (let i = 0; i < used; i++) {
    const v = re[i] * Math.exp(tilt * i);
    g[i] = v < 1e-12 ? 0 : v;
    acc += g[i];
    cum[i] = acc;
  }
  const find = (p: number) => {
    let lo = 0;
    let hi = used - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] >= p) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const at = (i: number) => (off + i) * h;
  const quantile = (p: number) => {
    const i = find(p);
    const frac = g[i] > 0 ? (p - (cum[i] - g[i])) / g[i] : 0.5;
    return Math.max(0, at(i + Math.min(1, frac) - 0.5));
  };
  const end = at(used - 1);
  const u = end - avg;
  const beyond = freq * excess(u, sf(u));
  const tailMean = (p: number) => {
    const i = find(p);
    let s = Math.max(0, cum[i] - p) * at(i);
    for (let j = i + 1; j < used; j++) s += g[j] * at(j);
    // Outcomes past the end are driven by one large claim.
    s += Math.max(0, 1 - acc) * end + beyond;
    return Math.max(quantile(p), s / (1 - p));
  };
  return { quantile, tailMean };
}
