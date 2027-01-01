import { daysInMonth, MONTHS, plural, readDay, refuse, WEEKDAYS } from 'formulast';
import {
  addMonthsTo,
  civil,
  clip,
  dow,
  inRange,
  iso,
  monthIndex,
  OUTSIDE,
  weekdayIndex,
  ymd,
} from '../_shared/w1-cal';

export interface Options {
  today: number;
  weekStart: number;
  byWeek: boolean;
  holidays: Set<number>;
}
export interface Step {
  step: string;
  day: number;
}
interface Period {
  start: number;
  end: number;
  name: string;
}
interface Amount {
  months: number;
  days: number;
  work: number;
  text: string;
}

const table = (s: string, from = 0, by = 1) =>
  new Map(s.split(' ').map((w, i) => [w, from + i * by] as [string, number]));
const SMALL = table(
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen',
);
const TENS = table('twenty thirty forty fifty sixty seventy eighty ninety', 20, 10);
const ORDS = table(
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth',
  1,
);
const UNITS = new Map<string, string>();
for (const [u, names] of [
  ['day', 'day days'],
  ['week', 'week weeks wk wks'],
  ['fortnight', 'fortnight fortnights'],
  ['month', 'month months mo mos'],
  ['quarter', 'quarter quarters qtr qtrs'],
  ['year', 'year years yr yrs'],
  ['work', 'workday workdays weekday weekdays'],
])
  for (const n of names.split(' ')) UNITS.set(n, u);
const REL = new Map<string, number>([
  ['this', 0],
  ['current', 0],
  ['next', 1],
  ['coming', 1],
  ['upcoming', 1],
  ['following', 1],
  ['last', -1],
  ['previous', -1],
  ['past', -1],
  ['prior', -1],
]);
const SPAN = new Map<string, number>([
  ['month', 1],
  ['quarter', 3],
  ['year', 12],
]);

const fail = (m: string): never => refuse(m, 'phrase');
const guard = (d: number) => {
  if (!inRange(d)) fail(OUTSIDE);
};

