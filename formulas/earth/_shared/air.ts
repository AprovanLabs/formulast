export const P0 = 101325;
export const T0 = 288.15;
export const RHO0 = 1.225;
export const R_AIR = 287.05287;
export const G0 = 9.80665;
export const LAPSE = 0.0065;
const N = G0 / (R_AIR * LAPSE);

export const ISA = { title: 'U.S. Standard Atmosphere, 1976 (NOAA, NASA, USAF)' };

// Base geopotential height (m), base temperature (K), lapse rate (K/m).
const LAYERS = [
  [0, 288.15, -0.0065],
  [11000, 216.65, 0],
  [20000, 216.65, 0.001],
  [32000, 228.65, 0.0028],
  [47000, 270.65, 0],
];

function step(p: number, t: number, lapse: number, dh: number) {
  return lapse === 0
    ? p * Math.exp((-G0 * dh) / (R_AIR * t))
    : p * ((t + lapse * dh) / t) ** (-G0 / (R_AIR * lapse));
}

/** Standard temperature (K) and pressure (Pa) up to 51 km. */
export function standard(h: number) {
  let p = P0;
  for (let i = 0; i < LAYERS.length; i++) {
    const [base, t, lapse] = LAYERS[i];
    const top = LAYERS[i + 1]?.[0] ?? Infinity;
    if (h <= top) return { t: t + lapse * (h - base), p: step(p, t, lapse, h - base) };
    p = step(p, t, lapse, top - base);
  }
  return { t: T0, p: P0 };
}

/** Troposphere only. */
export const pressureAt = (h: number, p0 = P0) => p0 * (1 - (LAPSE * h) / T0) ** N;
export const pressureAltitude = (p: number) => (T0 / LAPSE) * (1 - (p / P0) ** (1 / N));
export const densityAltitude = (rho: number) => (T0 / LAPSE) * (1 - (rho / RHO0) ** (1 / (N - 1)));
