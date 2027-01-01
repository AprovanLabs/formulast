import { check, f, refuse } from 'formulast';

export const KG_PER_LB = 0.45359237;
export const KM_PER_MI = 1.609344;

export const systemField = () =>
  f.choice({
    label: 'Units',
    default: 'metric',
    options: { metric: 'Metric', imperial: 'Imperial' },
  });

/** Unit that switches with a `units` input. */
export const per = (metric: string, imperial: string) => ({
  unit: metric,
  follows: { units: { imperial: { unit: imperial } } },
});

export const sexChoice = () =>
  f.choice({
    label: 'Sex used by the equation',
    options: { female: 'Female', male: 'Male' },
    help: 'The published guidance differs for women and men.',
  });

export const massField = (label = 'Body weight') =>
  f.number({ label, ...per('kg', 'lb'), min: 30, max: 660 });

export const statureField = () =>
  f.number({ label: 'Height', ...per('cm', 'in'), min: 47, max: 250 });

export function toKg(w: number, units: string, field = 'weight') {
  const kg = units === 'metric' ? w : w * KG_PER_LB;
  check(
    kg >= 30 && kg <= 300,
    units === 'metric'
      ? 'Enter a body weight from 30 to 300 kg.'
      : 'Enter a body weight from 67 to 660 lb.',
    field,
  );
  return kg;
}

export function toCm(h: number, units: string, field = 'height') {
  const cm = units === 'metric' ? h : h * 2.54;
  check(
    cm >= 120 && cm <= 250,
    units === 'metric'
      ? 'Enter a height from 120 to 250 cm.'
      : 'Enter a height from 48 to 98 inches.',
    field,
  );
  return cm;
}

export const fromKg = (kg: number, units: string) => (units === 'metric' ? kg : kg / KG_PER_LB);

const two = (n: number) => String(n).padStart(2, '0');

/** Seconds as h:mm:ss, or m:ss under an hour. */
export function hms(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Seconds as m:ss.s. */
export function tenths(seconds: number) {
  const t = Math.round(seconds * 10);
  return `${Math.floor(t / 600)}:${two(Math.floor((t % 600) / 10))}.${t % 10}`;
}

/** Reads h:mm:ss or m:ss. A bare number counts in `bare` seconds. */
export function readSplit(text: string, field: string, bare = 60, zero = false) {
  const t = text.trim();
  const m = /^(?:(\d{1,3}):)?(\d{1,4}):([0-5]?\d(?:\.\d{1,3})?)$/.exec(t);
  let s = 0;
  if (m && (m[1] === undefined || +m[2] < 60)) s = +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3];
  else if (/^\d{1,5}(\.\d{1,3})?$/.test(t)) s = +t * bare;
  else refuse('Write the time as m:ss or h:mm:ss, such as 2:05.', field);
  check(zero || s > 0, 'Enter a time longer than zero.', field);
  return s;
}
