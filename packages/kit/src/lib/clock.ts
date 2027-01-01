// Calendar and clock helpers beyond those in `formulast`.
import {
  DAY,
  dateTimeSeconds,
  HOUR,
  MINUTE,
  readDateTime,
  readTime,
  writeDateTime,
  writeTime,
} from '../core/clock';
import {
  addMonths,
  dayNumber,
  daysInMonth,
  fromDayNumber,
  parseDate,
  readDay,
  writeDay,
} from '../core/dates';
import { refuse } from '../core/formula';
import { zoneBlocks } from '../core/zoneblocks';
import { utf8 } from './bytes';

export * from '../core/clock';

const FIRST = -719162;
const LAST = 2932896;
const outside = (field?: string): never =>
  refuse('That lands outside the supported years 1 to 9999.', field);

/** The date of a day number, refusing anything outside years 1 to 9999. */
export const dateAt = (n: number, field?: string) =>
  n >= FIRST && n <= LAST ? fromDayNumber(n) : outside(field);

/** Adds months, refusing results outside years 1 to 9999. */
export function shiftMonths(date: string, n: number, field?: string): string {
  const { year, month } = parseDate(date);
  const y = Math.floor((year * 12 + month - 1 + n) / 12);
  return y >= 1 && y <= 9999 ? addMonths(date, n) : outside(field);
}

/** Whole calendar months from `a` to `b` (a ≤ b), then the days left over. */
export function calendarSpan(a: string, b: string) {
  const [x, y] = [parseDate(a), parseDate(b)];
  let months = (y.year - x.year) * 12 + y.month - x.month;
  if (dayNumber(addMonths(a, months)) > dayNumber(b)) months--;
  return { months, days: dayNumber(b) - dayNumber(addMonths(a, months)) };
}

/** Weekday of a day number: 0 is Monday. */
export const weekdayOf = (n: number) => (((n + 3) % 7) + 7) % 7;

/** The nth weekday (0 is Monday) of a month; `n = -1` is the last. Null when absent. */
export function nthWeekday(year: number, month: number, wd: number, n: number): string | null {
  const first = dayNumber(writeDay({ year, month, day: 1 }));
  const last = first + daysInMonth(year, month) - 1;
  if (n < 0) return fromDayNumber(last - ((weekdayOf(last) - wd + 7) % 7));
  const d = first + ((wd - weekdayOf(first) + 7) % 7) + (n - 1) * 7;
  return d <= last ? fromDayNumber(d) : null;
}

/** Moves `n` working days from a date. `work` lists working weekdays, 0 for Monday. */
export function addWorkdays(
  date: string,
  n: number,
  work: readonly number[] = [0, 1, 2, 3, 4],
  holidays: readonly string[] = [],
  field?: string,
): string {
  if (!work.length) refuse('Choose at least one working day.', field);
  const off = new Set(holidays.map(dayNumber));
  const step = n < 0 ? -1 : 1;
  let d = dayNumber(date);
  for (let left = Math.abs(n); left > 0; ) {
    d += step;
    if (d < FIRST || d > LAST) outside(field);
    if (work.includes(weekdayOf(d)) && !off.has(d)) left--;
  }
  return fromDayNumber(d);
}

/** Seconds after midnight from "14:30", "2:30 pm", "9am", "noon", or "midnight". Null otherwise. */
export function parseTime(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (t === 'noon' || t === 'midday') return 12 * HOUR;
  if (t === 'midnight') return 0;
  const m = /^(\d{1,2})(?:[:.]([0-5]\d)(?::([0-5]\d))?)?\s*(?:([ap])\.?\s*m?\.?)?$/.exec(t);
  if (!m) return null;
  let h = +m[1];
  if (m[4]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[4] === 'p' ? 12 : 0);
  } else if (h > 23) return null;
  return h * HOUR + +(m[2] ?? 0) * MINUTE + +(m[3] ?? 0);
}

