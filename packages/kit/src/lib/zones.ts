// Time zones from the current rules of the IANA database, as POSIX TZ strings.
import { DAY, dateTimeSeconds, HOUR, writeDateTime } from '../core/clock';
import { dayNumber, daysInMonth, fromDayNumber, parseDate, weekday, writeDay } from '../core/dates';
import { knowZones } from '../core/evaluate';
import { refuse } from '../core/formula';
import { zoneBlocks } from '../core/zoneblocks';
import { TZ_CHANGES, TZ_RULES, TZ_VERSION } from './zones-data';

export { TZ_VERSION };
/** The years these rules are offered for. */
export const TZ_YEARS = [2025, 2035] as const;
/** A citation for `sources`. */
export const TZ_SOURCE = {
  title: `IANA Time Zone Database ${TZ_VERSION}, current rules`,
  url: 'https://www.iana.org/time-zones',
};

const ALIASES: Record<string, string> = {
  'Etc/UTC': 'UTC',
  GMT: 'UTC',
  'Etc/GMT': 'UTC',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Europe/Kiev': 'Europe/Kyiv',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'America/Godthab': 'America/Nuuk',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Africa/Asmera': 'Africa/Asmara',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'America/Coral_Harbour': 'America/Atikokan',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Louisville': 'America/Kentucky/Louisville',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
};

interface Change {
  month: number;
  week: number;
  day: number;
  at: number;
}
interface Rule {
  std: number;
  stdName: string;
  dst?: number;
  dstName?: string;
  start?: Change;
  end?: Change;
  /** Explicit changes where the yearly rule doesn't hold. */
  list?: { at: number; off: number; name: string }[];
}

let index: Map<string, string> | undefined;
const listed = new Map<string, string>();
const parsed = new Map<string, Rule>();

function zones() {
  if (!index) {
    index = new Map([['UTC', 'UTC0']]);
    for (const line of TZ_RULES.split('\n')) {
      const [rule, ...groups] = line.split(' ');
      for (const g of groups) {
        const i = g.indexOf('/');
        for (const c of g.slice(i + 1).split(',')) index.set(g.slice(0, i + 1) + c, rule);
      }
    }
    for (const line of TZ_CHANGES.split('\n').filter(Boolean)) {
      const [ns, l] = line.split(' ');
      for (const n of ns.split(',')) listed.set(n, l);
    }
  }
  return index;
}

/** The canonical name of a zone, or null. */
export function zoneName(name: string): string | null {
  if (zones().has(name)) return name;
  return Object.hasOwn(ALIASES, name) ? ALIASES[name] : null;
}

/** Every zone name, sorted. */
export const zoneNames = () => [...zones().keys()].sort();

/** Makes `f.zone` accept only known zones. The build calls this. */
export const installZones = () => {
  zoneBlocks.write = vtimezone;
  return knowZones((n) => zoneName(n) !== null);
};

const clock = (t: string) => {
  const m = /^([+-]?)(\d+)(?::(\d+))?(?::(\d+))?$/.exec(t)!;
  return (m[1] === '-' ? -1 : 1) * (+m[2] * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0));
};
const change = (t: string): Change => {
  const [d, at] = t.split('/');
  const [month, week, day] = d.slice(1).split('.').map(Number);
  return { month, week, day, at: at === undefined ? 7200 : clock(at) };
};

function ruleOf(zone: string, field?: string): Rule {
  const name = zoneName(zone) ?? refuse(`Unknown time zone "${String(zone).slice(0, 40)}".`, field);
  const list = listed.get(name);
  const src = zones().get(name)!;
  const key = list ?? src;
  let r = parsed.get(key);
  if (!r) {
    const [head, a, b] = src.split(',');
    const N = '(<[^>]+>|[A-Za-z]+)';
    const O = '([+-]?[\\d:]+)';
    const m = new RegExp(`^${N}${O}(?:${N}${O}?)?$`).exec(head)!;
    const clean = (s: string) => s.replace(/[<>]/g, '');
    r = { std: -clock(m[2]) || 0, stdName: clean(m[1]) };
    if (m[3]) {
      r.dst = m[4] ? -clock(m[4]) || 0 : r.std + HOUR;
      r.dstName = clean(m[3]);
      r.start = change(a);
      r.end = change(b);
    }
    if (list)
      r.list = list.split(',').map((x) => {
        const [at, off, n] = x.split(':');
        return { at: +at * 60, off: +off * 60, name: n };
      });
    parsed.set(key, r);
  }
  return r;
}

