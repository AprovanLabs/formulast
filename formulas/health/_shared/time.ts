import { check, f, refuse } from 'formulast';

export const KM_PER_MILE = 1.609344;

const two = (n: number) => String(n).padStart(2, '0');

/** Seconds as h:mm:ss or m:ss. */
export function clock(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Reads h:mm:ss, m:ss, or plain minutes as seconds. */
export function readTime(text: string, field: string, what: string) {
  const t = text.trim();
  const m = /^(?:(\d{1,3}):)?(\d{1,4}):([0-5]?\d(?:\.\d+)?)$/.exec(t);
  let s: number;
  if (m) {
    const min = Number(m[2]);
    if (m[1] !== undefined && min > 59) refuse(`Write ${what} as h:mm:ss or mm:ss.`, field);
    s = Number(m[1] ?? 0) * 3600 + min * 60 + Number(m[3]);
  } else if (/^\d{1,4}(\.\d+)?$/.test(t)) s = Number(t) * 60;
  else refuse(`Write ${what} as h:mm:ss or mm:ss, such as 25:30.`, field);
  check(s > 0, `Enter ${what} longer than zero.`, field);
  return s;
}

export const RACES = {
  mile: ['1 mile', KM_PER_MILE],
  k5: ['5K', 5],
  k10: ['10K', 10],
  k15: ['15K', 15],
  half: ['Half marathon', 21.0975],
  marathon: ['Marathon', 42.195],
} as const;

export const raceField = (label: string, def: keyof typeof RACES) =>
  f.choice({
    label,
    default: def as keyof typeof RACES | 'custom',
    options: {
      mile: '1 mile',
      k5: '5K',
      k10: '10K',
      k15: '15K',
      half: 'Half marathon',
      marathon: 'Marathon',
      custom: 'Other distance',
    },
  });

export function raceKm(
  race: keyof typeof RACES | 'custom',
  custom: number | null,
  kmPerUnit: number,
  field: string,
) {
  if (race !== 'custom') return RACES[race][1];
  check(custom !== null, 'Enter the distance.', field);
  return custom * kmPerUnit;
}

/** Kilometers, or miles when `units` says so. */
export const length = { unit: 'km', follows: { units: { mi: { unit: 'mi' } } } };