/** "2:30 PM". */
export function time12(seconds: number): string {
  const t = writeTime(seconds);
  const h = +t.slice(0, 2);
  return `${h % 12 || 12}${t.slice(2)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "27:05:09" for a length of time. */
export function hms(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${seconds < 0 && s ? '-' : ''}${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/** ISO 8601 duration, such as "P1DT2H30M". */
export function isoDuration(seconds: number): string {
  const a = Math.abs(seconds);
  const d = Math.floor(a / DAY);
  const h = Math.floor((a % DAY) / HOUR);
  const m = Math.floor((a % HOUR) / MINUTE);
  const s = Number((a % MINUTE).toFixed(6));
  const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${s}S` : ''}`;
  if (!d && !time) return 'PT0S';
  return `${seconds < 0 ? '-' : ''}P${d ? `${d}D` : ''}${time ? `T${time}` : ''}`;
}

/** Splits a date-time into its date and seconds after midnight. */
export function splitDateTime(text: string) {
  const s = dateTimeSeconds(text);
  const day = Math.floor(s / DAY);
  return { date: fromDayNumber(day), seconds: s - day * DAY, day };
}

export const joinDateTime = (date: string, seconds: number, field?: string) =>
  writeDateTime(dayNumber(date) * DAY + seconds, field);

export interface Span {
  start: number;
  end: number;
}

/** Sorted spans with overlaps joined. */
export function mergeSpans(spans: readonly Span[]): Span[] {
  const out: Span[] = [];
  for (const s of spans.filter((x) => x.end > x.start).sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else out.push({ start: s.start, end: s.end });
  }
  return out;
}

/** The parts of `a` that `b` leaves free. */
export function subtractSpans(a: readonly Span[], b: readonly Span[]): Span[] {
  const cut = mergeSpans(b);
  const out: Span[] = [];
  for (const s of mergeSpans(a)) {
    let at = s.start;
    for (const c of cut) {
      if (c.end <= at || c.start >= s.end) continue;
      if (c.start > at) out.push({ start: at, end: c.start });
      at = Math.max(at, c.end);
    }
    if (at < s.end) out.push({ start: at, end: s.end });
  }
  return out;
}

/** The parts both `a` and `b` cover. */
export function intersectSpans(a: readonly Span[], b: readonly Span[]): Span[] {
  const [x, y] = [mergeSpans(a), mergeSpans(b)];
  const out: Span[] = [];
  for (let i = 0, j = 0; i < x.length && j < y.length; ) {
    const start = Math.max(x[i].start, y[j].start);
    const end = Math.min(x[i].end, y[j].end);
    if (end > start) out.push({ start, end });
    if (x[i].end < y[j].end) i++;
    else j++;
  }
  return out;
}

export interface CalendarEvent {
  title: string;
  /** A date for an all-day event, or a date-time. */
  start: string;
  /** Exclusive. Defaults to one day or one hour after the start. */
  end?: string;
  description?: string;
  location?: string;
  /** An iCalendar recurrence rule, such as `FREQ=WEEKLY;COUNT=10`. */
  rrule?: string;
  /** A stable, unique ID. Without one, it comes from the calendar's name and the event. */
  uid?: string;
}

const esc = (t: string) =>
  t
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n|\r/g, '\\n');

function fold(line: string): string {
  if (line.length <= 25) return line;
  let out = '';
  let used = 0;
  for (const ch of line) {
    const n = ch.charCodeAt(0) < 128 ? 1 : utf8(ch).length;
    if (used + n > 75) {
      out += '\r\n ';
      used = 1;
    }
    out += ch;
    used += n;
  }
  return out;
}

const stamp = (t: string) => {
  const s = t.replace(/[-:]/g, '');
  return s.length === 13 ? `${s}00` : s;
};

/** 64 bits of FNV-style hash in 13 characters. */
function digest(t: string): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 15;
  }
  return (a >>> 0).toString(36).padStart(7, '0') + (b >>> 0).toString(36).padStart(7, '0').slice(1);
}

/**
 * An iCalendar file for `f.code({ syntax: 'ics' })`. Date-times float in local time unless
 * `zone` names a time zone or `utc` is set. Formulas that import `formulast/lib/zones` or
 * have an `f.zone` field also get the VTIMEZONE block that describes `zone`.
 */
export function ics(
  events: readonly CalendarEvent[],
  o: { name?: string; zone?: string; utc?: boolean } = {},
): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Formulast//EN', 'CALSCALE:GREGORIAN'];
  if (o.name) lines.push(`X-WR-CALNAME:${esc(o.name)}`);
  // Parameter values may hold anything but quotes and control characters.
  const tzid = o.zone && !o.utc ? o.zone.replace(/["\p{Cc}]/gu, '') : '';
  const param = /[:;,]/.test(tzid) ? `"${tzid}"` : tzid;
  if (tzid && events.some((e) => !readDay(e.start))) lines.push(...zoneBlocks.write(tzid));
  const seen = new Map<string, number>();
  const when = (key: string, t: string) =>
    readDay(t)
      ? `${key};VALUE=DATE:${stamp(t)}`
      : o.utc
        ? `${key}:${stamp(t)}Z`
        : `${key}${tzid ? `;TZID=${param}` : ''}:${stamp(t)}`;
  for (const e of events) {
    const allDay = !!readDay(e.start);
    const at = allDay ? dayNumber(e.start) * DAY : dateTimeSeconds(e.start);
    const end = e.end ?? (allDay ? dateAt(at / DAY + 1) : writeDateTime(at + HOUR));
    const id = digest(
      JSON.stringify([
        o.name,
        tzid,
        !!o.utc,
        e.title,
        e.start,
        end,
        e.location,
        e.description,
        e.rrule,
      ]),
    );
    // Identical events in one file still need IDs of their own.
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid ? esc(e.uid) : `${id}${n > 1 ? `.${n}` : ''}@formulast`}`,
      `DTSTAMP:${stamp(writeDateTime(at))}Z`,
      when('DTSTART', e.start),
      when('DTEND', end),
      `SUMMARY:${esc(e.title)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.rrule) lines.push(`RRULE:${e.rrule.replace(/[\r\n]/g, '')}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Seconds for a date, time, or date-time on one shared scale, or null. */
export function momentOf(text: string): number | null {
  if (readDay(text)) return dayNumber(text) * DAY;
  return readTime(text) ?? readDateTime(text);
}
