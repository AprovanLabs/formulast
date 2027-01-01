import { check, formatNumber } from 'formulast';

const PREFIXES = ['p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T'];

/** A quantity with an SI prefix and four significant figures, such as "2.2 µF". */
export function eng(value: number, unit: string): string {
  if (value === 0) return `0 ${unit}`;
  const v = Number(value.toPrecision(4));
  const step = Math.floor(Math.log10(Math.abs(v)) / 3 + 1e-12);
  const i = Math.min(PREFIXES.length - 1, Math.max(0, step + 4));
  const scaled = Number((v / 10 ** (3 * (i - 4))).toPrecision(4));
  return `${formatNumber(scaled)} ${PREFIXES[i]}${unit}`;
}

/** Requires exactly one of the named optional values. */
export function oneOf(values: (number | null)[], message: string) {
  check(values.filter((v) => v !== null).length === 1, message);
}

export const INSTALL_CAUTION =
  'A planning estimate only. Follow the electrical code in force where you are, and have a qualified electrician confirm the design before anything is installed.';

// ---- IEC 60063 preferred values ----

const E24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
];
// E192 is 100 × 10^(n/192) rounded, except that n = 185 is 920.
const E192 = Array.from({ length: 192 }, (_, n) =>
  n === 185 ? 920 : Math.round(100 * 10 ** (n / 192)),
);
const every = (xs: number[], k: number) => xs.filter((_, i) => i % k === 0);

export const E_SERIES = {
  e3: 'E3',
  e6: 'E6 (20%)',
  e12: 'E12 (10%)',
  e24: 'E24 (5%)',
  e48: 'E48 (2%)',
  e96: 'E96 (1%)',
  e192: 'E192 (0.5%)',
};
export type ESeries = keyof typeof E_SERIES;

/** The values of one decade as mantissas from 1 up to 10. */
export const MANTISSAS: Record<ESeries, number[]> = {
  e3: every(E24, 8).map((v) => v / 10),
  e6: every(E24, 4).map((v) => v / 10),
  e12: every(E24, 2).map((v) => v / 10),
  e24: E24.map((v) => v / 10),
  e48: every(E192, 4).map((v) => v / 100),
  e96: every(E192, 2).map((v) => v / 100),
  e192: E192.map((v) => v / 100),
};

/** The `i`th value of a series, counting from 1.0 at i = 0. */
export function seriesValue(series: ESeries, i: number): number {
  const m = MANTISSAS[series];
  const d = Math.floor(i / m.length);
  return Number(`${m[i - d * m.length]}e${d}`);
}

/** Indexes of the values at or below and at or above `value`. */
export function bracket(series: ESeries, value: number): [number, number] {
  const n = MANTISSAS[series].length;
  let i = Math.floor(Math.log10(value) * n);
  while (seriesValue(series, i) > value) i--;
  while (seriesValue(series, i + 1) <= value) i++;
  return seriesValue(series, i) === value ? [i, i] : [i, i + 1];
}

/** The standard value closest in ratio. */
export function nearestE(series: ESeries, value: number): number {
  const [a, b] = bracket(series, value).map((i) => seriesValue(series, i));
  return value * value <= a * b ? a : b;
}

/** The smallest standard value that is not below `value`. */
export function atLeastE(series: ESeries, value: number): number {
  return seriesValue(series, bracket(series, value)[1]);
}

// ---- Conductors ----

interface Conductor {
  key: string;
  name: string;
  /** Cross-section in mm². */
  area: number;
  family: 'mm' | 'awg';
}

/** Cross-section in mm² of an AWG size; 1/0 is 0 and 4/0 is −3. */
function awgArea(n: number) {
  const d = 0.127 * 92 ** ((36 - n) / 39);
  return (Math.PI / 4) * d * d;
}
const awgName = (n: number) => (n >= 1 ? `${n} AWG` : `${1 - n}/0 AWG`);
const awgKey = (n: number) => (n >= 1 ? `awg${n}` : `awg${1 - n}_0`);

export const METRIC_SIZES: Conductor[] = [
  1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300,
].map((area) => ({
  key: `mm${String(area).replace('.', '_')}`,
  name: `${area} mm²`,
  area,
  family: 'mm',
}));

export const AWG_SIZES: Conductor[] = [
  ...[14, 12, 10, 8, 6, 4, 3, 2, 1, 0, -1, -2, -3].map((n) => ({
    key: awgKey(n),
    name: awgName(n),
    area: awgArea(n),
    family: 'awg' as const,
  })),
  // One circular mil is (π/4) × 10⁻⁶ in².
  ...[250, 300, 350, 400, 500, 600, 750, 1000].map((k) => ({
    key: `kcmil${k}`,
    name: `${k} kcmil`,
    area: k * 1000 * (Math.PI / 4) * 0.0254 ** 2,
    family: 'awg' as const,
  })),
];

/** Resistivity in Ω·mm²/m at 20 °C and its temperature coefficient per °C. */
const METALS = {
  copper: { rho: 1 / 58, alpha: 0.00393 },
  aluminum: { rho: 1 / (58 * 0.61), alpha: 0.00403 },
};
export const METAL_OPTIONS = { copper: 'Copper', aluminum: 'Aluminum' };

export const resistivity = (metal: keyof typeof METALS, celsius: number) =>
  METALS[metal].rho * (1 + METALS[metal].alpha * (celsius - 20));

export const M_PER_FT = 0.3048;
export const MM_PER_IN = 25.4;
