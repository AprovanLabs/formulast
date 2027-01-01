import { refuse } from 'formulast';
import { pad } from './clock';

const UNIT: Record<string, number> = {
  w: 604800,
  wk: 604800,
  wks: 604800,
  week: 604800,
  weeks: 604800,
  d: 86400,
  day: 86400,
  days: 86400,
  h: 3600,
  hr: 3600,
  hrs: 3600,
  hour: 3600,
  hours: 3600,
  m: 60,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
  s: 1,
  sec: 1,
  secs: 1,
  second: 1,
  seconds: 1,
};

/**
 * Seconds in a duration such as "1:30", "1:30:15", "2h 15m", or "1.5 hours".
 */
export function readDuration(text: string, field: string): number {
  const t = text.trim().toLowerCase();
  const fail = (): never =>
    refuse(
      `Could not read “${text.trim().slice(0, 30)}”. Write durations like 1:30, 1:30:15, or 1h 30m.`,
      field,
    );
  const colon = /^(\d{1,7}):([0-5]?\d)(?::([0-5]?\d(?:\.\d{1,3})?))?$/.exec(t);
  if (colon) return +colon[1] * 3600 + +colon[2] * 60 + +(colon[3] ?? 0);
  const re = /\s*(\d{1,9}(?:\.\d{1,6})?|\.\d{1,6})\s*([a-z]+)\s*(?:,|and)?\s*/y;
  let total = 0;
  let at = 0;
  while (at < t.length) {
    re.lastIndex = at;
    const m = re.exec(t);
    if (!m || !Object.hasOwn(UNIT, m[2])) return fail();
    total += +m[1] * UNIT[m[2]];
    at = re.lastIndex;
  }
  return at ? total : fail();
}

/** "27:05:09", or "27:05" when seconds are dropped. */
export function hms(seconds: number, withSeconds = true) {
  const s = Math.round(Math.abs(seconds));
  const sign = seconds < 0 && s ? '-' : '';
  const total = withSeconds ? s : Math.round(s / 60) * 60;
  const base = `${sign}${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}`;
  return withSeconds ? `${base}:${pad(total % 60)}` : base;
}

/** "1 d 3 h 5 min 9 s" */
export function spelled(seconds: number) {
  let s = Math.round(Math.abs(seconds));
  const sign = seconds < 0 && s ? '-' : '';
  const parts: string[] = [];
  for (const [size, name] of [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'min'],
    [1, 's'],
  ] as [number, string][]) {
    const n = Math.floor(s / size);
    s -= n * size;
    if (n) parts.push(`${n} ${name}`);
  }
  return parts.length ? sign + parts.join(' ') : '0 s';
}
