import { formatNumber } from 'formulast';

/** Rounds up, forgiving floating-point noise just above a whole number. */
export const up = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);

const scaled = (v: number, names: string[], k: number) => {
  let i = 0;
  while (Math.abs(v) >= k && i < names.length - 1) {
    v /= k;
    i++;
  }
  return `${formatNumber(v, { decimals: i === 0 && Number.isInteger(v) ? 0 : 2 })} ${names[i]}`;
};

/** A byte count in the largest fitting unit. */
export const byteText = (bytes: number, binary = false) =>
  binary
    ? scaled(bytes, ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'], 1024)
    : scaled(bytes, ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB'], 1000);

/** A span of seconds in its two largest units, such as "2 h 5 min". */
export function spanText(seconds: number): string {
  if (seconds === 0) return '0 s';
  const sig = (v: number) => formatNumber(Number(v.toPrecision(3)));
  if (seconds < 1e-6) return `${sig(seconds * 1e9)} ns`;
  if (seconds < 1e-3) return `${sig(seconds * 1e6)} µs`;
  if (seconds < 1) return `${sig(seconds * 1000)} ms`;
  if (seconds < 59.95) return `${sig(seconds)} s`;
  const spans: [number, string][] = [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'min'],
    [1, 's'],
  ];
  for (let i = 2; i >= 0; i--) {
    const [big, a] = spans[i];
    const [small, b] = spans[i + 1];
    const total = Math.round(seconds / small);
    if (i > 0 && total * small >= spans[i - 1][0]) continue;
    const per = big / small;
    const whole = Math.floor(total / per);
    const rest = total - whole * per;
    return `${formatNumber(whole)} ${a}${rest ? ` ${rest} ${b}` : ''}`;
  }
  return '';
}
