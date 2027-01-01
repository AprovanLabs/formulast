import { check, f, formatNumber, type When } from 'formulast';

const PREFIXES: [number, string][] = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

/** A quantity with an SI prefix and four significant figures, such as "4.7 kΩ". */
export function si(value: number, unit: string): string {
  if (value === 0) return `0 ${unit}`;
  const v = Number(value.toPrecision(4));
  const a = Math.abs(v);
  const [scale, prefix] = PREFIXES.find(([s]) => a >= s) ?? PREFIXES[PREFIXES.length - 1];
  return `${formatNumber(Number((v / scale).toPrecision(4)))} ${prefix}${unit}`;
}

const E24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
];
const E12 = E24.filter((_, i) => i % 2 === 0);
const E96 = Array.from({ length: 96 }, (_, i) => Math.round(100 * 10 ** (i / 96)));

export const SERIES = { e12: 'E12 (10%)', e24: 'E24 (5%)', e96: 'E96 (1%)' };
export type Series = keyof typeof SERIES;

/** Standard values of an IEC 60063 series across the decades around `value`. */
export function standardValues(series: Series, value: number, span = 1): number[] {
  const base = series === 'e12' ? E12 : series === 'e24' ? E24 : E96;
  const digits = series === 'e96' ? 2 : 1;
  const decade = Math.floor(Math.log10(value));
  const out: number[] = [];
  for (let d = decade - span; d <= decade + span; d++)
    for (const b of base) out.push(Number(`${b}e${d - digits}`));
  return out;
}

/** The standard value closest to `value` in ratio. */
export function nearestStandard(series: Series, value: number): number {
  let best = 0;
  let gap = Infinity;
  for (const v of standardValues(series, value)) {
    const g = Math.abs(Math.log(v / value));
    if (g < gap) {
      gap = g;
      best = v;
    }
  }
  return best;
}

/** An optional positive input for "give any two" problems. */
export const given = (
  label: string,
  unit: string,
  min: number,
  max: number,
  help?: string,
  when?: When,
) => f.optional(f.number({ label, unit, min, max, help, when }));

/** Requires exactly `count` of the named values. */
export function exactly(count: number, values: (number | null)[], message: string) {
  check(values.filter((v) => v !== null).length === count, message);
}

export const MAINS_CAUTION =
  'An estimate for planning. Mains wiring must follow your local electrical code; have a qualified electrician size and install it.';
