import { daysInMonth, MONTHS, WEEKDAYS } from 'formulast';
import {
  clip,
  dow,
  monthIndex,
  readOffset,
  type Stamp,
  week1,
  weekdayIndex,
  yearLength,
  ymd,
} from '../_shared/w1-cal';

export type Century = 'refuse' | 'pivot69' | 'pivot50' | 'c2000' | 'c1900';

export interface Parsed {
  format: string;
  time: Time;
  /** Fixed day, or null when the order of day and month decides. */
  day: number | null;
  dmy: number | null;
  mdy: number | null;
  /** Weekday written in the text, 0 for Monday. */
  wd: number | null;
  note: string;
}

class Bad {
  constructor(readonly why: string) {}
}
const bad = (why: string): never => {
  throw new Bad(why);
};

const ZONES = new Map<string, number>([
  ['z', 0],
  ['utc', 0],
  ['gmt', 0],
  ['ut', 0],
  ['est', -300],
  ['edt', -240],
  ['cst', -360],
  ['cdt', -300],
  ['mst', -420],
  ['mdt', -360],
  ['pst', -480],
  ['pdt', -420],
]);

function year(t: string, c: Century): number {
  if (t.length === 4) return +t;
  if (t.length !== 2) return bad(`The year "${t}" needs four digits.`);
  const n = +t;
  switch (c) {
    case 'pivot69':
      return n < 69 ? 2000 + n : 1900 + n;
    case 'pivot50':
      return n < 50 ? 2000 + n : 1900 + n;
    case 'c2000':
      return 2000 + n;
    case 'c1900':
      return 1900 + n;
    default:
      return bad(
        `Two-digit year "${t}". Write four digits or choose a century under More options.`,
      );
  }
}

function checkYear(y: number) {
  if (y < 1 || y > 9999) bad('Only years 1 to 9999 are supported.');
}

const exists = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) ? ymd(y, m, d) : null;

function fixed(y: number, m: number, d: number): number {
  checkYear(y);
  if (m < 1 || m > 12) return bad(`There is no month ${m}.`);
  if (d < 1 || d > daysInMonth(y, m)) return bad(`${MONTHS[m - 1]} ${y} has no day ${d}.`);
  return ymd(y, m, d);
}

function weekDate(y: number, w: number, d: number): number {
  checkYear(y);
  const start = week1(y);
  const weeks = (week1(y + 1) - start) / 7;
  if (w < 1 || w > weeks) bad(`${y} has no ISO week ${w}.`);
  if (d < 1 || d > 7) bad('ISO weekdays run from 1 (Monday) to 7 (Sunday).');
  return start + (w - 1) * 7 + d - 1;
}

function ordinal(y: number, n: number): number {
  checkYear(y);
  if (n < 1 || n > yearLength(y)) bad(`${y} has no day ${n}.`);
  return ymd(y, 1, 1) + n - 1;
}

export type Time = Omit<Stamp, 'day'> & { carry: number };
const NO_TIME: Time = { sec: null, frac: '', off: null, carry: 0 };

function offset(t: string): number {
  const o = readOffset(t);
  return o === null ? bad(`"${t}" is not a supported UTC offset (up to 18:00).`) : o;
}

function clock(h: number, mi: number, s: number, frac: string, off: number | null, iso: boolean) {
  if (s === 60) bad('Leap seconds are not supported.');
  if (mi > 59 || s > 59) bad('Minutes and seconds must be below 60.');
  const f = frac.replace(/0+$/, '');
  if (iso && h === 24 && !mi && !s && !f) return { sec: 0, frac: '', off, carry: 1 };
  if (h > 23) bad(`There is no hour ${h}.`);
  return { sec: h * 3600 + mi * 60 + s, frac: f, off, carry: 0 };
}

/** ISO 8601 time after the T. */
function isoTime(t: string): Time {
  const m = /^(\d{2})(?:(:?)(\d{2})(?:\2(\d{2}))?)?(?:[.,](\d+))?(z|[+-]\d{2}(?::?\d{2})?)?$/.exec(
    t,
  );
  if (!m) {
    if (/^\d{2}:\d{4}|^\d{4}:/.test(t)) bad('Use colons throughout the time or none at all.');
    return bad(`Can't read the time "${clip(t, 30)}".`);
  }
  if (m[5] && !m[4]) bad('Fractions are supported only on seconds.');
  if (m[5] && m[5].length > 9) bad('At most 9 digits of fractional seconds are supported.');
  return clock(+m[1], +(m[3] ?? 0), +(m[4] ?? 0), m[5] ?? '', m[6] ? offset(m[6]) : null, true);
}

