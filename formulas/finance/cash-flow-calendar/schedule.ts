import { dayNumber, daysInMonth, parseDate, writeDay } from 'formulast';

export const REPEATS = {
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  semimonthly: 'Twice a month',
  monthly: 'Monthly',
  yearly: 'Yearly',
  once: 'Once',
};
export type Repeat = keyof typeof REPEATS;

const monthIndex = (date: string) => +date.slice(0, 4) * 12 + +date.slice(5, 7) - 1;

function onDay(m: number, day: number) {
  const year = Math.floor(m / 12);
  const month = m - year * 12 + 1;
  return dayNumber(writeDay({ year, month, day: Math.min(day, daysInMonth(year, month)) }));
}

/** The two days of the month a twice-monthly schedule uses. 31 means the last day. */
export function pair(date: string, monthEnd: boolean): [number, number] {
  const { year, month, day } = parseDate(date);
  if (monthEnd) return [day === daysInMonth(year, month) ? 15 : day, 31];
  return day <= 15 ? [day, day + 15] : [day - 15, day];
}

/** Scheduled day numbers from `from` to `to`, never before the anchor. */
export function occurrences(
  anchor: string,
  repeat: Repeat,
  from: number,
  to: number,
  window: [string, string],
  monthEnd: boolean,
): number[] {
  const a = dayNumber(anchor);
  const out: number[] = [];
  if (a > to) return out;
  if (repeat === 'once') return a >= from ? [a] : out;
  if (repeat === 'weekly' || repeat === 'biweekly') {
    const step = repeat === 'weekly' ? 7 : 14;
    for (let d = a + Math.max(0, Math.ceil((from - a) / step)) * step; d <= to; d += step)
      out.push(d);
    return out;
  }
  const day = parseDate(anchor).day;
  const step = repeat === 'yearly' ? 12 : 1;
  const days = repeat === 'semimonthly' ? pair(anchor, monthEnd) : [day];
  const m0 = monthIndex(anchor);
  const skip = Math.max(0, Math.floor((monthIndex(window[0]) - m0) / step) - 1);
  const last = monthIndex(window[1]) + 1;
  for (let m = m0 + skip * step; m <= last; m += step)
    for (const k of days) {
      const d = onDay(m, k);
      if (d >= a && d >= from && d <= to) out.push(d);
    }
  return out;
}

/** Moves a weekend day to the Friday before or the Monday after. */
export function weekdayShift(d: number, move: 'keep' | 'before' | 'after') {
  const w = (((d + 3) % 7) + 7) % 7;
  if (w < 5 || move === 'keep') return d;
  return move === 'before' ? d - (w - 4) : d + (7 - w);
}

/** Where a payment due on `d` lands. The first one never moves before its own date. */
export function landing(d: number, anchor: number, move: 'keep' | 'before' | 'after') {
  return weekdayShift(d, move === 'before' && d === anchor ? 'after' : move);
}
