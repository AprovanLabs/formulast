import { check, dayNumber, f, fromDayNumber, WEEKDAYS } from 'formulast';

export const pad = (n: number) => String(n).padStart(2, '0');

/** Minutes after midnight from "14:30", "2:30 pm", or "9am". */
export function readClock(text: string, field?: string): number {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?$/i.exec(text.trim());
  const bad = 'Write the time like 14:30 or 2:30 pm.';
  check(m, bad, field);
  let h = +m[1];
  const min = +(m[2] ?? 0);
  check(min < 60, bad, field);
  if (m[3]) {
    check(h >= 1 && h <= 12, bad, field);
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else check(h < 24, bad, field);
  return h * 60 + min;
}

export const clock24 = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const clock12 = (min: number) => {
  const h = Math.floor(min / 60);
  return `${h % 12 || 12}:${pad(min % 60)} ${h < 12 ? 'AM' : 'PM'}`;
};

export const FIRST_DAY = dayNumber('0001-01-01');
export const LAST_DAY = dayNumber('9999-12-31');

/** A date from a day number, refusing anything outside years 1 to 9999. */
export function dateOf(n: number, field?: string) {
  check(
    n >= FIRST_DAY && n <= LAST_DAY,
    'That lands outside the supported years 1 to 9999.',
    field,
  );
  return fromDayNumber(n);
}

export const dow = (n: number) => (((n + 3) % 7) + 7) % 7;
export const dayName = (n: number) => WEEKDAYS[dow(n)];

/** Splits minutes since 1970 into a day number and minute of day. */
export function split(minutes: number) {
  const day = Math.floor(minutes / 1440);
  return { day, minute: minutes - day * 1440 };
}

const ZONES: [number, string][] = [
  [-720, 'Baker Island'],
  [-660, 'Pago Pago'],
  [-600, 'Honolulu'],
  [-570, 'Marquesas'],
  [-540, 'Anchorage'],
  [-480, 'Los Angeles'],
  [-420, 'Denver'],
  [-360, 'Chicago, Mexico City'],
  [-300, 'New York, Bogotá'],
  [-240, 'Halifax, Caracas'],
  [-210, 'Newfoundland'],
  [-180, 'São Paulo, Buenos Aires'],
  [-120, 'South Georgia'],
  [-60, 'Azores'],
  [0, 'London, Accra'],
  [60, 'Paris, Lagos'],
  [120, 'Cairo, Johannesburg'],
  [180, 'Moscow, Nairobi'],
  [210, 'Tehran'],
  [240, 'Dubai'],
  [270, 'Kabul'],
  [300, 'Karachi'],
  [330, 'India'],
  [345, 'Kathmandu'],
  [360, 'Dhaka'],
  [390, 'Yangon'],
  [420, 'Bangkok, Jakarta'],
  [480, 'Beijing, Singapore'],
  [525, 'Eucla'],
  [540, 'Tokyo, Seoul'],
  [570, 'Darwin'],
  [600, 'Sydney, Brisbane'],
  [630, 'Lord Howe'],
  [660, 'Nouméa'],
  [720, 'Auckland, Fiji'],
  [765, 'Chatham Islands'],
  [780, 'Tonga, Samoa'],
  [840, 'Kiritimati'],
];

function offsetText(min: number) {
  if (min === 0) return 'UTC';
  const a = Math.abs(min);
  return `UTC${min < 0 ? '-' : '+'}${clock24(a)}`;
}

const OFFSETS: Record<string, string> = {};
for (const [m, place] of ZONES) OFFSETS[offsetText(m)] = `${offsetText(m)} · ${place}`;

export const offsetField = (label: string, def?: string, hint = true) =>
  f.choice<string>({
    label,
    options: OFFSETS,
    default: def,
    help: hint
      ? 'Cities are shown at standard time. Add an hour during daylight saving.'
      : undefined,
  });

export function offsetMinutes(key: string) {
  if (key === 'UTC') return 0;
  const m = +key.slice(4, 6) * 60 + +key.slice(7, 9);
  return key[3] === '-' ? -m : m;
}
