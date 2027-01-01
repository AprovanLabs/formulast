import { check, type Follows, f } from 'formulast';

export const vector = (
  label: string,
  o: {
    min?: number;
    max?: number;
    lo?: number;
    hi?: number;
    help?: string;
    follows?: Follows<number[]>;
  } = {},
) =>
  f.list({
    label,
    help: o.help,
    follows: o.follows,
    of: f.number({ label: 'Value', min: o.lo ?? -1e12, max: o.hi ?? 1e12 }),
    min: o.min ?? 1,
    max: o.max ?? 1000,
  });

export function sameLength(a: unknown[], b: unknown[], field: string) {
  check(
    a.length === b.length,
    `Both lists need the same length, but they have ${a.length} and ${b.length} values.`,
    field,
  );
}

/** Softmax that stays finite for large scores. */
export function softmax(z: number[], t = 1): number[] {
  let top = -Infinity;
  for (const v of z) if (v > top) top = v;
  const e = z.map((v) => Math.exp((v - top) / t));
  let s = 0;
  for (const v of e) s += v;
  return e.map((v) => v / s);
}

/** Shannon entropy in bits of a distribution. */
export function entropyBits(p: number[]): number {
  let h = 0;
  for (const v of p) if (v > 0) h -= v * Math.log2(v);
  return h;
}

export const GIB = 2 ** 30;
export const ceilSafe = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);
