import { clamp, degrees, radians } from 'formulast';
import {
  type M3,
  map3,
  times,
  toEncoded,
  toLinear,
  type V3,
  wrapHue,
} from '../_shared/media-expansion';

// Matrices and white points from the CSS Color 4 sample conversion code.
const RGB_XYZ: M3 = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_RGB: M3 = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const D65_D50: M3 = [
  [1.0479297925449969, 0.022946870601609652, -0.05019226628920524],
  [0.02962780877005599, 0.9904344267538799, -0.017073799063418826],
  [-0.009243040646204504, 0.015055191490298152, 0.7518742814281371],
];
const D50_D65: M3 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const WHITE: Record<'d65' | 'd50', V3> = {
  d65: [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329],
  d50: [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585],
};
const EPS = 216 / 24389;
const KAPPA = 24389 / 27;

export type White = 'd65' | 'd50';

export function rgbToLab(rgb: V3, white: White): V3 {
  let xyz = times(RGB_XYZ, map3(rgb, toLinear));
  if (white === 'd50') xyz = times(D65_D50, xyz);
  const [x, y, z] = map3(xyz, (v, i) => {
    const t = v / WHITE[white][i];
    return t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116;
  });
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** sRGB for display, clipped per channel when the color lies outside it. */
export function labToRgb([L, a, b]: V3, white: White) {
  const fy = (L + 16) / 116;
  const inv = (v: number) => (v ** 3 > EPS ? v ** 3 : (116 * v - 16) / KAPPA);
  let xyz = map3(
    [inv(fy + a / 500), L > KAPPA * EPS ? fy ** 3 : L / KAPPA, inv(fy - b / 200)],
    (v, i) => v * WHITE[white][i],
  );
  if (white === 'd50') xyz = times(D50_D65, xyz);
  const lin = times(XYZ_RGB, xyz);
  const rgb = map3(lin, (c) => toEncoded(clamp(c, 0, 1)));
  // Half an 8-bit step of slack, so rounding in the input doesn't count as clipping.
  const clipped = lin.some((c) => {
    const e = Math.sign(c) * toEncoded(Math.abs(c));
    return e < -0.5 / 255 || e > 1 + 0.5 / 255;
  });
  return { rgb, clipped };
}

export const deltaE76 = (p: V3, q: V3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);

const cosd = (d: number) => Math.cos(radians(d));
const sind = (d: number) => Math.sin(radians(d));
const share = (c: number) => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7));

/** CIEDE2000 after Sharma, Wu, and Dalal (2005), with kL = kC = kH = 1. */
export function deltaE2000([L1, a1, b1]: V3, [L2, a2, b2]: V3) {
  const G = 0.5 * (1 - share((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2));
  const A1 = (1 + G) * a1;
  const A2 = (1 + G) * a2;
  const C1 = Math.hypot(A1, b1);
  const C2 = Math.hypot(A2, b2);
  const h1 = C1 === 0 ? 0 : wrapHue(degrees(Math.atan2(b1, A1)));
  const h2 = C2 === 0 ? 0 : wrapHue(degrees(Math.atan2(b2, A2)));
  const gray = C1 * C2 === 0;
  const diff = h2 - h1;
  const far = Math.abs(diff) > 180;

  const dh = gray ? 0 : !far ? diff : diff > 180 ? diff - 360 : diff + 360;
  const dL = L2 - L1;
  const dC = C2 - C1;
  const dH = 2 * Math.sqrt(C1 * C2) * sind(dh / 2);

  const Lm = (L1 + L2) / 2;
  const Cm = (C1 + C2) / 2;
  const hs = h1 + h2;
  const hm = gray ? hs : !far ? hs / 2 : hs < 360 ? (hs + 360) / 2 : (hs - 360) / 2;

  const T =
    1 -
    0.17 * cosd(hm - 30) +
    0.24 * cosd(2 * hm) +
    0.32 * cosd(3 * hm + 6) -
    0.2 * cosd(4 * hm - 63);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const l50 = (Lm - 50) ** 2;
  const l = dL / (1 + (0.015 * l50) / Math.sqrt(20 + l50));
  const c = dC / (1 + 0.045 * Cm);
  const h = dH / (1 + 0.015 * Cm * T);
  const RT = -2 * share(Cm) * sind(2 * dTheta);
  return Math.sqrt(Math.max(0, l * l + c * c + h * h + RT * c * h));
}