/** Local seconds of a change in a year. */
function when(c: Change, year: number) {
  const first = dayNumber(writeDay({ year, month: c.month, day: 1 }));
  const dow = (((first + 4) % 7) + 7) % 7;
  let d = ((c.day - dow + 7) % 7) + (c.week - 1) * 7;
  if (d >= daysInMonth(year, c.month)) d -= 7;
  return (first + d) * DAY + c.at;
}

const yearOf = (s: number) => +fromDayNumber(Math.floor(s / DAY)).slice(0, 4);
const LO = dayNumber(`${TZ_YEARS[0]}-01-01`) * DAY;
const HI = dayNumber(`${TZ_YEARS[1] + 1}-01-01`) * DAY;
const outside = (field?: string): never =>
  refuse(`Time zone rules cover ${TZ_YEARS[0]} to ${TZ_YEARS[1]} only.`, field);

function ready(zone: string, utc: number, field?: string) {
  const r = ruleOf(zone, field);
  // A day of slack so that converting near the edges works.
  if (!(utc >= LO - DAY && utc < HI + DAY)) outside(field);
  return r;
}

/** Clock changes touching one year, in order. */
function changes(r: Rule, y: number) {
  if (r.list)
    return r.list.slice(1).map((c, i) => ({ utc: c.at, before: r.list![i].off, after: c.off }));
  if (r.dst === undefined) return [];
  return [
    { utc: when(r.start!, y) - r.std, before: r.std, after: r.dst },
    { utc: when(r.end!, y) - r.dst, before: r.dst, after: r.std },
  ].sort((a, b) => a.utc - b.utc);
}

function state(r: Rule, utc: number) {
  if (r.list) {
    let c = r.list[0];
    for (const x of r.list) if (x.at <= utc) c = x;
    const low = Math.min(
      ...changes(r, 0)
        .filter((x) => Math.abs(x.utc - utc) < 300 * DAY)
        .map((x) => x.after),
      c.off,
    );
    return { off: c.off, name: c.name, summer: c.off > low };
  }
  if (r.dst !== undefined) {
    const y = yearOf(utc + r.std);
    const a = when(r.start!, y) - r.std;
    const b = when(r.end!, y) - r.dst;
    if (a < b ? utc >= a && utc < b : utc >= a || utc < b)
      return { off: r.dst, name: r.dstName!, summer: true };
  }
  return { off: r.std, name: r.stdName, summer: false };
}

/** Seconds ahead of UTC in a zone at an instant (seconds since 1970 UTC). */
export const offsetAt = (zone: string, utc: number, field?: string) =>
  state(ready(zone, utc, field), utc).off;

/** The abbreviation in force, such as `CEST`. */
export const abbrAt = (zone: string, utc: number, field?: string) =>
  state(ready(zone, utc, field), utc).name;

/** Whether daylight saving time is in force. */
export const isSummerTime = (zone: string, utc: number, field?: string) =>
  state(ready(zone, utc, field), utc).summer;

/**
 * The instant a wall clock in `zone` shows `local`. `kind` is `gap` when clocks skip that
 * time (it moves forward) and `overlap` when it happens twice (the earlier one is taken).
 */
export function toUtc(
  local: string,
  zone: string,
  field?: string,
): { utc: number; kind: 'exact' | 'gap' | 'overlap' } {
  const r = ruleOf(zone, field);
  const t = dateTimeSeconds(local);
  if (!(t >= LO && t < HI)) outside(field);
  const early = state(r, t - DAY).off;
  const late = state(r, t + DAY).off;
  if (early === late) return { utc: t - early, kind: 'exact' };
  const [a, b] = [t - early, t - late];
  const [okA, okB] = [state(r, a).off === early, state(r, b).off === late];
  if (okA && okB) return { utc: a, kind: 'overlap' };
  if (okA) return { utc: a, kind: 'exact' };
  if (okB) return { utc: b, kind: 'exact' };
  return { utc: a, kind: 'gap' };
}