export function resolve(phrase: string, o: Options): { day: number; steps: Step[] } {
  const src = phrase
    .toLowerCase()
    .replace(/(\d)-(\d)/g, '$1~$2')
    .replace(/(\d)~(\d)/g, '$1~$2')
    .replace(/([a-z])-([a-z])/g, '$1 $2')
    .replace(/[?.!,;]+\s*$/, '')
    .replace(/[+,]/g, (c) => (c === '+' ? ' + ' : ' '))
    .replace(/\s-\s/g, ' - ');
  const t = (
    src.match(/\d{4}~\d{2}~\d{2}|\d+(?:st|nd|rd|th)?|q[1-4](?![a-z\d])|[a-z]+|\S/g) ?? []
  ).map((w) => w.replace('~', '-').replace('~', '-'));
  if (!t.length) fail('Enter a phrase such as "in 3 weeks".');
  let i = 0;
  let depth = 0;
  const steps: Step[] = [];
  const peek = (k = 0) => t[i + k] ?? '';
  const eat = (...ws: string[]) => {
    if (ws.includes(peek())) {
      i++;
      return true;
    }
    return false;
  };
  const seq = (s: string) => {
    const ws = s.split(' ');
    if (ws.every((w, k) => peek(k) === w)) {
      i += ws.length;
      return true;
    }
    return false;
  };
  const unknown = (): never =>
    i >= t.length
      ? fail('The phrase ends too early.')
      : fail(
          `Don't understand "${clip(t.slice(i).join(' '), 50)}". Try a form like "2 weeks after next friday" or "end of next quarter".`,
        );
  const log = (step: string, day: number) => {
    iso(day, 'phrase');
    steps.push({ step, day });
    return day;
  };
  const isWork = (d: number) => dow(d) < 5 && !o.holidays.has(d);
  const weekOf = (d: number) => d - ((dow(d) - o.weekStart + 7) % 7);

  function count(): number | null {
    const w = peek();
    if (/^\d+$/.test(w)) {
      if (w.length > 7) fail('That number is too large.');
      i++;
      return +w;
    }
    if (w === 'a' || w === 'an') {
      i++;
      return 1;
    }
    const tens = TENS.get(w);
    if (tens !== undefined) {
      i++;
      const s = SMALL.get(peek());
      if (s !== undefined && s > 0 && s < 10) {
        i++;
        return tens + s;
      }
      return tens;
    }
    const s = SMALL.get(w);
    if (s === undefined) return null;
    i++;
    return s;
  }

  function unit(): string | null {
    if (
      (peek() === 'business' || peek() === 'working' || peek() === 'work') &&
      /^days?$/.test(peek(1))
    ) {
      i += 2;
      return 'work';
    }
    const u = UNITS.get(peek());
    if (u === undefined) return null;
    i++;
    return u;
  }

  function amount(): Amount | null {
    const at = i;
    const a: Amount = { months: 0, days: 0, work: 0, text: '' };
    const parts: string[] = [];
    for (;;) {
      const mark = i;
      if (parts.length) eat('and');
      const n = count();
      const u = n === null ? null : unit();
      if (n === null || u === null) {
        i = mark;
        break;
      }
      if (u === 'day') a.days += n;
      else if (u === 'week') a.days += 7 * n;
      else if (u === 'fortnight') a.days += 14 * n;
      else if (u === 'work') a.work += n;
      else a.months += SPAN.get(u)! * n;
      parts.push(u === 'work' ? plural(n, 'business day') : plural(n, u));
    }
    if (!parts.length) {
      i = at;
      return null;
    }
    if (a.work > 20000) fail('Move at most 20,000 business days at a time.');
    a.text = parts.join(' and ');
    return a;
  }

  function move(d: number, a: Amount, sign: number): number {
    let r = a.months ? addMonthsTo(d, sign * a.months, 'phrase') : d;
    r += sign * a.days;
    guard(r);
    for (let left = a.work; left > 0; ) {
      r += sign;
      guard(r);
      if (isWork(r)) left--;
    }
    return log(`${a.text} ${sign > 0 ? 'later' : 'earlier'}`, r);
  }

  function ord(): number | null {
    const w = peek();
    const m = /^(\d{1,3})(st|nd|rd|th)$/.exec(w);
    let n: number | undefined = m ? +m[1] : ORDS.get(w);
    if (n === undefined && (w === 'twenty' || w === 'thirty')) {
      const s = ORDS.get(peek(1));
      if (s !== undefined && s < 10) {
        i += 2;
        return TENS.get(w)! + s;
      }
    }
    if (n === undefined && w === 'thirtieth') n = 30;
    if (n === undefined) {
      if (w === 'last' || w === 'final') {
        i++;
        return -1;
      }
      return null;
    }
    if (n < 1) fail('Counting starts at the 1st.');
    i++;
    return n;
  }

  function months(y: number, m: number, len: number, name?: string): Period {
    const k = y * 12 + m - 1;
    const [y1, m1] = [Math.floor(k / 12), (((k % 12) + 12) % 12) + 1];
    const e = k + len - 1;
    const [y2, m2] = [Math.floor(e / 12), (((e % 12) + 12) % 12) + 1];
    const start = ymd(y1, m1, 1);
    const end = ymd(y2, m2, daysInMonth(y2, m2));
    guard(start);
    guard(end);
    const label =
      name ??
      (len === 1 ? `${MONTHS[m1 - 1]} ${y1}` : len === 3 ? `Q${(m1 + 2) / 3} ${y1}` : `${y1}`);
    return { start, end, name: label };
  }

  function around(u: string, d: number, k: number): Period {
    if (u === 'week') {
      const start = weekOf(d) + 7 * k;
      return { start, end: start + 6, name: `the week of ${iso(start)}` };
    }
    const [y, m] = civil(d);
    const len = SPAN.get(u)!;
    return months(y, Math.floor((m - 1) / len) * len + 1 + k * len, len);
  }

  const yearAt = () => {
    if (!/^\d{4}$/.test(peek())) return null;
    const y = +peek();
    i++;
    if (y < 1) fail('Only years 1 to 9999 are supported.');
    return y;
  };

  function period(): Period {
    eat('the');
    const [y0, m0] = civil(o.today);
    const rel = REL.get(peek());
    if (rel !== undefined) i++;
    const w = peek();
    if (w === 'week' || SPAN.has(w)) {
      i++;
      if (rel === undefined && eat('of', 'containing', 'with')) return around(w, expr(), 0);
      return around(w, o.today, rel ?? 0);
    }
    const mo = monthIndex.get(w);
    const q = /^q([1-4])$/.exec(w);
    if (mo !== undefined || q) {
      i++;
      const m = mo ?? (+q![1] - 1) * 3 + 1;
      const len = mo ? 1 : 3;
      if (rel === undefined || rel === 0) {
        const y = rel === undefined ? yearAt() : null;
        return months(y ?? y0, m, len);
      }
      const here = Math.floor((m0 - 1) / len) * len + 1;
      const y = rel > 0 ? (m > here ? y0 : y0 + 1) : m < here ? y0 : y0 - 1;
      return months(y, m, len);
    }
    if (rel === undefined) {
      const y = yearAt();
      if (y !== null) return months(y, 1, 12);
    }
    return unknown();
  }

  /** The nth matching day of a period; negative counts from the end. */
  function nth(p: Period, n: number, what: string, ok: (d: number) => boolean): number {
    const dir = n < 0 ? -1 : 1;
    let left = Math.abs(n);
    for (let d = dir > 0 ? p.start : p.end; d >= p.start && d <= p.end; d += dir) {
      if (ok(d) && --left === 0) return log(`${what} of ${p.name}`, d);
    }
    return fail(`${p.name[0].toUpperCase()}${p.name.slice(1)} has no ${what}.`);
  }
  const ordName = (n: number): string => {
    if (n === -1) return 'Last';
    if (n < 0) return `${ordName(-n)} to last`;
    const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
    return `${n}${s}`;
  };

  function kind(): { name: string; ok: (d: number) => boolean } | null {
    const wd = weekdayIndex.get(peek());
    if (wd !== undefined) {
      i++;
      return { name: WEEKDAYS[wd], ok: (d) => dow(d) === wd };
    }
    const at = i;
    const u = unit();
    if (u === 'day') return { name: 'day', ok: () => true };
    if (u === 'work') return { name: 'business day', ok: isWork };
    i = at;
    return null;
  }

  function weekdayRel(wd: number, rel: number, word: string): number {
    const name = WEEKDAYS[wd];
    if (rel === 0 || (o.byWeek && word !== 'coming' && word !== 'upcoming')) {
      const d = weekOf(o.today) + 7 * rel + ((wd - o.weekStart + 7) % 7);
      const where = rel === 0 ? 'this week' : rel > 0 ? 'next week' : 'last week';
      return log(`${name} of ${where}`, d);
    }
    const gap = rel > 0 ? (wd - dow(o.today) + 7) % 7 || 7 : -((dow(o.today) - wd + 7) % 7 || 7);
    return log(`Nearest ${name} ${rel > 0 ? 'after' : 'before'} the reference date`, o.today + gap);
  }

  function calendarDate(m: number, d: number, y: number | null): number {
    const year = y ?? civil(o.today)[0];
    if (d < 1 || d > daysInMonth(year, m)) fail(`${MONTHS[m - 1]} ${year} has no day ${d}.`);
    return log(
      y === null ? `${MONTHS[m - 1]} ${d} in the reference year` : 'Given date',
      ymd(year, m, d),
    );
  }
  const dayNum = () => {
    const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(peek());
    if (!m) return null;
    i++;
    return +m[1];
  };

  function anchor(): number {
    eat('on');
    eat('the');
    const w = peek();
    if (eat('today', 'now')) return log('Reference date', o.today);
    if (eat('tomorrow')) return log('Tomorrow', o.today + 1);
    if (eat('yesterday')) return log('Yesterday', o.today - 1);
    if (seq('day after tomorrow')) return log('Day after tomorrow', o.today + 2);
    if (seq('day before yesterday')) return log('Day before yesterday', o.today - 2);
    if (/^\d{4}-/.test(w)) {
      const d = readDay(w);
      if (!d) return fail(`${w} is not a real date in years 1 to 9999.`);
      i++;
      return log('Given date', ymd(d.year, d.month, d.day));
    }
    if (eat('in')) {
      const a = amount() ?? unknown();
      return move(o.today, a, 1);
    }

    // start / end of a period
    if (['start', 'beginning', 'end'].includes(w)) {
      i++;
      if (!eat('of')) unknown();
      const p = period();
      const first = w === 'start' || w === 'beginning';
      return log(`${first ? 'Start' : 'End'} of ${p.name}`, first ? p.start : p.end);
    }
    if (/^(eom|eow|eoq|eoy|bom|boy)$/.test(w)) {
      i++;
      const u = { m: 'month', w: 'week', q: 'quarter', y: 'year' }[w[2] as 'm'];
      const p = around(u, o.today, 0);
      return w[0] === 'e' ? log(`End of ${p.name}`, p.end) : log(`Start of ${p.name}`, p.start);
    }

    // "month end", "next quarter start"
    {
      const at = i;
      const rel = REL.get(w);
      if (rel !== undefined) i++;
      const u = peek();
      if ((u === 'week' || SPAN.has(u)) && ['end', 'start'].includes(peek(1))) {
        i += 2;
        const p = around(u, o.today, rel ?? 0);
        return t[i - 1] === 'end'
          ? log(`End of ${p.name}`, p.end)
          : log(`Start of ${p.name}`, p.start);
      }
      i = at;
    }

    const a = amount();
    if (a) {
      if (eat('ago', 'earlier', 'back')) return move(o.today, a, -1);
      if (seq('from now') || seq('from today') || eat('later', 'hence', 'ahead'))
        return move(o.today, a, 1);
      if (eat('after', 'from', 'following')) return move(expr(), a, 1);
      if (eat('before') || seq('prior to') || seq('ahead of')) return move(expr(), a, -1);
      return i >= t.length ? fail(`Say which way: "in ${a.text}" or "${a.text} ago".`) : unknown();
    }

    // "15th of next month", "15 march"
    const at = i;
    const dn = dayNum();
    if (dn !== null) {
      const of = eat('of');
      const mo = monthIndex.get(peek());
      if (mo !== undefined) {
        i++;
        return calendarDate(mo, dn, yearAt());
      }
      if (of) return nth(period(), dn, `${ordName(dn)} day`, () => true);
      i = at;
    }
    const mo = monthIndex.get(w);
    if (mo !== undefined) {
      i++;
      const d = dayNum();
      if (d === null) return fail(`Name a day, such as "${w} 15" or "end of ${w}".`);
      return calendarDate(mo, d, yearAt());
    }

    // relative weekday
    const rel = REL.get(w);
    const whole = rel === undefined ? w : peek(1);
    if (whole === 'week' || SPAN.has(whole))
      return fail(
        `"${clip(t.slice(i).join(' '), 30)}" is a whole period. Say "start of" or "end of" it, or give an amount such as "in 1 week".`,
      );
    const wdNext = weekdayIndex.get(peek(1));
    // "last friday of the month" is an ordinal form, handled below.
    if (
      rel !== undefined &&
      wdNext !== undefined &&
      !(w === 'last' && ['of', 'in'].includes(peek(2)))
    ) {
      i += 2;
      return weekdayRel(wdNext, rel, w);
    }

    // ordinal day of a period
    let n = ord();
    if (n !== null) {
      if (n > 0 && (seq('to last') || seq('last') || seq('from last'))) n = -n;
      const k = kind();
      if (!k) return unknown();
      if (!eat('of', 'in')) unknown();
      return nth(period(), n, `${ordName(n)} ${k.name}`, k.ok);
    }
    if (eat('next', 'previous', 'following')) {
      const k = kind();
      if (k?.name !== 'business day') return unknown();
      return seek(o.today, w === 'previous' ? -1 : 1, false, k);
    }

    const k = kind();
    if (k) {
      if (seq('on or after')) return seek(expr(), 1, true, k);
      if (seq('on or before')) return seek(expr(), -1, true, k);
      if (eat('after', 'following')) return seek(expr(), 1, false, k);
      if (eat('before', 'preceding') || seq('prior to')) return seek(expr(), -1, false, k);
      const wd = weekdayIndex.get(w);
      if (wd === undefined) return unknown();
      if (peek() === 'of' || peek() === 'in' || REL.has(peek())) {
        eat('of', 'in');
        const p = period();
        if (p.end - p.start !== 6) fail(`Say which ${k.name}, such as "first ${w} of next month".`);
        return nth(p, 1, k.name, k.ok);
      }
      return log(
        `First ${k.name} on or after the reference date`,
        o.today + ((wd - dow(o.today) + 7) % 7),
      );
    }
    return unknown();
  }

  function seek(
    d: number,
    dir: number,
    same: boolean,
    k: { name: string; ok: (d: number) => boolean },
  ) {
    let r = same ? d : d + dir;
    guard(r);
    while (!k.ok(r)) {
      r += dir;
      guard(r);
    }
    return log(
      `${k.name[0].toUpperCase()}${k.name.slice(1)} ${same ? 'on or ' : ''}${dir > 0 ? 'after' : 'before'}`,
      r,
    );
  }

  function expr(): number {
    if (++depth > 8) fail('That phrase nests too deeply.');
    let d = anchor();
    while (peek() === '+' || peek() === '-' || peek() === 'plus' || peek() === 'minus') {
      const sign = peek() === '+' || peek() === 'plus' ? 1 : -1;
      i++;
      d = move(d, amount() ?? unknown(), sign);
    }
    depth--;
    return d;
  }

  const day = expr();
  if (i < t.length) unknown();
  return { day, steps };
}
