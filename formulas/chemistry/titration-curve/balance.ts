/**
 * One acid-base system. `ka` lists dissociation constants from the most protonated form,
 * whose charge is `z0`. `fixed` is the charge of fully dissociated ions per mole.
 */
export interface System {
  ka: number[];
  z0: number;
  fixed: number;
}

export const MAX_STEPS = 100;

/** Shares of each form at [H⁺] = h, most protonated first. */
export function shares(s: System, h: number): number[] {
  const w = [1];
  let top = 1;
  for (let i = 0; i < s.ka.length; i++) {
    const next = (w[i] * s.ka[i]) / h;
    w.push(next);
    if (next > top) top = next;
  }
  let total = 0;
  for (const x of w) total += x / top;
  return w.map((x) => x / top / total);
}

/** Mean charge per mole and its variance, which sets the buffer capacity. */
function charge(s: System, h: number): [number, number] {
  if (!s.ka.length) return [s.fixed, 0];
  const a = shares(s, h);
  let m = 0;
  let m2 = 0;
  for (let i = 0; i < a.length; i++) {
    m += a[i] * i;
    m2 += a[i] * i * i;
  }
  return [s.fixed + s.z0 - m, Math.max(0, m2 - m * m)];
}

export const chargeOf = (s: System, h: number) => charge(s, h)[0];

export interface Mix {
  parts: { s: System; c: number }[];
  kw: number;
}

/** Net charge of the mixture at a pH. Falls as pH rises. */
export function netCharge({ parts, kw }: Mix, ph: number): [number, number] {
  const h = 10 ** -ph;
  const oh = kw / h;
  let q = h - oh;
  let cap = h + oh;
  for (const p of parts) {
    const [z, v] = charge(p.s, h);
    q += p.c * z;
    cap += p.c * v;
  }
  return [q, cap];
}

/** The pH where net charge is zero, by Newton's method kept inside a shrinking bracket. */
export function solvePh(mix: Mix, guess = 7): number {
  let lo = -6;
  let hi = 22;
  let ph = Math.min(hi - 1, Math.max(lo + 1, guess));
  for (let i = 0; i < MAX_STEPS; i++) {
    const [q, cap] = netCharge(mix, ph);
    if (q === 0) return ph;
    if (q > 0) lo = ph;
    else hi = ph;
    let next = ph + q / (cap * Math.LN10);
    if (Math.abs(next - ph) < 1e-11) return next;
    if (!(next > lo && next < hi) || i > 60) next = (lo + hi) / 2;
    if (hi - lo < 1e-11) return (lo + hi) / 2;
    ph = next;
  }
  return (lo + hi) / 2;
}
