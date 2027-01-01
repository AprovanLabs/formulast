// Clock arithmetic on `HH:MM` and `YYYY-MM-DDTHH:MM` text, in seconds, without `Date`.
import { dayNumber, fromDayNumber, readDay } from './dates';
import { refuse } from './formula';

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86400;

const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds after midnight of `HH:MM` or `HH:MM:SS`, or null. */
export function readTime(text: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(text);
  return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0) : null;
}

/** `HH:MM`, with `:SS` when seconds aren't zero. Wraps around midnight. */
export function writeTime(seconds: number): string {
  const s = ((Math.round(seconds) % DAY) + DAY) % DAY;
  const t = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}`;
  return s % 60 ? `${t}:${pad(s % 60)}` : t;
}

/** Seconds after midnight. */
export function timeSeconds(text: string): number {
  const s = readTime(text);
  if (s === null) throw new Error(`Not a time: ${text}`);
  return s;
}

/** Seconds since 1970-01-01T00:00 of a date-time, or null. */
export function readDateTime(text: string): number | null {
  if (text[10] !== 'T') return null;
  const day = text.slice(0, 10);
  const s = readTime(text.slice(11));
  return s === null || !readDay(day) ? null : dayNumber(day) * DAY + s;
}

/** Seconds since 1970-01-01T00:00 on the same clock. */
export function dateTimeSeconds(text: string): number {
  const s = readDateTime(text);
  if (s === null) throw new Error(`Not a date-time: ${text}`);
  return s;
}

/** The date-time at `seconds` since 1970. Refuses outside years 1 to 9999. */
export function writeDateTime(seconds: number, field?: string): string {
  const s = Math.round(seconds);
  const d = Math.floor(s / DAY);
  if (!(d >= -719162 && d <= 2932896))
    refuse('That lands outside the supported years 1 to 9999.', field);
  return `${fromDayNumber(d)}T${writeTime(s - d * DAY)}`;
}

export const addSeconds = (dateTime: string, seconds: number, field?: string) =>
  writeDateTime(dateTimeSeconds(dateTime) + seconds, field);

/** Seconds from one date-time to another. */
export const secondsBetween = (from: string, to: string) =>
  dateTimeSeconds(to) - dateTimeSeconds(from);

/** "2 d 3 h 5 min", "4 min 30 s", "1.25 s". */
export function writeDuration(seconds: number): string {
  const a = Math.abs(seconds);
  const sign = seconds < 0 ? '-' : '';
  if (a < 60) {
    const t = String(Number(a.toPrecision(a < 1 ? 3 : 4)));
    return `${t === '0' ? '' : sign}${t} s`;
  }
  let s = Math.round(a);
  const parts: string[] = [];
  for (const [size, name] of [
    [DAY, 'd'],
    [HOUR, 'h'],
    [MINUTE, 'min'],
    [1, 's'],
  ] as [number, string][]) {
    const n = Math.floor(s / size);
    s -= n * size;
    if (n) parts.push(`${n} ${name}`);
  }
  return sign + parts.join(' ');
}

const UNITS: [RegExp, number][] = [
  [/^(w|wks?|weeks?)$/, 7 * DAY],
  [/^(d|days?)$/, DAY],
  [/^(h|hrs?|hours?)$/, HOUR],
  [/^(m|mins?|minutes?)$/, MINUTE],
  [/^(s|secs?|seconds?)$/, 1],
  [/^(ms|milliseconds?)$/, 0.001],
];

/**
 * Seconds in a duration people type: "1h 30m", "90 min", "1:30" (hours and minutes),
 * "1:30:15", or "PT1H30M". A bare number counts in `bare` seconds. Null when unreadable.
 */
export function readDuration(text: string, bare = MINUTE): number | null {
  let t = text.trim().toLowerCase().replace(/^−/, '-');
  if (!t || t.length > 100) return null;
  const sign = t[0] === '-' ? -1 : 1;
  if (t[0] === '-' || t[0] === '+') t = t.slice(1).trim();
  const num = '(\\d+(?:\\.\\d*)?|\\.\\d+)';
  if (new RegExp(`^${num}$`).test(t)) return sign * Number(t) * bare;
  const colon = /^(\d+):([0-5]?\d)(?::([0-5]?\d(?:\.\d+)?))?$/.exec(t);
  if (colon) {
    const [a, b, c] = [+colon[1], +colon[2], colon[3]];
    if (c !== undefined) return sign * (a * 3600 + b * 60 + +c);
    return sign * (bare === 1 ? a * 60 + b : a * 3600 + b * 60);
  }
  const iso =
    /^p(?:(\d+(?:\.\d+)?)w)?(?:(\d+(?:\.\d+)?)d)?(?:t(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?)?$/.exec(
      t,
    );
  if (iso && /\d/.test(t) && !t.endsWith('t'))
    return (
      sign *
      [7 * DAY, DAY, HOUR, MINUTE, 1].reduce((sum, k, i) => sum + k * Number(iso[i + 1] ?? 0), 0)
    );
  const re = new RegExp(`\\s*${num}\\s*([a-z]+)\\s*(?:,|and\\b)?\\s*`, 'y');
  let total = 0;
  let at = 0;
  while (at < t.length) {
    re.lastIndex = at;
    const m = re.exec(t);
    const u = m && UNITS.find(([r]) => r.test(m[2]));
    if (!m || !u) return null;
    total += Number(m[1]) * u[1];
    at = re.lastIndex;
  }
  return sign * total;
}
