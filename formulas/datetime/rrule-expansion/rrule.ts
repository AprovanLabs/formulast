import { daysInMonth, gcd, MONTHS, plural, refuse, WEEKDAYS, writeTime } from 'formulast';
import {
  civil,
  clip,
  dow,
  hms,
  iso,
  LAST,
  readStamp,
  valid,
  yearLength,
  ymd,
} from '../_shared/w1-cal';

export const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface When {
  day: number;
  sec: number | null;
  utc: boolean;
  zone: string | null;
}

export interface Rule {
  freq: Freq;
  interval: number;
  count: number | null;
  until: When | null;
  byDay: { n: number; wd: number }[];
  byMonthDay: number[];
  byYearDay: number[];
  byMonth: number[];
  bySetPos: number[];
  wkst: number;
}

const no = (m: string, field = 'rule'): never => refuse(m, field);

export function readWhen(text: string, field: string, zone: string | null = null): When {
  const t = text.trim();
  const m = /^\d{8}(T\d{6}Z?)?$/.exec(t.toUpperCase());
  let w: When;
  if (m) {
    const n = (i: number, k = 2) => +t.slice(i, i + k);
    const [y, mo, d] = [n(0, 4), n(4), n(6)];
    if (!valid(y, mo, d)) no(`${t} is not a real date in years 1 to 9999.`, field);
    let sec: number | null = null;
    if (m[1]) {
      const [h, mi, s] = [n(9), n(11), n(13)];
      if (h > 23 || mi > 59 || s > 59) no(`${t} has an invalid time.`, field);
      sec = h * 3600 + mi * 60 + s;
    }
    w = { day: ymd(y, mo, d), sec, utc: t.length === 16, zone };
  } else {
    const s = readStamp(t);
    if (!s)
      return no(
        `Can't read "${clip(t, 40)}". Write 2027-03-01, 2027-03-01T09:00, or 20270301T090000.`,
        field,
      );
    if (s.frac) no('Fractional seconds are not supported.', field);
    if (s.off !== null && !/[Zz]$/.test(t))
      no('UTC offsets are not supported. Use local time or UTC with a trailing Z.', field);
    w = { day: s.day, sec: s.sec, utc: s.off !== null, zone };
  }
  if (zone && (w.sec === null || w.utc)) no('TZID goes only with a local date-time.', field);
  return w;
}

export const showWhen = (day: number, w: When) =>
  w.sec === null ? iso(day) : `${iso(day)}T${hms(w.sec)}${w.utc ? 'Z' : ''}`;

const KNOWN = [
  'FREQ',
  'INTERVAL',
  'COUNT',
  'UNTIL',
  'BYDAY',
  'BYMONTHDAY',
  'BYYEARDAY',
  'BYMONTH',
  'BYSETPOS',
  'WKST',
];
const LATER = ['BYSECOND', 'BYMINUTE', 'BYHOUR', 'BYWEEKNO', 'RSCALE', 'SKIP'];

function ints(v: string, name: string, max: number, digits: number, signed = true): number[] {
  const re = new RegExp(`^${signed ? '[+-]?' : ''}\\d{1,${digits}}$`);
  const out = new Set<number>();
  const all = v.split(',');
  if (all.length > 100) no(`${name} can list at most 100 values here.`);
  for (const p of all) {
    const n = +p;
    if (!re.test(p) || n === 0 || Math.abs(n) > max)
      no(
        `${name} takes ${signed ? `1 to ${max} or -${max} to -1` : `1 to ${max}`}, not "${clip(p, 20)}".`,
      );
    out.add(n);
  }
  return [...out];
}

function positive(v: string, name: string, max: number) {
  if (!/^\d{1,9}$/.test(v) || +v < 1) no(`${name} must be a whole number of at least 1.`);
  if (+v > max) no(`${name} can be at most ${max} here.`);
  return +v;
}

