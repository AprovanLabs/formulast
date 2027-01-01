import { check, dayNumber, daysInMonth, fromDayNumber, MONTHS, parseDate, refuse } from 'formulast';
import { parseCsv, sniff } from 'formulast/lib/csv';

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const clip = (t: string) => (t.length > 30 ? `${t.slice(0, 29)}…` : t);

const ISO = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2})(?:[T ]\d{1,2}:\d{2}.*)?)?$/;

/** Day number of a date such as 2027-03-09, 2027/3/9 14:00, or 2027-03. */
export function readDate(t: string): number | null {
  const m = ISO.exec(t);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
  if (y < 1000 || y > 9000 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return dayNumber(`${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
}

const USER =
  /(user|customer|client|account|member|subscriber|player|visitor|device|person|email|^id$|^uid$)/;
const WHEN = /(date|time|day|when|created|month|week|period|_at$| at$|timestamp)/;
const WHAT = /(event|action|activity)/;

export interface Events {
  /** Index of each event's user, below `users`. */
  user: number[];
  users: number;
  day: number[];
  kind: string[] | null;
}

export function readEvents(text: string): Events {
  const t = text.replace(/^﻿/, '').trim();
  check(t, 'Enter one event per row with a user and a date.', 'events');
  const sep = sniff(t);
  // Unquoted text splits natively, which is far cheaper.
  const rows = t.includes('"')
    ? parseCsv(t, sep, 'events')
    : t
        .split(/\r\n?|\n/)
        .filter((l) => l !== '')
        .map((l) => l.split(sep));
  check(rows.length > 0, 'Enter one event per row with a user and a date.', 'events');
  const head = rows[0].map((c) => c.trim());
  check(
    head.length >= 2,
    'Each row needs a user and a date, separated by a comma or tab.',
    'events',
  );
  const isDate = (r: string[], i: number) => readDate((r[i] ?? '').trim()) !== null;
  const header = !head.some((_, i) => isDate(head, i));
  const body = header ? rows.slice(1) : rows;
  check(body.length > 0, 'Add events below the header row.', 'events');
  const low = head.map((c) => c.toLowerCase());
  const cols = head.map((_, i) => i);
  const probe = body.slice(0, 20);
  const dated = cols.filter((i) => probe.some((r) => isDate(r, i)));
  if (!dated.length)
    refuse(
      `No dates found in row ${header ? 2 : 1}. Write dates as YYYY-MM-DD, such as 2027-03-09.`,
      'events',
    );
  const di = (header ? dated.find((i) => WHEN.test(low[i])) : undefined) ?? dated[0];
  const rest = cols.filter((i) => i !== di);
  let ui = rest[0];
  let ki = rest.length > 1 ? rest[1] : -1;
  if (header && rest.length > 1) {
    const u = rest.find((i) => USER.test(low[i]));
    const k =
      rest.find((i) => i !== u && WHAT.test(low[i])) ??
      rest.find((i) => i !== u && /(type|name|kind)/.test(low[i]));
    ui = u ?? rest.find((i) => i !== k)!;
    ki = k ?? (rest.length === 2 ? rest.find((i) => i !== ui)! : -1);
  } else if (rest.length > 2) ki = -1;

  const cache = new Map<string, number>();
  const out: Events = { user: [], users: 0, day: [], kind: ki >= 0 ? [] : null };
  const ids = new Map<string, number>();
  for (let i = 0; i < body.length; i++) {
    const r = body[i];
    const at = i + (header ? 2 : 1);
    const u = (r[ui] ?? '').trim();
    const raw = (r[di] ?? '').trim();
    if (!u) refuse(`Row ${at} has no user.`, 'events');
    // The time of day after a full date doesn't matter.
    const key =
      raw.length > 10 && (raw[10] === 'T' || raw[10] === ' ') && raw[13] === ':'
        ? raw.slice(0, 10)
        : raw;
    let d = cache.get(key);
    if (d === undefined) {
      const got = readDate(key);
      if (got === null)
        refuse(
          raw
            ? `The date in row ${at}, “${clip(raw)}”, isn’t readable. Write dates as YYYY-MM-DD.`
            : `Row ${at} has no date.`,
          'events',
        );
      d = got;
      cache.set(key, d);
    }
    let id = ids.get(u);
    if (id === undefined) {
      id = out.users++;
      ids.set(u, id);
    }
    out.user.push(id);
    out.day.push(d);
    if (out.kind) out.kind.push((r[ki] ?? '').trim().toLowerCase());
  }
  return out;
}

/** A running index of the calendar period holding a day. Weeks start on Monday. */
export function periodOf(day: number, p: Period): number {
  if (p === 'day') return day;
  if (p === 'week') return Math.floor((day + 3) / 7);
  const { year, month } = parseDate(fromDayNumber(day));
  const m = year * 12 + month - 1;
  return p === 'month' ? m : p === 'quarter' ? Math.floor(m / 3) : year;
}

/** The first day of a period. */
export function startOf(i: number, p: Period): number {
  if (p === 'day') return i;
  if (p === 'week') return i * 7 - 3;
  const m = p === 'month' ? i : p === 'quarter' ? i * 3 : i * 12;
  return dayNumber(`${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`);
}

export function nameOf(i: number, p: Period, years: boolean): string {
  if (p === 'year') return String(i);
  if (p === 'quarter') return `Q${(i % 4) + 1} ${Math.floor(i / 4)}`;
  if (p === 'month') return `${MONTHS[i % 12].slice(0, 3)} ${Math.floor(i / 12)}`;
  const s = fromDayNumber(startOf(i, p));
  if (years) return s;
  const { month, day } = parseDate(s);
  return `${MONTHS[month - 1].slice(0, 3)} ${day}`;
}
