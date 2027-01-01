import { check, f, formatNumber, refuse, round } from 'formulast';

/** Sensor width and height in mm. */
export const SENSORS: Record<string, [string, number, number]> = {
  fullFrame: ['Full frame (36 × 24 mm)', 36, 24],
  apsc: ['APS-C, Nikon/Sony/Fujifilm (23.5 × 15.6)', 23.5, 15.6],
  apscCanon: ['APS-C, Canon (22.3 × 14.9)', 22.3, 14.9],
  mft: ['Micro Four Thirds (17.3 × 13)', 17.3, 13],
  oneInch: ['1-inch (13.2 × 8.8)', 13.2, 8.8],
  medium: ['Medium format (43.8 × 32.9)', 43.8, 32.9],
  super35: ['Super 35 film (24.89 × 18.66)', 24.89, 18.66],
  phone: ['Phone, 1/2.55-inch (5.76 × 4.29)', 5.76, 4.29],
};
export const FF_DIAGONAL = Math.hypot(36, 24);

export const sensorFields = () => ({
  sensor: f.choice({
    label: 'Sensor size',
    default: 'fullFrame',
    options: {
      ...Object.fromEntries(Object.entries(SENSORS).map(([k, s]) => [k, s[0]])),
      custom: 'Custom size',
    } as Record<string, string>,
  }),
  sensorWidth: f.optional(
    f.number({
      label: 'Custom sensor width',
      unit: 'mm',
      min: 1,
      max: 300,
      when: { sensor: 'custom' },
    }),
  ),
  sensorHeight: f.optional(
    f.number({
      label: 'Custom sensor height',
      unit: 'mm',
      min: 1,
      max: 300,
      when: { sensor: 'custom' },
    }),
  ),
});

export function sensorSize(i: {
  sensor: string;
  sensorWidth: number | null;
  sensorHeight: number | null;
}) {
  if (i.sensor !== 'custom') {
    const [, w, h] = SENSORS[i.sensor];
    return { w, h, d: Math.hypot(w, h) };
  }
  check(
    i.sensorWidth !== null && i.sensorHeight !== null,
    'Enter the custom sensor width and height.',
    i.sensorWidth === null ? 'sensorWidth' : 'sensorHeight',
  );
  return { w: i.sensorWidth, h: i.sensorHeight, d: Math.hypot(i.sensorWidth, i.sensorHeight) };
}

export const distanceUnit = () =>
  f.choice({ label: 'Distance unit', default: 'm', options: { m: 'Meters', ft: 'Feet' } });
/** Meters, or feet when `unit` says so. */
export const dist = { unit: 'm', follows: { unit: { ft: { unit: 'ft' } } } };
export const MM_PER: Record<string, number> = { m: 1000, ft: 304.8 };

/** Reads "1/250", "0.5", "2s", or "30\"" as seconds. */
export function readShutter(text: string, field: string) {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/\s*(s|sec|secs|seconds?|"|″)$/, '');
  const m = /^(\d*\.?\d+)\s*(?:\/\s*(\d*\.?\d+))?$/.exec(t);
  const v = m ? (m[2] === undefined ? +m[1] : +m[1] / +m[2]) : NaN;
  if (!(v >= 1 / 100000 && v <= 3600)) refuse('Enter a shutter speed such as 1/250 or 2.', field);
  return v;
}

/** Seconds as a shutter speed or a longer duration. */
export function shutter(s: number) {
  if (s < 0.3) return `1/${formatNumber(round(1 / s, 1 / s < 10 ? 1 : 0))} s`;
  if (s < 60) return `${round(s, s < 10 ? 2 : 1)} s`;
  return duration(s);
}

export function duration(s: number) {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor(t / 60) % 60;
  const sec = t % 60;
  const out = [h && `${formatNumber(h)} h`, m && `${m} min`, sec && !h && `${sec} s`].filter(
    Boolean,
  );
  return out.join(' ') || '0 s';
}

/** Nominal full-stop apertures and their exact values. */
export const STOPS: [number, number][] = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22, 32].map((n, i) => [
  n,
  2 ** ((i + 1) / 2),
]);

/** Snaps a marked aperture to its exact stop when it is a standard marking. */
export function exactAperture(n: number) {
  const hit = STOPS.find(([nom]) => nom === n);
  return hit ? hit[1] : n;
}
