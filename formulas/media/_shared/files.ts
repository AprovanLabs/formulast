import { check, formatNumber, refuse, round } from 'formulast';

/** Bytes in decimal units. */
export function bytes(b: number) {
  const u = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let i = 0;
  while (b >= 1000 && i < u.length - 1) {
    b /= 1000;
    i++;
  }
  return `${formatNumber(round(b, b < 10 ? 2 : b < 100 ? 1 : 0))} ${u[i]}`;
}

/** Reads "90", "1:30", or "1:02:03" as seconds. A bare number is minutes. */
export function readLength(text: string, field = 'length') {
  const t = text.trim();
  let s = NaN;
  if (/^\d*\.?\d+$/.test(t)) s = +t * 60;
  else {
    const m = /^(?:(\d+):)?(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(t);
    if (m && +m[3] < 60 && (m[1] === undefined || +m[2] < 60))
      s = +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3];
  }
  if (!(s > 0)) refuse('Enter a length such as 4:30, 1:30:00, or a number of minutes.', field);
  check(s <= 1e7, 'Enter a shorter length.', field);
  return s;
}
