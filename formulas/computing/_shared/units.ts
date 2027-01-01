import { f, formatNumber } from 'formulast';

/** Bytes in each size unit. */
export const SIZE_UNITS = {
  kB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
  PB: 1e15,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4,
  PiB: 1024 ** 5,
} as const;
export type SizeUnit = keyof typeof SIZE_UNITS;

export const sizeUnit = (label: string, def: SizeUnit, advanced?: boolean) =>
  f.choice<SizeUnit>({
    label,
    default: def,
    advanced,
    options: {
      kB: 'kB (1,000 bytes)',
      MB: 'MB (10⁶ bytes)',
      GB: 'GB (10⁹ bytes)',
      TB: 'TB (10¹² bytes)',
      PB: 'PB (10¹⁵ bytes)',
      KiB: 'KiB (1,024 bytes)',
      MiB: 'MiB (2²⁰ bytes)',
      GiB: 'GiB (2³⁰ bytes)',
      TiB: 'TiB (2⁴⁰ bytes)',
      PiB: 'PiB (2⁵⁰ bytes)',
    },
  });

/** Bits per second in each rate unit. */
export const RATE_UNITS = {
  kbps: 1e3,
  Mbps: 1e6,
  Gbps: 1e9,
  Tbps: 1e12,
  kBps: 8e3,
  MBps: 8e6,
  GBps: 8e9,
} as const;
export type RateUnit = keyof typeof RATE_UNITS;

const RATE_NAMES: Record<RateUnit, string> = {
  kbps: 'kbit/s',
  Mbps: 'Mbit/s',
  Gbps: 'Gbit/s',
  Tbps: 'Tbit/s',
  kBps: 'kB/s',
  MBps: 'MB/s',
  GBps: 'GB/s',
};

export const rateUnit = (label: string, def: RateUnit) =>
  f.choice<RateUnit>({
    label,
    default: def,
    options: RATE_NAMES,
  });

const scaled = (v: number, names: string[], k: number) => {
  let i = 0;
  while (Math.abs(v) >= k && i < names.length - 1) {
    v /= k;
    i++;
  }
  return `${formatNumber(v, { decimals: i === 0 && Number.isInteger(v) ? 0 : 2 })} ${names[i]}`;
};

/** A byte count in the largest fitting unit. */
export const showBytes = (bytes: number, binary = false) =>
  binary
    ? scaled(bytes, ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB', 'ZiB'], 1024)
    : scaled(bytes, ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB'], 1000);

/** A rate in bits per second, in the largest fitting unit. */
export const showRate = (bps: number) =>
  scaled(bps, ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s', 'Tbit/s', 'Pbit/s', 'Ebit/s'], 1000);

const YEAR = 365 * 86400;
const SPANS: [number, string][] = [
  [YEAR, 'y'],
  [86400, 'd'],
  [3600, 'h'],
  [60, 'min'],
  [1, 's'],
];

/** A duration in its two largest units, such as "1 h 23 min". */
export function showDuration(seconds: number): string {
  if (seconds === 0) return '0 s';
  const sig = (v: number) => formatNumber(Number(v.toPrecision(3)));
  if (seconds < 1e-3) return `${sig(seconds * 1e6)} µs`;
  if (seconds < 1) return `${sig(seconds * 1000)} ms`;
  if (seconds < 59.95) return `${sig(seconds)} s`;
  if (seconds >= 100 * YEAR) return `${formatNumber(Math.round(seconds / YEAR))} y`;
  for (let i = SPANS.length - 2; i >= 0; i--) {
    const [big, a] = SPANS[i];
    const [small, b] = SPANS[i + 1];
    // Round once in the smaller unit so that 59.7 s carries into the next minute.
    const total = Math.round(seconds / small);
    const per = big / small;
    if (i > 0 && total * small >= SPANS[i - 1][0]) continue;
    const whole = Math.floor(total / per);
    const rest = total - whole * per;
    return `${formatNumber(whole)} ${a}${rest ? ` ${rest} ${b}` : ''}`;
  }
  return '';
}

/** Rounds up, forgiving floating-point noise just above a whole number. */
export const ceilSafe = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);

const each = (input: string, units: Record<string, string>) => ({
  [input]: Object.fromEntries(Object.entries(units).map(([k, unit]) => [k, { unit }])),
});

/** Makes a field's unit follow a `sizeUnit` choice. */
export const followsSize = (input: string) =>
  each(input, Object.fromEntries(Object.keys(SIZE_UNITS).map((k) => [k, k])));

/** Makes a field's unit follow a `rateUnit` choice. */
export const followsRate = (input: string) => each(input, RATE_NAMES);
