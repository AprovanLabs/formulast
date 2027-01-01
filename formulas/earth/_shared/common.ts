import { check, dayNumber, f, parseDate } from 'formulast';

export const toF = (c: number) => c * 1.8 + 32;
export const toC = (x: number) => (x - 32) / 1.8;

export const tempUnits = () =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: 'Metric (°C)', us: 'US (°F)' },
  });

/** Saturation vapor pressure over water in hPa (Magnus form, WMO-No. 8, after Sonntag 1990). */
export const vaporPressure = (c: number) => 6.112 * Math.exp((17.62 * c) / (243.12 + c));
export const dewPoint = (c: number, rh: number) => {
  const g = Math.log(rh / 100) + (17.62 * c) / (243.12 + c);
  return (243.12 * g) / (17.62 - g);
};

export const latitude = () =>
  f.number({
    label: 'Latitude',
    unit: '°',
    min: -90,
    max: 90,
    help: 'North is positive, south negative.',
  });
export const longitude = () =>
  f.number({
    label: 'Longitude',
    unit: '°',
    min: -180,
    max: 180,
    help: 'East is positive, west negative.',
  });
export const utcOffset = () =>
  f.number({
    label: 'UTC offset',
    unit: 'h',
    min: -12,
    max: 14,
    step: 0.5,
    default: 0,
    help: 'Include daylight saving, such as −5 for Chicago in summer.',
  });

/** Julian date at 0h UTC of a date within the supported span. */
export function julian(date: string) {
  const { year } = parseDate(date);
  check(year >= 1900 && year <= 2100, 'Choose a date from 1900 to 2100.', 'date');
  return dayNumber(date) + 2440587.5;
}

/** Minutes after midnight from "HH:MM". */
export function readClock(text: string, field = 'time') {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  check(m, 'Enter a 24-hour time such as 14:30.', field);
  return Number(m[1]) * 60 + Number(m[2]);
}

const pad = (n: number) => String(n).padStart(2, '0');
export function clock(minutes: number) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
export function span(minutes: number) {
  const m = Math.round(minutes);
  return `${Math.floor(m / 60)} h ${pad(m % 60)} min`;
}

const POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];
export const compass = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