const TIME = /^(\d{1,2})(?::(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(?:([ap])\.?m\.?)?\s*(.*)$/;

/** A time as people write it, with an optional zone. */
function freeTime(text: string): Time {
  let t = text.replace(/^[\s,]*(?:at\s+|@\s*)?/, '');
  if (!t) return NO_TIME;
  t = t.replace(/^(noon|midday)\b/, '12:00').replace(/^midnight\b/, '00:00');
  const m = TIME.exec(t);
  if (!m || (!m[2] && !m[5])) return bad(`Can't read "${clip(t, 30)}" after the date.`);
  let h = +m[1];
  if (m[5]) {
    if (h < 1 || h > 12) bad('Hours with am or pm run from 1 to 12.');
    h = (h % 12) + (m[5] === 'p' ? 12 : 0);
  }
  return clock(h, +(m[2] ?? 0), +(m[3] ?? 0), m[4] ?? '', zone(m[6].trim()), false);
}

function zone(z: string): number | null {
  if (!z) return null;
  const named = ZONES.get(z);
  if (named !== undefined) return named;
  const m = /^(?:(?:utc|gmt)\s*)?([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(z);
  if (m) {
    if (!/^[ug]/.test(z) && m[2].length < 2) bad(`"${z}" is not a supported UTC offset.`);
    return offset(`${m[1]}${m[2].padStart(2, '0')}${m[3] ?? ''}`);
  }
  if (/^[a-z]{1,5}$/.test(z))
    return bad(`Zone "${z.toUpperCase()}" is ambiguous or unsupported. Use a numeric offset.`);
  return bad(`Can't read "${clip(z, 30)}" after the time.`);
}

const done = (
  format: string,
  day: number,
  time: Time,
  wd: number | null = null,
  note = '',
): Parsed => ({ format, time, day, dmy: null, mdy: null, wd, note });

function isoDate(t: string): Parsed | null {
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:t(.+)| (.+))?$/.exec(t);
  if (m) {
    const d = fixed(+m[1], +m[2], +m[3]);
    let time = NO_TIME;
    if (m[4]) time = isoTime(m[4]);
    else if (m[5])
      time = /^\d{2}:\d{2}(:\d{2}([.,]\d+)?)?(z|[+-]\d{2}(:?\d{2})?)?$/.test(m[5])
        ? isoTime(m[5])
        : freeTime(m[5]);
    return done('ISO 8601', d, time);
  }
  m = /^(\d{4})(-?)w(\d{2})(?:\2(\d))?(?:t(.+))?$/.exec(t);
  if (m) {
    const d = weekDate(+m[1], +m[3], m[4] ? +m[4] : 1);
    return done(
      'ISO week date',
      d,
      m[5] ? isoTime(m[5]) : NO_TIME,
      null,
      m[4] ? '' : 'No weekday given, so Monday is used.',
    );
  }
  m = /^(\d{4})-?(\d{3})(?:t(.+))?$/.exec(t);
  if (m) return done('ISO ordinal date', ordinal(+m[1], +m[2]), m[3] ? isoTime(m[3]) : NO_TIME);
  m = /^(\d{4})(\d{2})(\d{2})(?:t(.+))?$/.exec(t);
  if (m)
    return done('Compact YYYYMMDD', fixed(+m[1], +m[2], +m[3]), m[4] ? isoTime(m[4]) : NO_TIME);
  m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?$/.exec(t);
  if (m) {
    const time = clock(+m[4], +m[5], +(m[6] ?? 0), '', null, false);
    return done('Compact YYYYMMDDhhmm', fixed(+m[1], +m[2], +m[3]), time);
  }
  if (/^\d{4}-\d{2}$/.test(t) || /^\d{4}$/.test(t)) bad('The date is incomplete: it needs a day.');
  if (/^\d{9,10}$|^\d{13}$/.test(t)) bad('Unix timestamps are not read here.');
  return null;
}

function numeric(t: string, c: Century): Parsed | null {
  let m = /^(\d{4})([/.-])(\d{1,2})\2(\d{1,2})(?:$|[\s,])(.*)$/.exec(t);
  if (m) {
    const rest = m[5].trim();
    return done('Year first', fixed(+m[1], +m[3], +m[4]), rest ? freeTime(rest) : NO_TIME);
  }
  m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{2}|\d{4})\.?(?:$|[\s,])(.*)$/.exec(t);
  if (!m) return null;
  const y = year(m[4], c);
  checkYear(y);
  const [a, b] = [+m[1], +m[3]];
  const dmy = exists(y, b, a);
  const mdy = exists(y, a, b);
  if (dmy === null && mdy === null)
    bad(`${a}${m[2]}${b}${m[2]}${m[4]} is not a real date in either order.`);
  const rest = m[5].trim();
  const time = rest ? freeTime(rest) : NO_TIME;
  return { format: 'Numeric', time, day: null, dmy, mdy, wd: null, note: '' };
}

const DAYN = '(\\d{1,2})(?:st|nd|rd|th)?';
const MON = '([a-z]{3,9})\\.?';
const YR = "('?\\d{2,4})";
const TAIL = '(?:$|[\\s,])(.*)$';
const FORMS: [RegExp, number, number, number][] = [
  // day, month, year group numbers
  [new RegExp(`^${DAYN}(?: of)?[\\s/.-]+${MON}[\\s,/.-]+${YR}${TAIL}`), 1, 2, 3],
  [new RegExp(`^${MON}[\\s/.-]+${DAYN}(?:\\s*,\\s*|[\\s/.-]+)${YR}${TAIL}`), 2, 1, 3],
  [new RegExp(`^(\\d{4})[\\s/.-]+${MON}[\\s,/.-]+${DAYN}${TAIL}`), 3, 2, 1],
];
const CTIME = new RegExp(`^${MON} (\\d{1,2}) (\\d{1,2}:\\d{2}(?::\\d{2})?) (\\d{4})$`);

function named(text: string, c: Century): Parsed | null {
  let t = text;
  let wd: number | null = null;
  const w = /^([a-z]{3,9})\.?(?:,\s*|\s+)(.*)$/.exec(t);
  if (w && weekdayIndex.has(w[1])) {
    wd = weekdayIndex.get(w[1])!;
    t = w[2];
  }
  t = t.replace(/^the /, '');
  const ct = CTIME.exec(t);
  if (ct && monthIndex.has(ct[1]))
    return done('Month name', fixed(+ct[4], monthIndex.get(ct[1])!, +ct[2]), freeTime(ct[3]), wd);
  for (const [re, di, mi, yi] of FORMS) {
    const m = re.exec(t);
    if (!m) continue;
    const mo = monthIndex.get(m[mi]);
    if (mo === undefined) continue;
    const yt = m[yi].replace(/^'/, '');
    if (m[yi][0] === "'" && yt.length !== 2)
      bad('An apostrophe goes only before a two-digit year.');
    const rest = m[4].trim();
    const rfc =
      di === 1 && /^\d{1,2} [a-z]{3} \d{2,4} \d{2}:\d{2}(:\d{2})? ([+-]\d{4}|[a-z]{1,3})$/.test(t);
    const js =
      di === 2 && wd !== null && /^[a-z]{3} \d{2} \d{4} \d{2}:\d{2}:\d{2} gmt[+-]\d{4}$/.test(t);
    const y = year(yt, c);
    return done(
      rfc ? 'RFC 2822' : js ? 'JavaScript date string' : 'Month name',
      fixed(y, mo, +m[di]),
      rest ? freeTime(rest) : NO_TIME,
      wd,
    );
  }
  if (wd !== null) {
    const inner = isoDate(t) ?? numeric(t, c);
    if (inner) return { ...inner, wd };
  }
  return null;
}

const TOO_LONG = 'Too long to be a date (80 characters at most, not counting comments).';
const COMMENTED = ['RFC 2822', 'JavaScript date string', 'Month name'];

/** Replaces RFC 5322 comments, which may nest, with spaces. */
function uncomment(t: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (depth && ch === '\\') i++;
    else if (ch === '(') depth++;
    else if (ch === ')') {
      if (!depth) bad('A closing parenthesis has no opening one.');
      if (--depth === 0) out += ' ';
    } else if (!depth) out += ch;
  }
  if (depth) bad('A comment in parentheses is not closed.');
  return out
    .replace(/\s+/g, ' ')
    .replace(/ ?([:,]) ?/g, '$1')
    .replace(/,/g, ', ')
    .trim();
}

export function parseLine(line: string, c: Century): Parsed | string {
  if (line.length > 200) return TOO_LONG;
  let t = line.toLowerCase().replace(/\s+/g, ' ').trim();
  if (t.length > 1 && (t[0] === '"' || t[0] === "'") && t[t.length - 1] === t[0])
    t = t.slice(1, -1).trim();
  t = t.replace(/−/g, '-');
  const commented = t.includes('(') || t.includes(')');
  if (!commented && t.length > 80) return TOO_LONG;
  try {
    if (commented) {
      t = uncomment(t);
      if (t.length > 80) return TOO_LONG;
    }
    const p = isoDate(t) ?? numeric(t, c) ?? named(t, c);
    if (p && commented) {
      if (!COMMENTED.includes(p.format))
        bad('Comments in parentheses are read only in dates with a month name, such as RFC 2822.');
      if (p.time.off === null)
        bad('A date with a comment in parentheses needs a time zone outside the parentheses.');
    }
    if (p) return p;
  } catch (e) {
    if (e instanceof Bad) return e.why;
    throw e;
  }
  if (
    /^\d{1,2}[/.-]\d{1,2}$/.test(t) ||
    /^([a-z]{3,9}\.? \d{1,4}(st|nd|rd|th)?|\d{1,2}(st|nd|rd|th)? [a-z]{3,9})$/.test(t)
  )
    return 'The date is incomplete: it needs a day, a month, and a year.';
  return 'Unrecognized format.';
}

export const weekdayClash = (p: Parsed, day: number) =>
  p.wd !== null && dow(day) !== p.wd
    ? `That date is a ${WEEKDAYS[dow(day)]}, not a ${WEEKDAYS[p.wd]}.`
    : null;
