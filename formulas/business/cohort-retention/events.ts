import { check, dayNumber, daysInMonth, fromDayNumber, MONTHS, parseDate, refuse } from 'formulast';
import { parseCsv, sniff } from 'formulast/lib/csv';

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const clip = (t: string) => (t.length > 30 ? `${t.slice(0, 29)}…` : t);

const MONTH = /^\d{4}[-/]\d{1,2}$/;
const ISO = /^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2})(?:[T ]\d{1,2}:\d{2}.*)?)?$/;

/** Day number of a date such as 2027-03-09, 2027/3/9 14:00, or 2027-03. */
export function readDate(t: string): number | null {
  const m = ISO.exec(t);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
  if (y < 1000 || y > 9000 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return dayNumber(`${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
}

/** Header words: "userId" and "user-id" both read "user id". */
const words = (h: string) =>
  h
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(.+?)(id|name|type|uuid)$/, (all, a: string, b: string) =>
      WHO.some((r) => r.test(a)) ||
      /^(event|action|activity|order|session|row|record|transaction)$/.test(a)
        ? `${a} ${b}`
        : all,
    );

const WHO = [
  /^(user|customer|cust|person|people|usr|distinct|contact|lead|patient|student|employee|subject|participant|shopper|buyer|guest|rider|driver|learner|reader|listener|viewer|attendee|donor)s?$/,
  /^(member|subscriber|player|account|acct|client|visitor|profile|household|merchant|seller|tenant)s?$/,
  /^(device|anonymous|anon|install|installation|cookie|browser|org|organization|organisation|company|team|workspace|store|business)s?$/,
];
const ID_WORD = /^(id|ids|uuid|guid|key|code|no|num|number|nr|identifier|hash|ref|pk|sk)$/;
const ROW_WORD =
  /^(event|order|session|row|record|transaction|txn|invoice|purchase|payment|visit|log|message|activity|action|item|product|sku|booking|ticket|request|hit|pageview|page|click|trip|ride|line|entry|index|idx|unnamed)$/;
const TRAIT =
  /(^| )(type|agent|status|segment|tier|plan|country|region|city|state|category|group|os|platform|model|brand|version|source|channel|amount|price|total|revenue|value|count|age|gender|role|language|currency|quantity|qty|is|has)( |$)/;

/** How strongly a header names the user; lower is stronger. */
function userRank(w: string): number {
  if (/^(uid|userid|cuid|msisdn)$/.test(w)) return 0;
  if (/^(e ?mail|email address|mail|username|user name|login|handle)$/.test(w)) return 1;
  if (/^(id|uuid|guid|key)$/.test(w)) return 7;
  if (/^(who|actor|entity|name|identity|cohort member)$/.test(w)) return 4;
  const t = w.split(' ');
  const trait = TRAIT.test(w);
  for (let g = 0; g < WHO.length; g++) {
    const at = t.findIndex((x) => WHO[g].test(x));
    if (at < 0 || trait) continue;
    const base = g === 0 ? 0 : g === 1 ? 2 : 3;
    const rest = t.filter((_, k) => k !== at);
    if (
      rest.every(
        (x) => ID_WORD.test(x) || /^(pseudo|external|internal|app|unique|primary)$/.test(x),
      )
    )
      return base;
    if (rest.some((x) => x === 'email' || x === 'mail')) return base + 1;
    if (rest.some((x) => ID_WORD.test(x))) return base + 0.5;
    if (rest.every((x) => /^(name|first|last|full|display)$/.test(x))) return base + 1.5;
    return 5;
  }
  if (trait) return 10;
  if (t.some((x) => ROW_WORD.test(x))) return 9;
  if (t.some((x) => ID_WORD.test(x))) return 6;
  return 8;
}

const WHAT = /(^| )(event|events|action|actions|activity|activities|evt)( |$)/;

/** How strongly a header names the event; lower is stronger. */
function kindRank(w: string): number {
  if (/^(event|events|action|activity|evt)( (name|type|kind|code|key|label|category))?$/.test(w))
    return 0;
  if (WHAT.test(w) && !/(^| )(id|uuid|count|value|properties|props)$/.test(w)) return 1;
  if (
    /^(type|kind|name|verb|what|interaction|engagement|touchpoint|stage|step|milestone|status)$/.test(
      w,
    )
  )
    return 2;
  if (/(^| )(type|kind)$/.test(w) && !WHO.some((r) => w.split(' ').some((x) => r.test(x))))
    return 3;
  return 9;
}

/** How strongly a header names when the event happened; lower is stronger. */
function whenRank(w: string): number {
  if (
    /(birth|dob|updated|modified|deleted|expir|cancel|churn|(^| )(due|end|ended|last)( |$))/.test(w)
  )
    return 6;
  if (
    /(signup|sign up|signed up|registered|registration|joined|join|first|cohort|install|acquired|onboard)/.test(
      w,
    )
  )
    return 5;
  if (
    /(event|activity|action|order|purchase|visit|session|occurred|happened|transaction|login|active|activity|seen|played|used)/.test(
      w,
    )
  )
    return 0;
  if (/^(date|day|time|timestamp|ts|datetime|date time|when|at|month|week|period|ds|dt)$/.test(w))
    return 1;
  if (/(date|time|day|when|month|week|period|(^| )(at|on|ts)$)/.test(w))
    return /creat/.test(w) ? 3 : 2;
  return 4;
}

export interface Events {
  /** Index of each event's user, below `users`. */
  user: number[];
  users: number;
  day: number[];
  kind: string[] | null;
  /** The last day the events cover; a month-only date covers its whole month. */
  through: number;
  /** Whether any date gives only a month. */
  monthly: boolean;
  /** Which columns were read. */
  columns: string;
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
  const cols = head.map((_, i) => i);
  const probe = body.slice(0, 20);
  const dated = cols.filter((i) => probe.some((r) => isDate(r, i)));
  if (!dated.length)
    refuse(
      `No dates found in row ${header ? 2 : 1}. Write dates as YYYY-MM-DD, such as 2027-03-09.`,
      'events',
    );
  const ws = header ? head.map(words) : [];
  const best = (list: number[], rank: (i: number) => number) =>
    list.reduce((m, i) => (m < 0 || rank(i) < rank(m) ? i : m), -1);
  const di = header ? best(dated, (i) => whenRank(ws[i])) : dated[0];
  const rest = cols.filter((i) => i !== di);
  let ui = rest[0];
  let ki = rest.length > 1 ? rest[1] : -1;
  if (header && rest.length > 1) {
    const open = rest.filter((i) => !dated.includes(i));
    const pool = open.length ? open : rest;
    const k = best(pool, (i) => kindRank(ws[i]));
    const kr = kindRank(ws[k]);
    // Among equally named columns, users repeat; row numbers don't.
    const repeats = (i: number) => {
      const vals = body.slice(0, 500).map((r) => (r[i] ?? '').trim());
      return 1 - new Set(vals).size / vals.length;
    };
    const cands = pool.filter((i) => i !== k || kr > 1 || pool.length === 1);
    const ranks = new Map(cands.map((i) => [i, userRank(ws[i])]));
    const top = Math.min(...ranks.values());
    const tied = cands.filter((i) => ranks.get(i) === top);
    ui = tied.length > 1 ? best(tied, (i) => -repeats(i)) : tied[0];
    const left = pool.filter((i) => i !== ui);
    const e = best(left, (i) => kindRank(ws[i]));
    if (e >= 0 && kindRank(ws[e]) < 9) ki = e;
    else if (
      rest.length === 2 &&
      left.length === 1 &&
      !ws[left[0]].split(' ').some((x) => ID_WORD.test(x) || /^(index|idx|unnamed)$/.test(x))
    )
      ki = left[0];
    else ki = -1;
  } else if (rest.length > 2) ki = -1;
  const title = (i: number) => (header && head[i] ? `“${clip(head[i])}”` : `column ${i + 1}`);

  const cache = new Map<string, number>();
  const out: Events = {
    user: [],
    users: 0,
    day: [],
    kind: ki >= 0 ? [] : null,
    through: -Infinity,
    monthly: false,
    columns: `User ${title(ui)}, date ${title(di)}${ki >= 0 ? `, event ${title(ki)}` : ''}`,
  };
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
      let cover = d;
      if (MONTH.test(key)) {
        out.monthly = true;
        cover = startOf(periodOf(d, 'month') + 1, 'month') - 1;
      }
      if (cover > out.through) out.through = cover;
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
