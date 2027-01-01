// Numeric calendar helpers for the batch of date widgets. Days count from 1970-01-01.
import { daysInMonth, fromDayNumber, isLeap, MONTHS, refuse, WEEKDAYS } from 'formulast';

export const FIRST = -719162; // 0001-01-01
export const LAST = 2932896; // 9999-12-31
export const OUTSIDE = 'That lands outside the supported years 1 to 9999.';

export const inRange = (n: number) => n >= FIRST && n <= LAST;
export const iso = (n: number, field?: string): string =>
  inRange(n) ? fromDayNumber(n) : refuse(OUTSIDE, field);
export const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const dow = (n: number) => (((n + 3) % 7) + 7) % 7;
export const yearLength = (y: number) => (isLeap(y) ? 366 : 365);

export function ymd(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** [year, month, day] of a day number. */
export function civil(n: number): [number, number, number] {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, doy - Math.floor((153 * mp + 2) / 5) + 1];
}

export const valid = (y: number, m: number, d: number) =>
  y >= 1 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

/** Moves by whole months, clamping to the end of a shorter month. */
export function addMonthsTo(n: number, k: number, field?: string): number {
  const [y, m, d] = civil(n);
  const t = y * 12 + m - 1 + k;
  const ny = Math.floor(t / 12);
  if (!(ny >= 1 && ny <= 9999)) refuse(OUTSIDE, field);
  const nm = t - ny * 12 + 1;
  return ymd(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** Monday of ISO week 1. */
export function week1(y: number): number {
  const j4 = ymd(y, 1, 4);
  return j4 - dow(j4);
}

/** "Friday, January 1, 2027". */
export function longDate(n: number): string {
  const [y, m, d] = civil(n);
  return `${WEEKDAYS[dow(n)]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "14:05:09". */
export const hms = (s: number) =>
  `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;

/** "+05:30" or "Z" for an offset in minutes. */
export const offsetText = (o: number) =>
  o === 0
    ? 'Z'
    : `${o < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(o) / 60))}:${pad(Math.abs(o) % 60)}`;

export const clip = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export interface Stamp {
  day: number;
  /** Seconds after midnight, or null for a plain date. */
  sec: number | null;
  /** Fraction digits after the seconds, without trailing zeros. */
  frac: string;
  /** Offset in minutes, or null. */
  off: number | null;
}

/** Strict ISO 8601 calendar date or date-time, or null. */
export function readStamp(text: string): Stamp | null {
  const t = text.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (!valid(y, mo, d)) return null;
  const day = ymd(y, mo, d);
  if (t.length === 10) return { day, sec: null, frac: '', off: null };
  if (!'Tt '.includes(t[10])) return null;
  let rest = t.slice(11);
  let off: number | null = null;
  const z = /[Zz+-]/.exec(rest);
  if (z) {
    off = readOffset(rest.slice(z.index));
    if (off === null) return null;
    rest = rest.slice(0, z.index);
  }
  const c = /^(\d{2}):(\d{2})(:(\d{2}))?([.,](\d{1,9}))?$/.exec(rest);
  if (!c || (c[6] && !c[4])) return null;
  const [h, mi, s] = [+c[1], +c[2], +(c[4] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  return { day, sec: h * 3600 + mi * 60 + s, frac: (c[6] ?? '').replace(/0+$/, ''), off };
}

/** Minutes for Z, +hh, +hhmm, or +hh:mm, up to 18 hours either way. */
export function readOffset(t: string): number | null {
  if (t === 'Z' || t === 'z') return 0;
  const m = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(t);
  if (!m) return null;
  const mm = +(m[3] ?? 0);
  const o = +m[2] * 60 + mm;
  if (mm > 59 || o > 18 * 60) return null;
  return m[1] === '-' && o ? -o : o;
}

export function writeStamp(s: Stamp, field?: string): string {
  const d = iso(s.day, field);
  if (s.sec === null) return d;
  return `${d}T${hms(s.sec)}${s.frac ? `.${s.frac}` : ''}${s.off === null ? '' : offsetText(s.off)}`;
}

/** Moves a stamp by whole seconds. */
export function shiftStamp(s: Stamp, by: number): Stamp {
  const t = (s.sec ?? 0) + by;
  const days = Math.floor(t / 86400);
  return { ...s, day: s.day + days, sec: t - days * 86400 };
}

export const monthIndex = (() => {
  const map = new Map<string, number>();
  MONTHS.forEach((name, i) => {
    const l = name.toLowerCase();
    map.set(l, i + 1);
    map.set(l.slice(0, 3), i + 1);
  });
  map.set('sept', 9);
  return map;
})();

export const weekdayIndex = (() => {
  const map = new Map<string, number>();
  WEEKDAYS.forEach((name, i) => {
    const l = name.toLowerCase();
    map.set(l, i);
    map.set(l.slice(0, 3), i);
  });
  for (const [k, v] of [
    ['tues', 1],
    ['weds', 2],
    ['thur', 3],
    ['thurs', 3],
  ] as [string, number][])
    map.set(k, v);
  return map;
})();
