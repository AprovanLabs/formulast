import { check, f, refuse } from 'formulast';

export const lengthUnit = f.choice({
  label: 'Length unit',
  options: { m: 'Meters', ft: 'Feet' },
  default: 'm',
});
export const inFeet = { unit: { ft: { unit: 'ft' } } };

export const SURVEY_CAUTION =
  'For checking and study. Boundary and construction surveys need a licensed surveyor and the governing standards.';
export const ROAD_CAUTION =
  'Geometry only. Public roads must meet the sight distance, speed, and safety criteria of the governing design manual.';

export const wrap = (deg: number) => {
  const a = ((deg % 360) + 360) % 360;
  return a >= 360 - 1e-10 ? 0 : a;
};

/** Degrees, minutes, and whole seconds. */
export function dms(deg: number, limit = 360): string {
  let s = Math.round(Math.abs(deg) * 3600);
  if (limit === 360) s %= 360 * 3600;
  const d = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${deg < 0 && s > 0 ? '-' : ''}${d}°${two(m)}′${two(s % 60)}″`;
}

export function quadrant(az: number): string {
  const a = wrap(az);
  if (a <= 90) return `N ${dms(a, 90)} E`;
  if (a <= 180) return `S ${dms(180 - a, 90)} E`;
  if (a < 270) return `S ${dms(a - 180, 90)} W`;
  return `N ${dms(360 - a, 90)} W`;
}

const CARDINAL: Record<string, number> = { N: 0, E: 90, S: 180, W: 270 };

/** Reads an azimuth or quadrant bearing as an azimuth in degrees. */
export function readDirection(text: string, field: string): number {
  const t = text
    .trim()
    .toUpperCase()
    .replace(/^DUE\s+/, '');
  if (Object.hasOwn(CARDINAL, t)) return CARDINAL[t];
  const bad = (): never =>
    refuse(
      `Can’t read "${text.slice(0, 40)}". Write a direction like 123°45′30″, 123.75, or N 45 30 00 E.`,
      field,
    );
  const q = /^([NS])\s*(.*?)\s*([EW])$/.exec(t);
  const body = q ? q[2] : t;
  if (
    !/^[\d.\s°º˚'′’"″”:-]+$/.test(
      body.replace(/D|M|S/g, (c, i) => (/\d\s*$/.test(body.slice(0, i)) ? ' ' : c)),
    )
  )
    bad();
  const parts = body.split(/[\s°º˚'′’"″”:DMS-]+/).filter(Boolean);
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^(\d+\.?\d*|\.\d+)$/.test(p))) bad();
  const [d, m = 0, s = 0] = parts.map(Number);
  check(m < 60 && s < 60, 'Minutes and seconds must be below 60.', field);
  const v = d + m / 60 + s / 3600;
  if (!q) {
    check(v <= 360, 'An azimuth runs from 0° to 360°.', field);
    return wrap(v);
  }
  check(v <= 90, 'A quadrant bearing runs from 0° to 90°.', field);
  const key = q[1] + q[3];
  return wrap(key === 'NE' ? v : key === 'SE' ? 180 - v : key === 'SW' ? 180 + v : 360 - v);
}

/** Station notation: 1+234.56 in meters, 12+34.56 in feet. */
export function station(x: number, unit: 'm' | 'ft'): string {
  const size = unit === 'm' ? 1000 : 100;
  const cents = Math.round(Math.abs(x) * 100);
  const whole = Math.floor(cents / (size * 100));
  const rest = ((cents - whole * size * 100) / 100).toFixed(2).padStart(unit === 'm' ? 6 : 5, '0');
  return `${x < 0 && cents > 0 ? '-' : ''}${whole}+${rest}`;
}

/** Evenly spaced stations strictly between two ends, plus both ends. */
export function stations(from: number, to: number, every: number, field: string): number[] {
  const first = Math.floor(from / every + 1e-9) + 1;
  const count = Math.ceil((to - from) / every);
  check(count <= 190, 'That interval gives too many stations. Use a wider interval.', field);
  const list = [from];
  for (let i = first; i * every < to - 1e-6; i++) list.push(i * every);
  list.push(to);
  return list;
}
