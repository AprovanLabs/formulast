import { check, f } from 'formulast';

export const out = (label: string, help?: string) => f.number({ label, help });

/** Drops floating-point dust near zero relative to a scale. */
export const clean = (x: number, scale = 1) => (Math.abs(x) <= 1e-13 * Math.abs(scale) ? 0 : x);

/** A compact, readable number for text results. */
export function show(x: number, digits = 10): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e15 || a < 1e-6)
    return x
      .toExponential(digits - 1)
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  return String(Number(x.toPrecision(digits)));
}

export function complex(re: number, im: number): string {
  if (im === 0) return show(re);
  const mag = Math.abs(im);
  const i = `${show(mag) === '1' ? '' : show(mag)}i`;
  if (re === 0) return im < 0 ? `-${i}` : i;
  return `${show(re)} ${im < 0 ? '-' : '+'} ${i}`;
}

export function finite(x: number, field?: string): number {
  check(Number.isFinite(x), 'The result is too large to represent. Try smaller values.', field);
  return x;
}

export const abs = (a: bigint) => (a < 0n ? -a : a);
export function bgcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Reads a whole number written with optional commas or underscores. */
export function readInt(text: string, field: string, maxDigits: number): bigint {
  const t = text
    .trim()
    .replace(/[,_\s]/g, '')
    .replace(/^−/, '-');
  check(/^[-+]?\d+$/.test(t), 'Enter a whole number, such as 360.', field);
  check(t.replace(/^[-+]?0*/, '').length <= maxDigits, `Use at most ${maxDigits} digits.`, field);
  return BigInt(t);
}

/** Reads a matrix with one row per line (or separated by semicolons). */
export function readMatrix(text: string, field: string): number[][] {
  const rows = text
    .replace(/\]\s*,?\s*\[/g, '\n')
    .replace(/[[\]]/g, ' ')
    .split(/[\n;]+/)
    .map((line) => line.split(/[\s,]+/).filter(Boolean))
    .filter((r) => r.length)
    .map((r) =>
      r.map((s) => {
        const t = s.replace(/^−/, '-');
        const frac = /^([-+]?\d*\.?\d+)\/([-+]?\d*\.?\d+)$/.exec(t);
        check(
          frac || /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t),
          `“${s.slice(0, 20)}” isn’t a number.`,
          field,
        );
        const v = frac ? Number(frac[1]) / Number(frac[2]) : Number(t);
        check(
          Number.isFinite(v) && Math.abs(v) <= 1e12,
          'Keep every entry between −1e12 and 1e12.',
          field,
        );
        return v;
      }),
    );
  check(rows.length > 0, 'Enter a matrix, one row per line.', field);
  check(
    rows.every((r) => r.length === rows[0].length),
    'Give every row the same number of entries.',
    field,
  );
  return rows;
}

export const scaleOf = (m: number[][]) => Math.max(0, ...m.flat().map(Math.abs));

export const writeMatrix = (m: number[][]) => {
  const s = scaleOf(m);
  return m.map((r) => r.map((v) => show(clean(v, s), 8)).join('  ')).join('\n');
};

/**
 * Gauss–Jordan elimination with partial pivoting over the first `cols` columns.
 * Returns the reduced matrix, the pivot columns, and the determinant of the pivot block.
 */
export function reduce(m: number[][], cols: number) {
  const a = m.map((r) => r.slice());
  const rows = a.length;
  const width = a[0].length;
  const scale = Math.max(0, ...a.flatMap((r) => r.slice(0, cols)).map(Math.abs));
  const tol = scale * 1e-11;
  const pivots: number[] = [];
  let det = 1;
  for (let c = 0; c < cols && pivots.length < rows; c++) {
    const r = pivots.length;
    let best = r;
    for (let i = r + 1; i < rows; i++) if (Math.abs(a[i][c]) > Math.abs(a[best][c])) best = i;
    if (Math.abs(a[best][c]) <= tol) {
      for (let i = r; i < rows; i++) a[i][c] = 0;
      continue;
    }
    if (best !== r) {
      [a[best], a[r]] = [a[r], a[best]];
      det = -det;
    }
    const p = a[r][c];
    det *= p;
    for (let j = 0; j < width; j++) a[r][j] /= p;
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const k = a[i][c];
      if (k !== 0) for (let j = 0; j < width; j++) a[i][j] -= k * a[r][j];
    }
    pivots.push(c);
  }
  return { a, pivots, det: pivots.length === cols ? det : 0 };
}

export const coefficient = (label: string) => f.number({ label, min: -1e9, max: 1e9 });

/** Roots of a x² + b x + c as [re, im] pairs, larger real part last. */
export function quadraticRoots(a: number, b: number, c: number): [number, number][] {
  const disc = clean(b * b - 4 * a * c, Math.max(b * b, Math.abs(4 * a * c)));
  if (disc === 0)
    return [
      [-b / (2 * a) || 0, 0],
      [-b / (2 * a) || 0, 0],
    ];
  if (disc < 0) {
    const re = -b / (2 * a) || 0;
    const im = Math.sqrt(-disc) / (2 * Math.abs(a));
    return [
      [re, -im],
      [re, im],
    ];
  }
  const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(disc));
  const r1 = q / a;
  const r2 = c / q;
  return r1 < r2
    ? [
        [r1 || 0, 0],
        [r2 || 0, 0],
      ]
    : [
        [r2 || 0, 0],
        [r1 || 0, 0],
      ];
}

/** Up to `limit` indices from 1 to n, evenly spread and including both ends. */
export function sampleIndices(n: number, limit = 50): number[] {
  if (n <= limit) return Array.from({ length: n }, (_, i) => i + 1);
  return Array.from({ length: limit }, (_, i) => 1 + Math.round((i * (n - 1)) / (limit - 1)));
}