export function parseRule(text: string): Rule {
  const parts = new Map<string, string>();
  for (const raw of text.toUpperCase().replace(/\s+/g, '').split(';')) {
    if (!raw) continue;
    const eq = raw.indexOf('=');
    if (eq < 1 || eq === raw.length - 1) no(`"${clip(raw, 30)}" should look like NAME=VALUE.`);
    const k = raw.slice(0, eq);
    if (LATER.includes(k)) no(`${k} is not supported here.`);
    if (!KNOWN.includes(k)) no(`Unknown rule part "${clip(k, 20)}".`);
    if (parts.has(k)) no(`${k} appears more than once.`);
    parts.set(k, raw.slice(eq + 1));
  }
  const get = (k: string) => parts.get(k);
  const freq = get('FREQ') ?? no('The rule needs FREQ, such as FREQ=WEEKLY.');
  if (['SECONDLY', 'MINUTELY', 'HOURLY'].includes(freq))
    no(`FREQ=${freq} is not supported. Use DAILY, WEEKLY, MONTHLY, or YEARLY.`);
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq))
    no(`Unknown FREQ "${clip(freq, 20)}".`);
  if (get('COUNT') && get('UNTIL')) no('Use COUNT or UNTIL, not both.');
  if (get('BYMONTHDAY') && freq === 'WEEKLY')
    no('RFC 5545 does not allow BYMONTHDAY with FREQ=WEEKLY.');
  if (get('BYYEARDAY') && freq !== 'YEARLY')
    no('Among the supported frequencies, RFC 5545 allows BYYEARDAY only with FREQ=YEARLY.');
  const list = (k: string, max: number, d: number, s = true) =>
    get(k) ? ints(get(k)!, k, max, d, s) : [];
  const byDay: Rule['byDay'] = [];
  const seen = new Set<string>();
  const dayList = get('BYDAY')?.split(',') ?? [];
  if (dayList.length > 60) no('BYDAY can list at most 60 values here.');
  for (const p of dayList) {
    const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(p);
    if (!m) return no(`BYDAY value "${clip(p, 20)}" should look like MO, 2TU, or -1FR.`);
    const n = m[1] ? +m[1] : 0;
    if (m[1]) {
      if (n === 0 || Math.abs(n) > 53) no('BYDAY ordinals run from 1 to 53 or -53 to -1.');
      if (freq === 'DAILY' || freq === 'WEEKLY')
        no('RFC 5545 allows numbered BYDAY values only with MONTHLY or YEARLY.');
    }
    const wd = DAYS.indexOf(m[2]);
    if (!seen.has(`${n}/${wd}`)) byDay.push({ n, wd });
    seen.add(`${n}/${wd}`);
  }
  const wkst = DAYS.indexOf(get('WKST') ?? 'MO');
  if (wkst < 0) no('WKST must be one of MO, TU, WE, TH, FR, SA, SU.');
  const rule: Rule = {
    freq: freq as Freq,
    interval: get('INTERVAL') ? positive(get('INTERVAL')!, 'INTERVAL', 10000) : 1,
    count: get('COUNT') ? positive(get('COUNT')!, 'COUNT', 1000000) : null,
    until: get('UNTIL') ? readWhen(get('UNTIL')!, 'rule') : null,
    byDay,
    byMonthDay: list('BYMONTHDAY', 31, 2),
    byYearDay: list('BYYEARDAY', 366, 3),
    byMonth: list('BYMONTH', 12, 2, false).sort((a, b) => a - b),
    bySetPos: list('BYSETPOS', 366, 3),
    wkst,
  };
  if (
    rule.bySetPos.length &&
    !byDay.length &&
    !rule.byMonthDay.length &&
    !rule.byYearDay.length &&
    !rule.byMonth.length
  )
    no('BYSETPOS needs another BY part, such as BYDAY.');
  return rule;
}

const BUDGET = 20000;

export interface Expansion {
  days: number[];
  excluded: number[];
  /** Why generation stopped. */
  stop: 'count' | 'until' | 'limit' | 'never' | 'budget';
  synced: boolean;
  searched?: number;
}

/**
 * Expands a rule. `past(day)` says whether a day lies after UNTIL. `from` skips earlier
 * occurrences in the output while still counting them.
 */
