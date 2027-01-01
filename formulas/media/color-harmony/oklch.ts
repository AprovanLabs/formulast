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

// Björn Ottosson's 2021 matrices between linear sRGB and Oklab.
const RGB_LMS: M3 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const LMS_OK: M3 = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];
const OK_LMS: M3 = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
];
const LMS_RGB: M3 = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

/** Oklch lightness, chroma, and hue in degrees. */
export function toOklch(rgb: V3): V3 {
  const [L, a, b] = times(
    LMS_OK,
    map3(times(RGB_LMS, map3(rgb, toLinear)), (c) => Math.cbrt(c)),
  );
  return [L, Math.hypot(a, b), wrapHue(degrees(Math.atan2(b, a)))];
}

/** sRGB for an Oklch color, with chroma lowered at fixed lightness and hue until it fits. */
export function fromOklch([L, C, h]: V3) {
  const [x, y] = [Math.cos(radians(h)), Math.sin(radians(h))];
  const at = (c: number) =>
    times(
      LMS_RGB,
      map3(times(OK_LMS, [L, c * x, c * y]), (v) => v ** 3),
    );
  const fits = (v: V3) => v.every((c) => c >= -1e-6 && c <= 1 + 1e-6);
  let lin = at(C);
  const reduced = !fits(lin);
  if (reduced) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(at(mid))) lo = mid;
      else hi = mid;
    }
    lin = at(lo);
  }
  return { rgb: map3(lin, (c) => toEncoded(clamp(c, 0, 1))), reduced };
}
