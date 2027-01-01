// IAPWS-IF97 region 4: the saturation line of water, 273.15 K to 647.096 K.
const N = [
  0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.1202082470247e5,
  -0.32325550322333e7, 0.1491510861353e2, -0.48232657361591e4, 0.40511340542057e6,
  -0.23855557567849, 0.65017534844798e3,
];

/** Saturation pressure in MPa at T kelvin. */
export function psat(T: number): number {
  const t = T + N[8] / (T - N[9]);
  const A = t * t + N[0] * t + N[1];
  const B = N[2] * t * t + N[3] * t + N[4];
  const C = N[5] * t * t + N[6] * t + N[7];
  return ((2 * C) / (-B + Math.sqrt(B * B - 4 * A * C))) ** 4;
}

/** Saturation temperature in kelvin at P MPa. */
export function tsat(P: number): number {
  const b = P ** 0.25;
  const E = b * b + N[2] * b + N[5];
  const F = N[0] * b * b + N[3] * b + N[6];
  const G = N[1] * b * b + N[4] * b + N[7];
  const D = (2 * G) / (-F - Math.sqrt(F * F - 4 * E * G));
  return (N[9] + D - Math.sqrt((N[9] + D) ** 2 - 4 * (N[8] + N[9] * D))) / 2;
}

export const IF97_SOURCE = {
  title: 'IAPWS R7-97(2012), Revised release on the IAPWS Industrial Formulation 1997',
  url: 'https://iapws.org/technical-guidance/release/IF97-Rev',
};
