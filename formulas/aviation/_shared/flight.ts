import { check, degrees, f, radians } from 'formulast';

export const G = 9.80665;
/** Meters per second in one knot. */
export const KNOT = 1852 / 3600;
export const FOOT = 0.3048;
/** Feet in one nautical mile. */
export const NM_FT = 1852 / FOOT;

export const FORMULARY = {
  title: 'Ed Williams, Aviation Formulary',
  url: 'https://www.edwilliams.org/avform147.htm',
};
export const PHAK = {
  title: 'FAA, Pilot’s Handbook of Aeronautical Knowledge (FAA-H-8083-25)',
  url: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak',
};
export const PLANNING =
  'For study and rough planning. Before flying, use your aircraft’s approved flight manual, current charts, and an official weather briefing.';

export const bearingIn = (label: string, help?: string) =>
  f.number({ label, unit: '°', min: 0, max: 360, help });

/** Drops rounding dust from trigonometry. */
export const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);

/** A compass direction in [0, 360). */
export function compass(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  return d > 360 - 1e-9 ? 0 : clean(d);
}

/** A turn in (-180, 180], positive to the right. */
export function turn(deg: number): number {
  const d = compass(deg);
  return d > 180 ? d - 360 : d;
}

export const side = (deg: number) => (deg > 0 ? 'Right' : deg < 0 ? 'Left' : 'Neither');

/** Heading offset and ground speed that hold a course through a wind blowing from `from`. */
export function holdCourse(course: number, tas: number, from: number, wind: number) {
  const a = radians(from - course);
  const across = (wind * Math.sin(a)) / tas;
  check(
    Math.abs(across) <= 1,
    'The crosswind is stronger than the airspeed, so this course can’t be held.',
    'windSpeed',
  );
  const ground = tas * Math.sqrt(1 - across * across) - wind * Math.cos(a);
  check(ground > 1e-9, 'The headwind cancels all forward progress on this course.', 'windSpeed');
  const offset = clean(degrees(Math.asin(across)));
  return { offset, heading: compass(course + offset), ground };
}

/** "2 h 05 min" */
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

/** The value of an input that a `when` branch needs. */
export function need<T>(v: T | null, field: string, what: string): T {
  check(v !== null, `Enter ${what}.`, field);
  return v;
}