/** The wall-clock date-time in `zone` at an instant. */
export const toLocal = (utc: number, zone: string, field?: string) =>
  writeDateTime(utc + offsetAt(zone, utc, field), field);

/** Converts a wall-clock time between zones. */
export const convertZone = (local: string, from: string, to: string, field?: string) =>
  toLocal(toUtc(local, from, field).utc, to, field);

/** Clock changes in a zone during one year. */
export function transitions(zone: string, year: number, field?: string) {
  const r = ruleOf(zone, field);
  if (!(year >= TZ_YEARS[0] && year <= TZ_YEARS[1])) outside(field);
  return changes(r, year).filter((c) => c.before !== c.after && yearOf(c.utc + c.before) === year);
}

/** "UTC+05:30". */
export function offsetText(seconds: number): string {
  if (!seconds) return 'UTC';
  const m = Math.round(Math.abs(seconds) / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return `UTC${seconds < 0 ? '-' : '+'}${p(Math.floor(m / 60))}:${p(m % 60)}`;
}

const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const signed = (off: number) => (off ? offsetText(off).slice(3).replace(':', '') : '+0000');
const stamp = (s: number) => `${writeDateTime(s).replace(/[-:]/g, '')}00`.slice(0, 15);

/** A yearly recurrence that lands on every one of these days, or null. */
function yearly(days: string[]): string | null {
  const ds = days.map(parseDate);
  const wd = weekday(days[0]);
  if (ds.some((d, k) => d.month !== ds[0].month || weekday(days[k]) !== wd)) return null;
  const head = `RRULE:FREQ=YEARLY;BYMONTH=${ds[0].month};BYDAY=`;
  const nth = Math.ceil(ds[0].day / 7);
  if (nth <= 4 && ds.every((d) => Math.ceil(d.day / 7) === nth)) return `${head}${nth}${CODES[wd]}`;
  if (ds.every((d) => d.day + 7 > daysInMonth(d.year, d.month))) return `${head}-1${CODES[wd]}`;
  return null;
}

/** The VTIMEZONE component iCalendar asks for beside a TZID. */
function vtimezone(zone: string): string[] {
  if (!zoneName(zone)) return [];
  const r = ruleOf(zone);
  const origin = LO - DAY;
  const first = state(r, origin);
  const all = [];
  for (let y = TZ_YEARS[0]; y <= TZ_YEARS[1]; y++) all.push(...transitions(zone, y));
  const part = (
    kind: string,
    at: string,
    from: number,
    to: number,
    name: string,
    more: string[] = [],
  ) => [
    `BEGIN:${kind}`,
    `DTSTART:${at}`,
    `TZOFFSETFROM:${signed(from)}`,
    `TZOFFSETTO:${signed(to)}`,
    `TZNAME:${name}`,
    ...more,
    `END:${kind}`,
  ];
  const lines = ['BEGIN:VTIMEZONE', `TZID:${zone}`];
  const opening = all.length && all[0].after < all[0].before ? 'DAYLIGHT' : 'STANDARD';
  lines.push(...part(opening, '19700101T000000', first.off, first.off, first.name));
  const groups = new Map<string, typeof all>();
  for (const c of all) {
    const k = `${c.before}/${c.after}`;
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const sets = [...groups.values()];
  const rules = sets.map((g) => {
    const local = g.map((c) => c.utc + c.before);
    if (sets.length !== 2 || g.length !== TZ_YEARS[1] - TZ_YEARS[0] + 1) return null;
    if (local.some((t) => (t - local[0]) % DAY !== 0)) return null;
    return yearly(local.map((t) => fromDayNumber(Math.floor(t / DAY))));
  });
  const regular = rules.every(Boolean);
  sets.forEach((g, k) => {
    const c = g[0];
    const at = (x: typeof c) => stamp(x.utc + x.before);
    const more = regular
      ? [rules[k]!]
      : g.length > 1
        ? [`RDATE:${g.slice(1).map(at).join(',')}`]
        : [];
    const kind = c.after > c.before ? 'DAYLIGHT' : 'STANDARD';
    lines.push(...part(kind, at(c), c.before, c.after, state(r, c.utc).name, more));
  });
  lines.push('END:VTIMEZONE');
  return lines;
}
