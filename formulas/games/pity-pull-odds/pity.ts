/** Chance that pull `n` (counted from 1 since the last rare item) gives a rare item. */
export interface Pity {
  base: number;
  hard: number;
  softStart: number;
  softStep: number;
}

/** Distribution of pulls until the next rare item after `done` misses. Index 0 is unused. */
export function rareAfter(p: Pity, done: number): number[] {
  const out = [0];
  let left = 1;
  for (let n = done + 1; n <= p.hard; n++) {
    let r = p.base;
    if (p.softStep > 0 && n >= p.softStart) r = Math.min(1, r + p.softStep * (n - p.softStart + 1));
    if (n === p.hard || r >= 1) {
      out.push(left);
      break;
    }
    out.push(left * r);
    left *= 1 - r;
  }
  return out;
}

export function meanOf(d: number[]): number {
  let m = 0;
  for (let i = 1; i < d.length; i++) m += i * d[i];
  return m;
}

function fft(re: Float64Array, im: Float64Array, sign: number) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  const cos = new Float64Array(n >> 1);
  const sin = new Float64Array(n >> 1);
  for (let i = 0; i < n >> 1; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = sign * Math.sin((2 * Math.PI * i) / n);
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const stride = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * stride];
        const wi = sin[k * stride];
        const a = i + k;
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

function direct(a: number[], b: number[]): number[] {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 1; i < a.length; i++) {
    const x = a[i];
    if (x === 0) continue;
    for (let j = 1; j < b.length; j++) out[i + j] += x * b[j];
  }
  return out;
}

function oneCopy(first: number[], fresh: number[], share: number): number[] {
  if (share >= 1) return first;
  const out = direct(first, fresh).map((x) => x * (1 - share));
  for (let i = 0; i < first.length; i++) out[i] += share * first[i];
  return out;
}

/**
 * Distribution of pulls until `copies` targets. A rare item is the target with chance `share`,
 * and a miss makes the next rare item the target.
 */
export function targetsAfter(
  p: Pity,
  done: number,
  share: number,
  guaranteed: boolean,
  copies: number,
): { dist: number[]; mean: number; worst: number; freshMean: number } {
  const fresh = rareAfter(p, 0);
  const first = done ? rareAfter(p, done) : fresh;
  const s0 = guaranteed ? 1 : share;
  const freshMean = meanOf(fresh);
  const mean = meanOf(first) + (1 - s0) * freshMean + (copies - 1) * (2 - share) * freshMean;
  const span = (d: number[], s: number) => d.length - 1 + (s < 1 ? fresh.length - 1 : 0);
  const worst = span(first, s0) + (copies - 1) * span(fresh, share);
  const least = (s: number) => (s > 0 ? 1 : 2);
  const fewest = least(s0) + (copies - 1) * least(share);

  if (copies === 1) return { dist: oneCopy(first, fresh, s0), mean, worst, freshMean };
  // Small cases convolve directly, which keeps tiny probabilities exact.
  const each = span(fresh, share);
  if ((worst * each * copies) / 2 <= 60_000) {
    let dist = oneCopy(first, fresh, s0);
    const next = oneCopy(fresh, fresh, share);
    for (let c = 1; c < copies; c++) dist = direct(dist, next);
    return { dist, mean, worst, freshMean };
  }

  let n = 1;
  while (n <= worst) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  // Both real inputs travel through one transform.
  for (let i = 0; i < fresh.length; i++) re[i] = fresh[i];
  for (let i = 0; i < first.length; i++) im[i] = first[i];
  fft(re, im, -1);
  const outRe = new Float64Array(n);
  const outIm = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const o = (n - k) % n;
    const ar = (re[k] + re[o]) / 2;
    const ai = (im[k] - im[o]) / 2;
    const br = (im[k] + im[o]) / 2;
    const bi = (re[o] - re[k]) / 2;
    // One later copy: A × (s + (1 − s) A)
    const mr = share + (1 - share) * ar;
    const mi = (1 - share) * ai;
    const lr = ar * mr - ai * mi;
    const li = ar * mi + ai * mr;
    const fr = s0 + (1 - s0) * ar;
    const fi = (1 - s0) * ai;
    let zr = br * fr - bi * fi;
    let zi = br * fi + bi * fr;
    let pr = lr;
    let pi = li;
    for (let e = copies - 1; e > 0; e >>= 1) {
      if (e & 1) {
        const t = zr * pr - zi * pi;
        zi = zr * pi + zi * pr;
        zr = t;
      }
      const t = pr * pr - pi * pi;
      pi = 2 * pr * pi;
      pr = t;
    }
    outRe[k] = zr;
    outIm[k] = zi;
  }
  fft(outRe, outIm, 1);
  const dist = new Array<number>(worst + 1).fill(0);
  for (let i = fewest; i <= worst; i++) {
    const x = outRe[i] / n;
    dist[i] = x > 1e-15 ? x : 0;
  }
  return { dist, mean, worst, freshMean };
}
