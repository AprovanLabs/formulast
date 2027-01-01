// ASHRAE Handbook—Fundamentals, chapter 1. Temperatures in °C, pressures in Pa,
// humidity ratio in kg of water per kg of dry air.

const EPS = 0.621945;
export const T_MIN = -40;
export const T_MAX = 60;
export const FLOOR = -100;

/** Hyland–Wexler saturation pressure, over ice up to the triple point and over water above. */
export function pws(t: number): number {
  const T = t + 273.15;
  return Math.exp(
    t <= 0.01
      ? -5674.5359 / T +
          6.3925247 +
          T * (-9.677843e-3 + T * (6.2215701e-7 + T * (2.0747825e-9 - T * 9.484024e-13))) +
          4.1635019 * Math.log(T)
      : -5800.2206 / T +
          1.3914993 +
          T * (-0.048640239 + T * (4.1764768e-5 - T * 1.4452093e-8)) +
          6.5459673 * Math.log(T),
  );
}

export const ratioOf = (pw: number, p: number) => (EPS * pw) / (p - pw);
export const vaporOf = (w: number, p: number) => (p * w) / (EPS + w);
export const satRatio = (t: number, p: number) => ratioOf(pws(t), p);
export const pressureAt = (z: number) => 101325 * (1 - 2.25577e-5 * z) ** 5.2559;

export const toF = (c: number) => c * 1.8 + 32;
export const toC = (f: number) => (f - 32) / 1.8;

/** kJ/kg from 0 °C, or Btu/lb from 0 °F. */
export const enthalpy = (t: number, w: number, us: boolean) =>
  us ? 0.24 * toF(t) + w * (1061 + 0.444 * toF(t)) : 1.006 * t + w * (2501 + 1.86 * t);

export const tempOf = (h: number, w: number, us: boolean) =>
  us ? toC((h - 1061 * w) / (0.24 + 0.444 * w)) : (h - 2501 * w) / (1.006 + 1.86 * w);

/** m³/kg or ft³/lb of dry air. */
export const volume = (t: number, w: number, p: number, us: boolean) =>
  us
    ? (53.35 * (toF(t) + 459.67) * (1 + 1.607858 * w)) / ((144 * p) / PSI)
    : (287.042 * (t + 273.15) * (1 + 1.607858 * w)) / p;
export const PSI = 6894.757293168;

/** Humidity ratio from the wet-bulb temperature; negative when impossible. */
export function ratioFromWet(t: number, tw: number, p: number, us: boolean): number {
  const ws = satRatio(tw, p);
  if (us) {
    const a = toF(t);
    const b = toF(tw);
    return b >= 32
      ? ((1093 - 0.556 * b) * ws - 0.24 * (a - b)) / (1093 + 0.444 * a - b)
      : ((1220 - 0.04 * b) * ws - 0.24 * (a - b)) / (1220 + 0.444 * a - 0.48 * b);
  }
  return tw >= 0
    ? ((2501 - 2.326 * tw) * ws - 1.006 * (t - tw)) / (2501 + 1.86 * t - 4.186 * tw)
    : ((2830 - 0.24 * tw) * ws - 1.006 * (t - tw)) / (2830 + 1.86 * t - 2.1 * tw);
}

/** Root of a rising function on [lo, hi], by safeguarded secant steps. */
function root(g: (x: number) => number, lo: number, hi: number): number {
  let a = g(lo);
  let b = g(hi);
  if (a >= 0) return lo;
  if (b <= 0) return hi;
  let side = 0;
  for (let i = 0; i < 60 && hi - lo > 1e-9; i++) {
    let x = (lo * b - hi * a) / (b - a);
    if (!(x > lo && x < hi) || i % 8 === 7) x = (lo + hi) / 2;
    const c = g(x);
    if (c === 0) return x;
    if (c < 0) {
      lo = x;
      a = c;
      if (side < 0) b /= 2;
      side = -1;
    } else {
      hi = x;
      b = c;
      if (side > 0) a /= 2;
      side = 1;
    }
  }
  return (lo + hi) / 2;
}

/** Dew point, or frost point below freezing; null under −100 °C. */
export function dewOf(w: number, p: number, t: number): number | null {
  const l = Math.log(vaporOf(w, p));
  if (l < Math.log(pws(FLOOR))) return null;
  return root((x) => Math.log(pws(x)) - l, FLOOR, t);
}

export function wetOf(t: number, w: number, p: number, us: boolean, dew: number | null): number {
  const g = (x: number) => ratioFromWet(t, x, p, us) - w;
  const lo = Math.max(FLOOR, (dew ?? FLOOR) - 1);
  if (lo < 0 && t >= 0) {
    // The ice and water equations overlap slightly at 0 °C; the colder root wins.
    const below = -1e-9;
    if (g(below) >= 0) return root(g, lo, below);
    if (g(0) >= 0) return 0;
    return root(g, 0, t);
  }
  return root(g, lo, t);
}

export interface State {
  t: number;
  w: number;
  rh: number;
  h: number;
  v: number;
  wet: number;
  dew: number | null;
}

export function stateOf(t: number, w: number, p: number, us: boolean): State {
  const dew = dewOf(w, p, t);
  return {
    t,
    w,
    rh: Math.min(1, vaporOf(w, p) / pws(t)),
    h: enthalpy(t, w, us),
    v: volume(t, w, p, us),
    wet: wetOf(t, w, p, us, dew),
    dew,
  };
}

/** Conversions between the caller's units and the internal ones. */
export function scale(us: boolean) {
  return {
    us,
    tIn: (x: number) => (us ? toC(x) : x),
    tOut: (x: number) => (us ? toF(x) : x),
    /** g/kg or grains/lb per kg/kg. */
    w: us ? 7000 : 1000,
    /** Pa per kPa or psia. */
    p: us ? PSI : 1000,
    z: us ? 0.3048 : 1,
  };
}
