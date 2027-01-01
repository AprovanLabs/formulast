/** Mean (d2) and standard deviation (d3) of the range of n normal observations, for n = 2 to 10. */
const RANGE: [number, number][] = [
  [1.12838, 0.8525],
  [1.69257, 0.88837],
  [2.05875, 0.87981],
  [2.32593, 0.86408],
  [2.53441, 0.84804],
  [2.70436, 0.83321],
  [2.8472, 0.81983],
  [2.97003, 0.80783],
  [3.07751, 0.79705],
];
export const d2 = (n: number) => RANGE[n - 2][0];
export const d3 = (n: number) => RANGE[n - 2][1];

export const spread = (xs: number[]) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const x of xs) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return hi - lo;
};

/** Splits values into consecutive groups of n. */
export function groups(xs: number[], n: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i + n <= xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export const movingRanges = (xs: number[]) => xs.slice(1).map((x, i) => Math.abs(x - xs[i]));
