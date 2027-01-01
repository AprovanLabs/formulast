import { type Change, type Conditions, type Field, f } from 'formulast';

export const CAUTION =
  'An idealized elastic analysis for study and first estimates. It checks no design code, buckling, or connections. Have a qualified engineer verify anything that carries people or could cause harm if it fails.';

/**
 * Solves A·x = b in place by Gaussian elimination with partial pivoting. Returns null when a
 * pivot falls to `tol` or below; `stuck` then receives the column.
 */
export function solveLinear(
  A: Float64Array,
  b: Float64Array,
  n: number,
  tol: number,
  stuck?: { at: number },
): Float64Array | null {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r;
    if (!(Math.abs(A[p * n + c]) > tol)) {
      if (stuck) stuck.at = c;
      return null;
    }
    if (p !== c) {
      for (let j = c; j < n; j++) {
        const t = A[c * n + j];
        A[c * n + j] = A[p * n + j];
        A[p * n + j] = t;
      }
      const t = b[c];
      b[c] = b[p];
      b[p] = t;
    }
    const d = A[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const m = A[r * n + c] / d;
      if (m === 0) continue;
      for (let j = c + 1; j < n; j++) A[r * n + j] -= m * A[c * n + j];
      b[r] -= m * b[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let j = r + 1; j < n; j++) s -= A[r * n + j] * b[j];
    b[r] = s / A[r * n + r];
  }
  return b;
}

const FT = 1 / 0.3048;
const KIP = 1 / 4.4482216152605;
const KSI = 1 / 6.894757293168;

/** [metric unit, US unit, US per metric]. */
export const Q = {
  length: ['m', 'ft', FT],
  force: ['kN', 'kip', KIP],
  spread: ['kN/m', 'kip/ft', KIP / FT],
  moment: ['kN·m', 'kip·ft', KIP * FT],
  inertia: ['cm⁴', 'in⁴', 1 / 2.54 ** 4],
  modulus: ['GPa', 'ksi', KSI * 1000],
  sag: ['mm', 'in', 1 / 25.4],
  stress: ['MPa', 'ksi', KSI],
  area: ['cm²', 'in²', 1 / 2.54 ** 2],
} as const;
export type Quantity = keyof typeof Q;

export const unitsInput = () =>
  f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' });

/** Converts a value in the chosen system to metric, or back with `out`. */
export const conv = (units: string, q: Quantity, x: number, out = false) =>
  units !== 'us' ? x : out ? x * Q[q][2] : x / Q[q][2];

export const unitOf = (units: string, q: Quantity): string => Q[q][units === 'us' ? 1 : 0];

const sig = (x: number, n = 4) => Number(x.toPrecision(n));

/** A number input in metric units that switches to US units with `units`. */
export function input(
  label: string,
  q: Quantity,
  min: number,
  max: number,
  o: { default?: number; help?: string; advanced?: boolean; when?: Conditions } = {},
): Field<number> {
  const [m, u, k] = Q[q];
  const c: Change<number> = { unit: u, min: sig(min * k), max: sig(max * k), convert: k };
  if (o.default !== undefined) c.default = sig(o.default * k);
  return f.number({ label, unit: m, min, max, ...o, follows: { units: { us: c } } });
}

export function output(label: string, q: Quantity, help?: string): Field<number> {
  const [m, u] = Q[q];
  return f.number({
    label,
    unit: m,
    ...(help ? { help } : {}),
    follows: { units: { us: { unit: u } } },
  });
}

/** Share by which values may differ and still tie, since converted inputs come rounded. */
export const TIE = 5e-5;

/** Drops rounding noise far below the scale of the problem. */
export const clean = (x: number, scale: number) => (Math.abs(x) <= scale * 1e-10 ? 0 : x);

/** A short number for labels in drawings. */
export function brief(x: number): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) return x.toExponential(1);
  return String(Number(x.toPrecision(3)));
}
