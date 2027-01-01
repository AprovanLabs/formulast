import { check, DAY, fromDayNumber, MONTHS, WEEKDAYS, writeTime } from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';

/** One line of text with runs of white space collapsed. */
export const tidy = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();

/** The key under which two spellings of a name match. */
export const nameKey = (t: string) => tidy(t).toLowerCase();

/** "Tue Mar 9". */
export function dayLabel(seconds: number): string {
  const d = Math.floor(seconds / DAY);
  const date = fromDayNumber(d);
  return `${WEEKDAYS[weekdayOf(d)].slice(0, 3)} ${MONTHS[+date.slice(5, 7) - 1].slice(0, 3)} ${+date.slice(8)}`;
}

/** "Tue Mar 9, 09:00–10:30", naming the second day when the span crosses midnight. */
export function spanLabel(a: number, b: number): string {
  const same = Math.floor(a / DAY) === Math.floor(b / DAY);
  return `${dayLabel(a)}, ${writeTime(a)}–${same ? '' : `${dayLabel(b)}, `}${writeTime(b)}`;
}

export function inYears(text: string, field: string) {
  const y = +text.slice(0, 4);
  check(y >= 1900 && y <= 2200, 'Use dates from 1900 to 2200.', field);
}

/** Whole seconds, so that sums stay exact. */
export const whole = (s: number) => Math.round(s);
