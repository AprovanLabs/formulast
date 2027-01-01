import {
  dayNumber,
  daysInMonth,
  fromDayNumber,
  MONTHS,
  parseDate,
  WEEKDAYS,
  writeDay,
} from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';
import { CODES } from './ical';

export const PATTERNS = {
  none: 'Does not repeat',
  daily: 'Daily',
  weekdays: 'Every weekday (Mon–Fri)',
  weekly: 'Weekly',
  biweekly: 'Every two weeks',
  monthly: 'Monthly on the same date',
  monthlyNth: 'Monthly on the same weekday',
  yearly: 'Yearly',
};
export type Pattern = keyof typeof PATTERNS;

export interface Rule {
  pattern: Exclude<Pattern, 'none'>;
  every: number;
  count: number | null;
  /** Last allowed day number. */
  until: number | null;
}

const ORD = ['first', 'second', 'third', 'fourth'];

function nthOf(day: number) {
  const d = parseDate(fromDayNumber(day)).day;
  const n = Math.ceil(d / 7);
  return n === 5 ? -1 : n;
}

/** The RRULE value without UNTIL. */
export function ruleText(r: Rule, day: number): string {
  const wd = CODES[weekdayOf(day)];
  const n = r.every;
  const each = (freq: string, k = n) => `FREQ=${freq}${k > 1 ? `;INTERVAL=${k}` : ''}`;
  const body = {
    daily: () => each('DAILY'),
    weekdays: () => 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    weekly: () => `${each('WEEKLY')};BYDAY=${wd}`,
    biweekly: () => `${each('WEEKLY', 2)};BYDAY=${wd}`,
    monthly: () => each('MONTHLY'),
    monthlyNth: () => `${each('MONTHLY')};BYDAY=${nthOf(day)}${wd}`,
    yearly: () => each('YEARLY'),
  }[r.pattern]();
  return r.count === null ? body : `${body};COUNT=${r.count}`;
}

export function ruleWords(r: Rule, day: number): string {
  const { day: dom, month } = parseDate(fromDayNumber(day));
  const wd = WEEKDAYS[weekdayOf(day)];
  const each = (unit: string) => (r.every > 1 ? `Every ${r.every} ${unit}s` : `Every ${unit}`);
  const n = nthOf(day);
  const text = {
    daily: each('day'),
    weekdays: 'Every weekday',
    weekly: `${each('week')} on ${wd}`,
    biweekly: `Every 2 weeks on ${wd}`,
    monthly: `${each('month')} on day ${dom}`,
    monthlyNth: `${each('month')} on the ${n < 0 ? 'last' : ORD[n - 1]} ${wd}`,
    yearly: `${each('year')} on ${MONTHS[month - 1]} ${dom}`,
  }[r.pattern];
  if (r.count !== null) return `${text}, ${r.count} time${r.count === 1 ? '' : 's'}`;
  return r.until === null ? text : `${text}, until ${fromDayNumber(r.until)}`;
}

/** Whether some periods are skipped because the date does not exist in them. */
export function skips(r: Rule, day: number): boolean {
  const d = parseDate(fromDayNumber(day));
  if (r.pattern === 'yearly') return d.month === 2 && d.day === 29;
  if (r.pattern !== 'monthly' || d.day < 29) return false;
  for (let k = 1; k <= 48; k++) {
    const m = (d.month - 1 + k * r.every) % 12;
    if (daysInMonth(2027, m + 1) < d.day) return true;
  }
  return false;
}

