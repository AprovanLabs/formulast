// Calendar arithmetic on `YYYY-MM-DD` text, without `Date` or time zones.

export interface Day {
  year: number;
  month: number;
  day: number;
}

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInMonth = (y: number, m: number) =>
  m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Reads a date from year 1 to 9999, or returns null. */
export function readDay(text: string): Day | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [year, month, day] = [+m[1], +m[2], +m[3]];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export const writeDay = ({ year, month, day }: Day) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

function must(text: string): Day {
  const d = readDay(text);
  if (!d) throw new Error(`Not a date: ${text}`);
  return d;
}

/** Days since 1970-01-01. */
export function dayNumber(text: string): number {
  const { year, month, day } = must(text);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromDayNumber(n: number): string {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return writeDay({ year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day });
}

export const addDays = (text: string, n: number) => fromDayNumber(dayNumber(text) + n);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

/** Moves by whole months, keeping to the last day of a shorter month. */
export function addMonths(text: string, n: number): string {
  const { year, month, day } = must(text);
  const total = year * 12 + month - 1 + n;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return writeDay({ year: y, month: m, day: Math.min(day, daysInMonth(y, m)) });
}

/** 0 for Monday through 6 for Sunday. */
export const weekday = (text: string) => (((dayNumber(text) + 3) % 7) + 7) % 7;
export const dayOfYear = (text: string) => daysBetween(`${text.slice(0, 4)}-01-01`, text) + 1;
export const parseDate = must;
