import {
  clamp,
  DAY,
  dateTimeSeconds,
  dayNumber,
  fromDayNumber,
  MONTHS,
  WEEKDAYS,
  writeDuration,
  writeTime,
} from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';
import { abbrAt, offsetAt, offsetText, TZ_YEARS, toUtc, transitions } from 'formulast/lib/zones';

export interface Change {
  utc: number;
  before: number;
  after: number;
}

export const tidy = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

/** "New York" for America/New_York. */
export const cityOf = (zone: string) => zone.slice(zone.lastIndexOf('/') + 1).replace(/_/g, ' ');

export const dayOf = (s: number) => Math.floor(s / DAY);

/** "Tue Mar 9". */
export function dayLabel(day: number): string {
  const date = fromDayNumber(day);
  return `${WEEKDAYS[weekdayOf(day)].slice(0, 3)} ${MONTHS[+date.slice(5, 7) - 1].slice(0, 3)} ${+date.slice(8)}`;
}

/** The abbreviation, or the offset where the database has only a number such as "+03". */
export const zoneTag = (zone: string, utc: number) => {
  const a = abbrAt(zone, utc);
  return /^[+-]/.test(a) ? offsetText(offsetAt(zone, utc)) : a;
};

const tagFull = (zone: string, utc: number) => {
  const [a, o] = [zoneTag(zone, utc), offsetText(offsetAt(zone, utc))];
  return a === o ? o : `${a}, ${o}`;
};

const yearOf = (s: number) => +fromDayNumber(dayOf(s)).slice(0, 4);

/** Clock changes with lo ≤ utc < hi. */
export function changesBetween(zone: string, lo: number, hi: number): Change[] {
  const out: Change[] = [];
  const first = Math.max(TZ_YEARS[0], yearOf(lo - 2 * DAY));
  const last = Math.min(TZ_YEARS[1], yearOf(hi + 2 * DAY));
  for (let y = first; y <= last; y++)
    for (const c of transitions(zone, y)) if (c.utc >= lo && c.utc < hi) out.push(c);
  return out;
}

const EDGE_LO = dayNumber(`${TZ_YEARS[0]}-01-01`) * DAY - DAY;
const EDGE_HI = dayNumber(`${TZ_YEARS[1] + 1}-01-01`) * DAY + DAY - 1;

/** A fast reader of one zone's offset over a limited stretch. */
export function clockOf(zone: string, from: number, to: number, field?: string) {
  const lo = clamp(from, EDGE_LO, EDGE_HI);
  const hi = clamp(to, EDGE_LO, EDGE_HI);
  const start = offsetAt(zone, lo, field);
  const list = changesBetween(zone, lo + 1, hi);
  const off = (utc: number) => {
    let o = start;
    for (const c of list) {
      if (c.utc > utc) break;
      o = c.after;
    }
    return o;
  };
  /** The instant of a wall time, resolving gaps and overlaps as `toUtc` does. */
  const utc = (local: number) => {
    let o = start;
    for (const c of list) {
      const a = local - c.before;
      const b = local - c.after;
      if (a < c.utc) return local - o;
      if (b >= c.utc) o = c.after;
      else return a; // skipped
    }
    return local - o;
  };
  return { off, utc, local: (t: number) => t + off(t), changes: list };
}

/** "Clocks go forward 1 h at 02:00 on Sun Mar 14". */
export function changeText(c: Change): string {
  const t = c.utc + c.before;
  const d = c.after - c.before;
  return `clocks go ${d > 0 ? 'forward' : 'back'} ${writeDuration(Math.abs(d))} at ${writeTime(t)} on ${dayLabel(dayOf(t))}`;
}

/** Resolves a wall time and explains any gap or overlap. */
export function resolveLocal(local: string, zone: string, later = false, field?: string) {
  const r = toUtc(local, zone, field);
  if (r.kind === 'exact') return { utc: r.utc, kind: r.kind, note: null as string | null };
  const t = dateTimeSeconds(local);
  const c = changesBetween(zone, r.utc - 2 * DAY, r.utc + 2 * DAY).find(
    (x) => t >= x.utc + Math.min(x.before, x.after) && t < x.utc + Math.max(x.before, x.after),
  )!;
  const size = Math.abs(c.after - c.before);
  const where = cityOf(zone);
  if (r.kind === 'gap')
    return {
      utc: r.utc,
      kind: r.kind,
      note: `${writeTime(t)} does not exist in ${where}: ${changeText(c)}. Using ${writeTime(t + size)} ${zoneTag(zone, r.utc)}.` as
        | string
        | null,
    };
  const utc = later ? r.utc + size : r.utc;
  const other = later ? r.utc : r.utc + size;
  return {
    utc,
    kind: r.kind,
    note: `${writeTime(t)} happens twice in ${where}: ${changeText(c)}. Using the ${later ? 'second' : 'first'} one (${tagFull(zone, utc)}); the ${later ? 'first' : 'second'} is ${tagFull(zone, other)}.` as
      | string
      | null,
  };
}
