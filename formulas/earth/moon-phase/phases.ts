import { radians } from 'formulast';

// Meeus, Astronomical Algorithms, ch. 49. Terms below about 0.0002 day are dropped.
// [M′, M, F, power of E, new moon, full moon, quarters]
const TERMS: number[][] = [
  [1, 0, 0, 0, -0.4072, -0.40614, -0.62801],
  [0, 1, 0, 1, 0.17241, 0.17302, 0.17172],
  [2, 0, 0, 0, 0.01608, 0.01614, 0.00862],
  [0, 0, 2, 0, 0.01039, 0.01043, 0.00804],
  [1, -1, 0, 1, 0.00739, 0.00734, 0.00454],
  [1, 1, 0, 1, -0.00514, -0.00515, -0.01183],
  [0, 2, 0, 2, 0.00208, 0.00209, 0.00204],
  [1, 0, -2, 0, -0.00111, -0.00111, -0.0018],
  [1, 0, 2, 0, -0.00057, -0.00057, -0.0007],
  [2, 1, 0, 1, 0.00056, 0.00056, 0.00027],
  [3, 0, 0, 0, -0.00042, -0.00042, -0.0004],
  [0, 1, 2, 1, 0.00042, 0.00042, 0.00032],
  [0, 1, -2, 1, 0.00038, 0.00038, 0.00032],
  [2, -1, 0, 1, -0.00024, -0.00024, -0.00034],
  [1, 2, 0, 2, 0, 0, -0.00028],
];
const EXTRA = [
  [299.77, 0.107408, 0.000325],
  [251.88, 0.016321, 0.000165],
  [251.83, 26.651886, 0.000164],
  [349.42, 36.412478, 0.000126],
  [84.66, 18.206239, 0.00011],
];
export const SYNODIC = 29.530588861;
const sin = (d: number) => Math.sin(radians(d));
const cos = (d: number) => Math.cos(radians(d));

/** Approximate TT − UT in days. */
const deltaT = (jd: number) => {
  const y = 2000 + (jd - 2451545) / 365.25;
  return (y < 2000 ? 64 + (y - 2000) * 0.66 : 64 + (y - 2000) * 0.4) / 86400;
};

export const lunation = (jd: number) => (jd - 2451550.09766) / SYNODIC;

/** Julian date (UT) of quarter `q` counted from the new moon of January 2000. */
export function phaseTime(q: number) {
  const k = q / 4;
  const kind = ((q % 4) + 4) % 4;
  const t = k / 1236.85;
  let jd = 2451550.09766 + SYNODIC * k + 0.00015437 * t * t;
  const E = 1 - 0.002516 * t;
  const M = 2.5534 + 29.1053567 * k;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * t * t;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * t * t;
  const col = kind === 0 ? 4 : kind === 2 ? 5 : 6;
  for (const r of TERMS) jd += r[col] * E ** r[3] * sin(r[0] * Mp + r[1] * M + r[2] * F);
  jd -= 0.00017 * sin(124.7746 - 1.56375588 * k);
  for (const [a, b, c] of EXTRA) jd += c * sin(a + b * k);
  if (kind % 2) jd += (kind === 1 ? 1 : -1) * (0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp));
  return jd - deltaT(jd);
}

/** Illuminated fraction of the disk, Meeus ch. 48. */
export function illumination(jd: number) {
  const t = (jd - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * t;
  const M = 357.5291092 + 35999.0502909 * t;
  const Mp = 134.9633964 + 477198.8675055 * t;
  const i =
    180 -
    D -
    6.289 * sin(Mp) +
    2.1 * sin(M) -
    1.274 * sin(2 * D - Mp) -
    0.658 * sin(2 * D) -
    0.214 * sin(2 * Mp) -
    0.11 * sin(D);
  return (1 + cos(i)) / 2;
}