/** The first `most` days the rule produces, skipping dates that do not exist. */
export function expand(r: Rule, day: number, most: number): number[] {
  const limit = Math.min(most, r.count ?? most);
  const out: number[] = [];
  const { year, month, day: dom } = parseDate(fromDayNumber(day));
  const wd = weekdayOf(day);
  const nth = nthOf(day);
  const push = (d: number) => {
    if (r.until !== null && d > r.until) return false;
    out.push(d);
    return out.length < limit;
  };
  for (let k = 0; k < 1500; k++) {
    let d = day;
    if (r.pattern === 'daily') d = day + k * r.every;
    else if (r.pattern === 'weekly') d = day + 7 * k * r.every;
    else if (r.pattern === 'biweekly') d = day + 14 * k;
    else if (r.pattern === 'weekdays') {
      d = day + k;
      if (weekdayOf(d) > 4) continue;
    } else {
      const m = year * 12 + month - 1 + k * r.every * (r.pattern === 'yearly' ? 12 : 1);
      const y = Math.floor(m / 12);
      const mo = (m % 12) + 1;
      if (y > 9999) break;
      const size = daysInMonth(y, mo);
      const first = dayNumber(writeDay({ year: y, month: mo, day: 1 }));
      if (r.until !== null && first > r.until) break;
      if (r.pattern === 'monthlyNth') {
        if (nth < 0) d = first + size - 1 - ((weekdayOf(first + size - 1) - wd + 7) % 7);
        else d = first + ((wd - weekdayOf(first) + 7) % 7) + (nth - 1) * 7;
      } else {
        if (dom > size) continue;
        d = first + dom - 1;
      }
    }
    if (!push(d)) break;
  }
  return out;
}

/** How many occurrences a bounded rule has and the last day, or null past `most` steps. */
export function extent(r: Rule, day: number, most = 2000): { n: number; last: number } | null {
  const cap = r.count ?? Infinity;
  const room = r.until === null ? Infinity : r.until - day;
  const stride = {
    daily: r.every,
    weekly: 7 * r.every,
    biweekly: 14,
    weekdays: 0,
    monthly: 0,
    monthlyNth: 0,
    yearly: 0,
  }[r.pattern];
  if (stride) {
    const n = Math.min(cap, Math.floor(room / stride) + 1);
    return { n, last: day + (n - 1) * stride };
  }
  if (r.pattern === 'weekdays') {
    // `day` is a weekday; count weekdays since the Monday of its week.
    const wd = weekdayOf(day);
    const at = (k: number) => day - wd + Math.floor((wd + k) / 5) * 7 + ((wd + k) % 5);
    if (r.count !== null) return { n: r.count, last: at(r.count - 1) };
    const span = wd + room;
    const n = Math.floor(span / 7) * 5 + Math.min(span % 7, 4) - wd + 1;
    return { n, last: at(n - 1) };
  }
  const { year, month, day: dom } = parseDate(fromDayNumber(day));
  const step = r.every * (r.pattern === 'yearly' ? 12 : 1);
  const exact = r.pattern === 'monthlyNth' || dom <= 28;
  if (exact) {
    const one = (k: number) => {
      const m = year * 12 + month - 1 + k * step;
      const y = Math.floor(m / 12);
      const mo = (m % 12) + 1;
      const first = dayNumber(writeDay({ year: y, month: mo, day: 1 }));
      if (r.pattern !== 'monthlyNth') return first + dom - 1;
      const wd = weekdayOf(day);
      const nth = nthOf(day);
      const end = first + daysInMonth(y, mo) - 1;
      return nth < 0
        ? end - ((weekdayOf(end) - wd + 7) % 7)
        : first + ((wd - weekdayOf(first) + 7) % 7) + (nth - 1) * 7;
    };
    let n = cap;
    if (r.until !== null) {
      const u = parseDate(fromDayNumber(r.until));
      n = Math.floor(((u.year - year) * 12 + u.month - month) / step) + 1;
      if (one(n - 1) > r.until) n--;
    }
    return { n, last: one(n - 1) };
  }
  let n = 0;
  let last = day;
  for (let k = 0; n < cap; k++) {
    if (k > most) return null;
    const m = year * 12 + month - 1 + k * step;
    const y = Math.floor(m / 12);
    const mo = (m % 12) + 1;
    const d = dayNumber(writeDay({ year: y, month: mo, day: 1 })) + dom - 1;
    if (d - day > room) break;
    if (dom > daysInMonth(y, mo)) continue;
    n++;
    last = d;
  }
  return { n, last };
}
