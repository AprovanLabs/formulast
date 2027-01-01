import { DAY, dayNumber, daysInMonth, fromDayNumber, parseDate, writeDateTime } from 'formulast';
import { type CalendarEvent, ics, weekdayOf } from 'formulast/lib/clock';
import { abbrAt, offsetAt, offsetText, TZ_YEARS, transitions } from 'formulast/lib/zones';
import type { Change } from '../_shared/w2-calendars-zones';

export const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Drops control characters, which iCalendar text cannot carry. */
export const clean = (t: string | null | undefined) =>
  // biome-ignore lint/suspicious/noControlCharactersInRegex: iCalendar forbids these characters
  (t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();

export const stamp = (t: string) => {
  const s = t.replace(/[-:]/g, '');
  return s.length === 13 ? `${s}00` : s;
};

/** 64 bits of FNV-style hash as hex. */
export function digest(t: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 15;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}

const signed = (off: number) => (off ? offsetText(off).slice(3).replace(':', '') : '+0000');

/** A yearly rule that lands on every one of these days, or null. */
function yearly(days: number[]): string | null {
  const ds = days.map((d) => parseDate(fromDayNumber(d)));
  const wd = weekdayOf(days[0]);
  if (ds.some((d, k) => d.month !== ds[0].month || weekdayOf(days[k]) !== wd)) return null;
  const head = `FREQ=YEARLY;BYMONTH=${ds[0].month}`;
  const nth = Math.ceil(ds[0].day / 7);
  if (nth <= 4 && ds.every((d) => Math.ceil(d.day / 7) === nth))
    return `${head};BYDAY=${nth}${CODES[wd]}`;
  if (ds.every((d) => d.day + 7 > daysInMonth(d.year, d.month)))
    return `${head};BYDAY=-1${CODES[wd]}`;
  return null;
}

function observance(
  kind: string,
  at: string,
  before: number,
  after: number,
  name: string,
  more: string[] = [],
) {
  return [
    `BEGIN:${kind}`,
    `DTSTART:${at}`,
    `TZOFFSETFROM:${signed(before)}`,
    `TZOFFSETTO:${signed(after)}`,
    `TZNAME:${name}`,
    ...more,
    `END:${kind}`,
  ];
}

/** The VTIMEZONE component RFC 5545 asks for beside every TZID. */
export function vtimezone(zone: string): string[] {
  const [y0, y1] = TZ_YEARS;
  const origin = dayNumber(`${y0}-01-01`) * DAY - DAY;
  const first = offsetAt(zone, origin);
  const all: Change[] = [];
  for (let y = y0; y <= y1; y++) all.push(...transitions(zone, y));
  const lines = ['BEGIN:VTIMEZONE', `TZID:${zone}`];
  const kind = (c: Change) => (c.after > c.before ? 'DAYLIGHT' : 'STANDARD');
  const local = (c: Change) => stamp(writeDateTime(c.utc + c.before));
  const opening = all.length && all[0].after < all[0].before ? 'DAYLIGHT' : 'STANDARD';
  lines.push(...observance(opening, '19700101T000000', first, first, abbrAt(zone, origin)));

  const groups = new Map<string, Change[]>();
  for (const c of all) {
    const k = `${c.before}/${c.after}`;
    const g = groups.get(k);
    if (g) g.push(c);
    else groups.set(k, [c]);
  }
  const rules = [...groups.values()].map((g) => {
    if (groups.size !== 2 || g.length !== y1 - y0 + 1) return null;
    const clock = (c: Change) => (c.utc + c.before) % DAY;
    if (g.some((c) => clock(c) !== clock(g[0]))) return null;
    return yearly(g.map((c) => Math.floor((c.utc + c.before) / DAY)));
  });
  const regular = rules.every(Boolean);
  [...groups.values()].forEach((g, k) => {
    const c = g[0];
    const more: string[] = [];
    if (regular) more.push(`RRULE:${rules[k]}`);
    else for (const x of g.slice(1)) more.push(`RDATE:${local(x)}`);
    lines.push(...observance(kind(c), local(c), c.before, c.after, abbrAt(zone, c.utc), more));
  });
  lines.push('END:VTIMEZONE');
  return lines;
}

export interface Entry extends CalendarEvent {
  zone?: string;
  uid: string;
  /** Elapsed seconds, written as DURATION in place of DTEND. */
  length?: number;
}

/** "PT1H30M". Hours, minutes, and seconds are exact lengths in RFC 5545. */
export function exactLength(s: number): string {
  const parts = [
    [Math.floor(s / 3600), 'H'],
    [Math.floor((s % 3600) / 60), 'M'],
    [s % 60, 'S'],
  ] as const;
  return `PT${parts.map(([n, u]) => (n ? `${n}${u}` : '')).join('')}`;
}

/** Writes events with the kit's writer, each in its own zone and with its own UID. */
export function writeCalendar(entries: Entry[], name: string): string {
  const head = ics([], { name }).slice(0, -'END:VCALENDAR\r\n'.length);
  const zones = [...new Set(entries.flatMap((e) => (e.zone && e.zone !== 'UTC' ? [e.zone] : [])))];
  const parts = [head];
  for (const z of zones) parts.push(`${vtimezone(z).join('\r\n')}\r\n`);
  for (const e of entries) {
    const one = ics([e], e.zone === 'UTC' ? { utc: true } : { zone: e.zone });
    let body = one.slice(one.indexOf('BEGIN:VEVENT'), one.lastIndexOf('END:VCALENDAR'));
    if (e.length)
      body = body.replace(
        /\r\nDTEND[^\r]*\r\n(?: [^\r]*\r\n)*/,
        `\r\nDURATION:${exactLength(e.length)}\r\n`,
      );
    parts.push(body.replace(/\r\nUID:[^\r]*\r\n/, `\r\nUID:${e.uid}\r\n`));
  }
  parts.push('END:VCALENDAR\r\n');
  return parts.join('');
}
