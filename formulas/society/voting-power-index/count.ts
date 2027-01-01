type Power = { swings: number; ss: number };

/** Every coalition within one half, sorted by total votes. */
function half(w: number[]) {
  let total = new Float64Array(1 << w.length);
  let mask = new Int32Array(1 << w.length);
  let nextTotal = new Float64Array(1 << w.length);
  let nextMask = new Int32Array(1 << w.length);
  for (let j = 0; j < w.length; j++) {
    const bit = 1 << j;
    let a = 0;
    let b = 0;
    for (let o = 0; o < 2 * bit; o++) {
      if (b === bit || (a < bit && total[a] <= total[b] + w[j])) {
        nextTotal[o] = total[a];
        nextMask[o] = mask[a++];
      } else {
        nextTotal[o] = total[b] + w[j];
        nextMask[o] = mask[b++] | bit;
      }
    }
    [total, nextTotal] = [nextTotal, total];
    [mask, nextMask] = [nextMask, mask];
  }
  const size = new Int32Array(total.length);
  for (let i = 0; i < total.length; i++) {
    let s = 0;
    for (let m = mask[i]; m; m &= m - 1) s++;
    size[i] = s;
  }
  return { total, mask, size, members: w.length };
}

/** Index of the first element of `a` that is at least `x`. */
function lower(a: Float64Array, x: number) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Counts each member's swings and Shapley–Shubik weight exactly by splitting
 * the members in two and pairing the sorted coalition totals of both halves.
 */
export function countPower(w: number[], q: number) {
  const n = w.length;
  const fact = [1];
  for (let k = 1; k <= n; k++) fact.push(fact[k - 1] * k);
  const weight = fact.slice(0, n).map((f, k) => (f * fact[n - k - 1]) / fact[n]);
  const h = n >> 1;
  const halves = [half(w.slice(0, h)), half(w.slice(h))];

  let losing = 0;
  for (const a of halves[0].total) losing += lower(halves[1].total, q - a);

  // Running Shapley–Shubik weight of a half, given k members from the other.
  const running = halves.map(({ size }, side) =>
    Array.from({ length: halves[1 - side].members }, (_, k) => {
      const r = new Float64Array(size.length + 1);
      for (let i = 0; i < size.length; i++) r[i + 1] = r[i] + weight[k + size[i]];
      return r;
    }),
  );

  const seen = new Map<number, Power>();
  const power = w.map((x, i) => {
    const known = seen.get(x);
    if (known) return known;
    const side = i < h ? 0 : 1;
    const bit = 1 << (side ? i - h : i);
    const { mask, total: A, size } = halves[side];
    const B = halves[1 - side].total;
    const R = running[1 - side];
    let swings = 0;
    let ss = 0;
    // As totals in A rise, the window [q − x, q) in B moves down.
    let lo = B.length;
    let hi = B.length;
    for (let t = lower(A, q - x - B[B.length - 1]); t < A.length; t++) {
      const top = q - A[t];
      if (top <= B[0]) break;
      if (mask[t] & bit) continue;
      while (hi > 0 && B[hi - 1] >= top) hi--;
      if (lo > hi) lo = hi;
      const bottom = top - x;
      while (lo > 0 && B[lo - 1] >= bottom) lo--;
      if (lo === hi) continue;
      const r = R[size[t]];
      swings += hi - lo;
      ss += r[hi] - r[lo];
    }
    const p = { swings, ss };
    seen.set(x, p);
    return p;
  });
  return { power, winning: 2 ** n - losing };
}