export function expand(
  r: Rule,
  start: number,
  o: {
    limit: number;
    from: number;
    skip: Set<number>;
    past: ((d: number) => boolean) | null;
    untilDay: number;
  },
): Expansion {
  const [y0, m0, d0] = civil(start);
  const wd0 = dow(start);
  const anyDay = r.byDay.length + r.byMonthDay.length + r.byYearDay.length > 0;
  let months = r.byMonth;
  let mdays = r.byMonthDay;
  const plain = [false, false, false, false, false, false, false];
  const numbered = r.byDay.filter((b) => b.n !== 0);
  for (const b of r.byDay) if (!b.n) plain[b.wd] = true;
  let useDay = r.byDay.length > 0;
  const anyPlain = plain.includes(true);
  if (!anyDay) {
    if (r.freq === 'WEEKLY') {
      plain[wd0] = true;
      useDay = true;
    } else if (r.freq !== 'DAILY') {
      mdays = [d0];
      if (r.freq === 'YEARLY' && !months.length) months = [m0];
    }
  }
  const inMonth = (m: number) => !months.length || months.includes(m);
  const mset = new Uint8Array(64);
  for (const d of mdays) mset[d + 32] = 1;
  const okMday = (d: number, len: number) =>
    !mdays.length || mset[d + 32] === 1 || mset[d - len - 1 + 32] === 1;
  const yset = new Uint8Array(734);
  for (const d of r.byYearDay) yset[d + 367] = 1;
  const hasY = r.byYearDay.length > 0;
  const monthScope = r.freq === 'MONTHLY' || r.byMonth.length > 0;

  // nth weekday inside [a, a+len)
  const nthIn = (a: number, len: number, n: number, wd: number) => {
    if (n > 0) {
      const k = ((wd - dow(a) + 7) % 7) + (n - 1) * 7;
      return k < len ? a + k : NaN;
    }
    const k = len - 1 - ((dow(a + len - 1) - wd + 7) % 7) + (n + 1) * 7;
    return k >= 0 ? a + k : NaN;
  };
  const pick = (set: number[]) => {
    if (!r.bySetPos.length) return set;
    const out = new Set<number>();
    for (const p of r.bySetPos) {
      const k = p > 0 ? p - 1 : set.length + p;
      if (k >= 0 && k < set.length) out.add(set[k]);
    }
    return [...out].sort((a, b) => a - b);
  };

  let work = 0;
  const spend = (n: number) => {
    work += n;
  };

  /** Candidates in one month, appended to `set`. */
  const monthSet = (
    a: number,
    len: number,
    set: number[],
    ya: number,
    ylen: number,
    ymarks: Set<number> | null,
  ) => {
    let marks: Set<number> | null = ymarks;
    if (numbered.length && monthScope) {
      marks = new Set();
      for (const b of numbered) marks.add(nthIn(a, len, b.n, b.wd));
      spend(numbered.length);
    }
    const fits = (d: number) => {
      const t = a + d - 1;
      if (hasY && yset[t - ya + 1 + 367] !== 1 && yset[t - ya - ylen + 367] !== 1) return false;
      return !useDay || plain[dow(t)] || (marks?.has(t) ?? false);
    };
    if (mdays.length && mdays.length <= 6) {
      const got: number[] = [];
      for (const v of mdays) {
        const d = v > 0 ? v : len + 1 + v;
        if (d >= 1 && d <= len && !got.includes(d) && fits(d)) got.push(d);
      }
      got.sort((p, q) => p - q);
      for (const d of got) set.push(a + d - 1);
      spend(mdays.length);
      return;
    }
    if (!mdays.length && useDay && !hasY) {
      const w0 = dow(a);
      if (anyPlain) {
        spend(len);
        for (let k = 0; k < len; k++) if (plain[(w0 + k) % 7] || marks?.has(a + k)) set.push(a + k);
      } else if (marks) {
        const got: number[] = [];
        for (const t of marks) if (t >= a && t < a + len) got.push(t);
        got.sort((p, q) => p - q);
        for (const t of got) set.push(t);
      }
      return;
    }
    if (!mdays.length && hasY && r.byYearDay.length <= 12) {
      const got: number[] = [];
      for (const v of r.byYearDay) {
        const k = v > 0 ? v - 1 : ylen + v;
        const d = ya + k - a + 1;
        if (k >= 0 && k < ylen && d >= 1 && d <= len && !got.includes(d) && fits(d)) got.push(d);
      }
      got.sort((p, q) => p - q);
      for (const d of got) set.push(a + d - 1);
      spend(r.byYearDay.length);
      return;
    }
    spend(len * 1.5);
    for (let d = 1; d <= len; d++) if (okMday(d, len) && fits(d)) set.push(a + d - 1);
  };

  const res: Expansion = { days: [], excluded: [], stop: 'limit', synced: false };
  // An upper bound on the size of one period's set rules out impossible BYSETPOS values.
  let most = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 31 * (months.length || 12) }[r.freq];
  const per = r.freq === 'YEARLY' ? months.length || 12 : 1;
  if (mdays.length) most = Math.min(most, mdays.length * per);
  if (hasY) most = Math.min(most, r.byYearDay.length);
  if (useDay) {
    const each = r.freq === 'WEEKLY' ? 1 : r.freq === 'YEARLY' && !monthScope ? 53 : 5;
    const scope = r.freq === 'YEARLY' && monthScope ? months.length : 1;
    most = Math.min(most, scope * (plain.filter(Boolean).length * each + numbered.length));
  }
  if (r.bySetPos.length && r.bySetPos.every((p) => Math.abs(p) > most))
    return { ...res, stop: 'never' };
  let made = 0;
  const beyond = (): never =>
    no('The rule runs past the year 9999. Add UNTIL, lower COUNT, or ask for fewer occurrences.');
  let lastHit = start;
  // The calendar repeats every 400 years; with an interval the cycle can be longer.
  const perYear = { DAILY: 146097, WEEKLY: 20871, MONTHLY: 4800, YEARLY: 400 }[r.freq];
  const cycle = 146097 * (r.interval / gcd(r.interval, perYear));

  /** Returns true when finished. */
  const emit = (set: number[]) => {
    for (const d of pick(set)) {
      lastHit = d;
      if (d < start) continue;
      if (d === start) res.synced = true;
      if (o.past && d >= o.untilDay - 1 && o.past(d)) {
        res.stop = 'until';
        return true;
      }
      if (res.days.length >= o.limit) return true;
      if (d > LAST) return beyond();
      made++;
      if (d >= o.from) {
        if (o.skip.has(d)) res.excluded.push(d);
        else res.days.push(d);
      } else spend(1);
      if (r.count !== null && made >= r.count) {
        res.stop = 'count';
        return true;
      }
    }
    return false;
  };
  const ended = (periodStart: number) => {
    if (work > BUDGET) {
      if (!res.days.length && made > 0 && r.count !== null)
        no(
          'Too many earlier occurrences to count through. Choose an earlier "List from" date.',
          'from',
        );
      res.stop = 'budget';
      res.searched = Math.min(periodStart, LAST);
      return true;
    }
    if (o.past && periodStart > o.untilDay + 1) {
      res.stop = 'until';
      return true;
    }
    if (periodStart - lastHit > cycle) {
      res.stop = 'never';
      return true;
    }
    if (periodStart > LAST) {
      if (o.past) {
        res.stop = 'until';
        return true;
      }
      if (res.days.length >= o.limit) return true;
      beyond();
    }
    return false;
  };
  // Without COUNT, earlier periods can be skipped outright.
  const jump = r.count === null && o.from > start ? o.from : start;

  if (r.freq === 'DAILY') {
    const keep = !r.bySetPos.length || r.bySetPos.some((p) => Math.abs(p) === 1);
    if (!keep) return { ...res, stop: 'never' };
    let d = start + Math.floor((jump - start) / r.interval) * r.interval;
    lastHit = d;
    if (jump > start)
      res.synced = inMonth(m0) && okMday(d0, daysInMonth(y0, m0)) && (!useDay || plain[wd0]);
    while (!ended(d)) {
      const [y, m, dd] = civil(d);
      const len = daysInMonth(y, m);
      const end = d - dd + 1 + len;
      spend(2);
      if (!inMonth(m)) {
        d += Math.ceil((end - d) / r.interval) * r.interval;
        continue;
      }
      for (; d < end; d += r.interval) {
        spend(1);
        if (okMday(len - (end - d) + 1, len) && (!useDay || plain[dow(d)]) && emit([d])) return res;
      }
    }
  } else if (r.freq === 'WEEKLY') {
    const step = 7 * r.interval;
    let w = start - ((wd0 - r.wkst + 7) % 7);
    const first = w;
    if (jump > start) {
      const set: number[] = [];
      for (let k = 0; k < 7; k++)
        if (plain[dow(w + k)] && inMonth(civil(w + k)[1])) set.push(w + k);
      res.synced = pick(set).includes(start);
      w = first + Math.floor((jump - first) / step) * step;
      lastHit = w;
    }
    for (; !ended(w); w += step) {
      spend(4);
      const set: number[] = [];
      let m = 0;
      let edge = 0;
      if (months.length) {
        const [y, mm, dd] = civil(w);
        m = mm;
        edge = w - dd + 1 + daysInMonth(y, mm);
        if (edge >= w + 7 && !inMonth(m)) continue;
      }
      for (let k = 0; k < 7; k++) {
        const d = w + k;
        if (plain[(r.wkst + k) % 7] && (!months.length || inMonth(d < edge ? m : (m % 12) + 1)))
          set.push(d);
      }
      if (emit(set)) return res;
    }
  } else if (r.freq === 'MONTHLY') {
    let k = y0 * 12 + m0 - 1;
    if (jump > start) {
      const set: number[] = [];
      if (inMonth(m0)) monthSet(ymd(y0, m0, 1), daysInMonth(y0, m0), set, 0, 0, null);
      res.synced = pick(set).includes(start);
      const [y, m] = civil(jump);
      k += Math.floor((y * 12 + m - 1 - k) / r.interval) * r.interval;
      lastHit = jump;
    }
    for (; ; k += r.interval) {
      const y = Math.floor(k / 12);
      const m = k - y * 12 + 1;
      const a = ymd(y, m, 1);
      if (ended(a)) break;
      spend(2);
      if (!inMonth(m)) continue;
      const set: number[] = [];
      monthSet(a, daysInMonth(y, m), set, 0, 0, null);
      if (emit(set)) return res;
    }
  } else {
    const yearSet = (y: number) => {
      const ya = ymd(y, 1, 1);
      const ylen = yearLength(y);
      let marks: Set<number> | null = null;
      if (numbered.length && !monthScope) {
        marks = new Set();
        for (const b of numbered) marks.add(nthIn(ya, ylen, b.n, b.wd));
        spend(numbered.length);
      }
      const set: number[] = [];
      let a = ya;
      for (let m = 1; m <= 12; m++) {
        const len = daysInMonth(y, m);
        if (inMonth(m)) monthSet(a, len, set, ya, ylen, marks);
        a += len;
      }
      return set;
    };
    let y = y0;
    if (jump > start) {
      res.synced = pick(yearSet(y0)).includes(start);
      y += Math.floor((civil(jump)[0] - y0) / r.interval) * r.interval;
      lastHit = jump;
    }
    for (; !ended(ymd(y, 1, 1)); y += r.interval) {
      spend(2);
      if (emit(yearSet(y))) return res;
    }
  }
  return res;
}

