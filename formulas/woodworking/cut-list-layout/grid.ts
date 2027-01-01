// Turns sizes into whole steps for the packer.

/** Largest count of steps along one side, so sums of lengths stay exact. */
const MOST = 1e12;

const noise = (x: number) => Math.max(1e-7, Math.abs(x) * 8e-15);
const whole = (x: number) => Math.abs(x - Math.round(x)) <= noise(x);

export interface Grid {
  /** A part, kerf, or trim in steps. */
  down: (v: number) => number;
  /** Stock in steps. */
  up: (v: number) => number;
  back: (n: number) => number;
}

/** Fewest decimal places that hold v, or -1. */
function places(v: number, most: number): number {
  for (let d = 0, s = 1; d <= most; d++, s *= 10) if (whole(v * s)) return d;
  return -1;
}

/**
 * The coarsest grid that holds every size exactly, so 1/64 in and 0.001 mm both survive.
 * Sizes with no short decimal form, such as thirds, go on a fine grid where parts round
 * down and stock rounds up, which never turns away a true fit.
 */
export function gridFor(sizes: number[]): Grid {
  let top = 1;
  for (const v of sizes) top = Math.max(top, v);
  let most = 0;
  while (most < 10 && top * 10 ** (most + 1) <= MOST) most++;
  let d = 0;
  for (const v of sizes) {
    const k = places(v, most);
    if (k < 0) {
      d = -1;
      break;
    }
    d = Math.max(d, k);
  }
  if (d >= 0) {
    let S = 10 ** d;
    for (const p of [5, 2]) while (S % p === 0 && sizes.every((v) => whole((v * S) / p))) S /= p;
    const q = (v: number) => Math.round(v * S);
    return { down: q, up: q, back: (n) => n / S };
  }
  const S = 10 ** most;
  return {
    down: (v) => Math.floor(v * S + noise(v * S)),
    up: (v) => Math.ceil(v * S - noise(v * S)),
    back: (n) => n / S,
  };
}
