import { gammaCdf, lgamma } from '../_shared/gamma';
import { cdf, quickCdf, zOf } from '../_shared/normal';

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
  method: 'exact' | 'approx';
}

/** Shifted lognormal fit to three moments, for large portfolios. */
function approx(avg: number, sd: number, skew: number): Dist {
  if (skew < 0.005)
    return {
      method: 'approx',
      quantile: (p) => Math.max(0, avg + sd * zOf(p)),
      tailMean: (p) => {
        const z = zOf(p);
        return avg + (sd * Math.exp(-0.5 * z * z)) / Math.sqrt(2 * Math.PI) / (1 - p);
      },
    };
  // Solve (w + 2) sqrt(w - 1) = skew for w = exp(sigma²).
  const w = 2 * Math.cosh((1 / 3) * Math.acosh(1 + (skew * skew) / 2)) - 1;
  const s = Math.sqrt(Math.log(w));
  const scale = sd / Math.sqrt(w - 1);
  const shift = avg - scale;
  const mu = Math.log(scale) - (s * s) / 2;
  return {
    method: 'approx',
    quantile: (p) => Math.max(0, shift + Math.exp(mu + s * zOf(p))),
    tailMean: (p) => shift + (scale * cdf(s - zOf(p))) / (1 - p),
  };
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
    method: 'exact',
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
  if (freq > 100 && top / (N / 2) > mean / 2) return approx(avg, sd, skew);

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
  const r = disp > 1 ? freq / (disp - 1) : 0;
  for (let i = 0; i < n; i++) {
    let er: number;
    let ei: number;
    if (disp === 1) {
      er = freq * (re[i] - 1);
      ei = freq * im[i];
    } else {
      // r log(1 / (1 + (disp-1)(1 - phi)))
      const b = disp - 1;
      const dr = 1 + b * (1 - re[i]);
      const di = -b * im[i];
      er = -r * 0.5 * Math.log(dr * dr + di * di);
      ei = -r * Math.atan2(di, dr);
    }
    const mag = Math.exp(er);
    re[i] = mag * Math.cos(ei);
    im[i] = mag * Math.sin(ei);
  }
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
  return { quantile, tailMean, method: 'exact' };
}