// ---------- Description ----------

const nth = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const pos = (n: number) => (n > 0 ? nth(n) : n === -1 ? 'last' : `${nth(-n)} to last`);
const and = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? '')
    : xs.length > 12
      ? `${xs.slice(0, 10).join(', ')}, and ${xs.length - 10} more`
      : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const dateWords = (d: number) => {
  const [y, m, dd] = civil(d);
  return `${MONTHS[m - 1]} ${dd}, ${y}`;
};

export function describe(r: Rule, s: When): string {
  const [, m0, d0] = civil(s.day);
  const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.freq];
  let out = r.interval === 1 ? `Every ${unit}` : `Every ${r.interval} ${unit}s`;
  if (s.sec !== null)
    out += ` at ${writeTime(s.sec)}${s.utc ? ' UTC' : s.zone ? ` (${s.zone})` : ''}`;
  const plainDays = r.byDay
    .filter((b) => !b.n)
    .map((b) => b.wd)
    .sort((a, b) => a - b);
  const key = plainDays.join('');
  const plainText =
    key === '01234'
      ? 'weekdays'
      : key === '56'
        ? 'weekends'
        : key === '0123456'
          ? 'every day'
          : and(plainDays.map((w) => WEEKDAYS[w]));
  const numText = r.byDay.filter((b) => b.n).map((b) => `the ${pos(b.n)} ${WEEKDAYS[b.wd]}`);
  const dayText = and([...numText, ...(plainDays.length ? [plainText] : [])]);
  const scope = r.freq === 'YEARLY' ? (r.byMonth.length ? ' of the month' : ' of the year') : '';
  const daysText = (xs: number[], of: string) => {
    if (!xs.length) return '';
    const run = xs.length > 2 && xs[0] > 0 && xs.every((v, i) => v === xs[0] + i);
    const list = run ? `${nth(xs[0])} through ${nth(xs[xs.length - 1])}` : and(xs.map(pos));
    return `the ${list} day${xs.length > 1 ? 's' : ''}${of}`;
  };
  const mdText = daysText(r.byMonthDay, r.freq === 'MONTHLY' ? '' : ' of the month');
  const ydText = daysText(r.byYearDay, ' of the year');
  const monText = and(r.byMonth.map((m) => MONTHS[m - 1]));
  const anyDay = r.byDay.length || r.byMonthDay.length || r.byYearDay.length;

  if (r.freq === 'DAILY') {
    if (dayText) out += `, only on ${plainText}`;
    if (mdText) out += `, only on ${mdText}`;
    if (monText) out += `, only in ${monText}`;
  } else if (r.freq === 'WEEKLY') {
    out += ` on ${dayText || WEEKDAYS[dow(s.day)]}`;
    if (monText) out += `, only in ${monText}`;
    if (r.wkst !== 0 && r.byDay.length && (r.interval > 1 || r.bySetPos.length))
      out += ` (weeks start on ${WEEKDAYS[r.wkst]})`;
  } else {
    if (r.freq === 'YEARLY' && !anyDay) {
      out += ` on ${and((r.byMonth.length ? r.byMonth : [m0]).map((m) => `${MONTHS[m - 1]} ${d0}`))}`;
    } else {
      if (r.freq === 'YEARLY' && monText) out += ` in ${monText}`;
      const bits: string[] = [];
      const many =
        (r.byYearDay.length || r.byMonthDay.length) > 1 ? 'that fall on' : 'when it falls on';
      if (ydText) bits.push(`on ${ydText}`);
      if (mdText) bits.push(`${bits.length ? many : 'on'} ${mdText}`);
      if (dayText) {
        const t = numText.length ? dayText + scope : dayText;
        if (bits.length) bits.push(`${many} ${t}`);
        else if (key === '0123456' && !numText.length) bits.push('on every day');
        else
          bits.push(`on ${!numText.length && !['01234', '56'].includes(key) ? 'every ' : ''}${t}`);
      }
      if (!anyDay) bits.push(`on the ${nth(d0)}`);
      out += ` ${bits.join(' ')}`;
      if (r.freq === 'MONTHLY' && monText) out += `, only in ${monText}`;
    }
  }
  if (r.bySetPos.length)
    out += `, keeping only the ${and(r.bySetPos.map(pos))} of those in each ${unit}`;
  if (r.count !== null) out += `, ${r.count === 1 ? 'once' : `${plural(r.count, 'time')}`}`;
  if (r.until) {
    out += `, until ${dateWords(r.until.day)}`;
    if (r.until.sec !== null && s.sec !== null)
      out += ` ${writeTime(r.until.sec)}${r.until.utc ? ' UTC' : ''}`;
  }
  return out;
}
