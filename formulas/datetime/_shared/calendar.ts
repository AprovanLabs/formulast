import {
  addMonths,
  check,
  dayNumber,
  daysInMonth,
  f,
  MONTHS,
  parseDate,
  plural,
  WEEKDAYS,
  writeDay,
} from 'formulast';

/** Adds months, refusing results outside years 1 to 9999. */
export function shiftMonths(date: string, n: number, field?: string) {
  const { year, month } = parseDate(date);
  const y = Math.floor((year * 12 + month - 1 + n) / 12);
  check(y >= 1 && y <= 9999, 'That lands outside the supported years 1 to 9999.', field);
  return addMonths(date, n);
}

/** Whole calendar months from a to b (a ≤ b), then leftover days. */
export function span(a: string, b: string) {
  const x = parseDate(a);
  const y = parseDate(b);
  let months = (y.year - x.year) * 12 + y.month - x.month;
  const end = dayNumber(b);
  if (dayNumber(addMonths(a, months)) > end) months--;
  return { months, days: end - dayNumber(addMonths(a, months)) };
}

export function spanText(months: number, days: number) {
  const parts: [number, string][] = [
    [Math.floor(months / 12), 'year'],
    [months % 12, 'month'],
    [days, 'day'],
  ];
  const out = parts.filter(([n]) => n > 0).map(([n, w]) => plural(n, w));
  return out.length ? out.join(', ') : '0 days';
}

export const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

const named = <K extends string>(keys: readonly K[], names: string[]) => {
  const out = {} as Record<K, string>;
  keys.forEach((k, i) => {
    out[k] = names[i];
  });
  return out;
};

export const weekdayField = (label: string) =>
  f.choice({ label, options: named(WEEKDAY_KEYS, WEEKDAYS) });
export const monthField = (label: string, def?: (typeof MONTH_KEYS)[number]) =>
  f.choice({ label, options: named(MONTH_KEYS, MONTHS), default: def });

export const ymd = (year: number, month: number, day: number) => writeDay({ year, month, day });

/** Day number of the nth weekday (0 = Monday) in a month; n = -1 is the last. Null if absent. */
export function nthWeekday(year: number, month: number, wd: number, n: number): number | null {
  const first = dayNumber(ymd(year, month, 1));
  const len = daysInMonth(year, month);
  const dow = (d: number) => (((d + 3) % 7) + 7) % 7;
  if (n < 0) {
    const last = first + len - 1;
    return last - ((dow(last) - wd + 7) % 7);
  }
  const d = first + ((wd - dow(first) + 7) % 7) + (n - 1) * 7;
  return d < first + len ? d : null;
}

export const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1 };
export const nthField = (label: string, def?: keyof typeof NTH) =>
  f.choice({
    label,
    default: def,
    options: {
      first: 'First',
      second: 'Second',
      third: 'Third',
      fourth: 'Fourth',
      fifth: 'Fifth',
      last: 'Last',
    },
  });
