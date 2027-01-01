import { check, refuse } from 'formulast';

const UNIT: Record<string, number> = {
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
 * Seconds in a length of time. Colon form is h:mm or h:mm:ss, or m:ss when `short` is set.
 * A bare number counts in `bare` seconds.
 */
export function readElapsed(text: string, field: string, bare = 60, short = false): number {
  const t = text.trim().toLowerCase();
  const fail = (): never =>
    refuse(
      `Could not read “${text.trim().slice(0, 30)}”. Write a time like ${short ? '1:30:00, 45:00' : '1:30, 1:30:00'}, or 1h 30m.`,
      field,
    );
  let s = 0;
  const colon = /^(\d{1,6}):([0-5]?\d)(?::([0-5]?\d(?:\.\d{1,3})?))?$/.exec(t);
  if (colon) {
    if (colon[3] === undefined && short) s = +colon[1] * 60 + +colon[2];
    else s = +colon[1] * 3600 + +colon[2] * 60 + +(colon[3] ?? 0);
  } else if (/^(\d{1,9}(\.\d{1,6})?|\.\d{1,6})$/.test(t)) s = +t * bare;
  else {
    const re = /\s*(\d{1,9}(?:\.\d{1,6})?|\.\d{1,6})\s*([a-z]+)\s*(?:,|and)?\s*/y;
    let at = 0;
    while (at < t.length) {
      re.lastIndex = at;
      const m = re.exec(t);
      if (!m || !Object.hasOwn(UNIT, m[2])) return fail();
      s += +m[1] * UNIT[m[2]];
      at = re.lastIndex;
    }
    if (!at) fail();
  }
  check(s <= 1e10, 'That length of time is too long.', field);
  return s;
}

const two = (n: number) => String(n).padStart(2, '0');

/** "2:05:09", or "5:09" under an hour. */
export function clock(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** "1 d 2 h 5 min 9 s" */
export function spelled(seconds: number) {
  let s = Math.round(seconds);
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
  return parts.length ? parts.join(' ') : '0 s';
}
