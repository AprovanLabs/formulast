// Navigation on a spherical Earth. Angles in degrees, distances in meters.
import { degrees, radians } from '../core/helpers';

/** Mean radius of the Earth. */
export const EARTH_RADIUS = 6_371_008.8;

export interface Point {
  lat: number;
  lon: number;
}

/** An angle in [0, 360). */
export const wrap360 = (d: number) => {
  const r = ((d % 360) + 360) % 360;
  return r === 360 ? 0 : r;
};
/** An angle in [-180, 180). */
export const wrap180 = (d: number) => wrap360(d + 180) - 180;

/** Central angle between two points, in radians. */
function arc(a: Point, b: Point) {
  const [p, q] = [radians(a.lat), radians(b.lat)];
  const h =
    Math.sin((q - p) / 2) ** 2 +
    Math.cos(p) * Math.cos(q) * Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Great-circle distance. */
export const distance = (a: Point, b: Point, r = EARTH_RADIUS) => arc(a, b) * r;

/** Initial great-circle bearing from `a` toward `b`. */
export function bearing(a: Point, b: Point): number {
  const [p, q, dl] = [radians(a.lat), radians(b.lat), radians(b.lon - a.lon)];
  return wrap360(
    degrees(
      Math.atan2(
        Math.sin(dl) * Math.cos(q),
        Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(dl),
      ),
    ),
  );
}

/** The point reached by travelling `dist` from `a` on bearing `course`. */
export function destination(a: Point, course: number, dist: number, r = EARTH_RADIUS): Point {
  const [p, t, d] = [radians(a.lat), radians(course), dist / r];
  const q = Math.asin(
    Math.max(-1, Math.min(1, Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(t))),
  );
  const l = Math.atan2(
    Math.sin(t) * Math.sin(d) * Math.cos(p),
    Math.cos(d) - Math.sin(p) * Math.sin(q),
  );
  return { lat: degrees(q), lon: wrap180(a.lon + degrees(l)) };
}

/** The point a fraction `t` of the way along the great circle. */
export function along(a: Point, b: Point, t: number): Point {
  return destination(a, bearing(a, b), arc(a, b) * t, 1);
}

/** Distance and constant bearing along a rhumb line. */
export function rhumb(a: Point, b: Point, r = EARTH_RADIUS) {
  const [p, q] = [radians(a.lat), radians(b.lat)];
  const dl = radians(wrap180(b.lon - a.lon));
  const dpsi = Math.log(Math.tan(Math.PI / 4 + q / 2) / Math.tan(Math.PI / 4 + p / 2));
  const k = Math.abs(dpsi) > 1e-12 ? (q - p) / dpsi : Math.cos(p);
  return {
    distance: Math.hypot(q - p, k * dl) * r,
    bearing: wrap360(degrees(Math.atan2(dl, dpsi))),
  };
}

/** Signed distance of `c` from the great circle through `a` and `b`; positive to the right. */
export function crossTrack(a: Point, b: Point, c: Point, r = EARTH_RADIUS): number {
  return Math.asin(Math.sin(arc(a, c)) * Math.sin(radians(bearing(a, c) - bearing(a, b)))) * r;
}

const POINTS = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
/** The nearest of 16 compass points. */
export const compass = (d: number) => POINTS[Math.round(wrap360(d) / 22.5) % 16];

/** `40° 26′ 46″ N`. */
export function dms(d: number, axis: 'lat' | 'lon' = 'lat'): string {
  const s = Math.round(Math.abs(d) * 3600);
  const side = (axis === 'lat' ? ['N', 'S'] : ['E', 'W'])[d < 0 ? 1 : 0];
  return `${Math.floor(s / 3600)}° ${Math.floor(s / 60) % 60}′ ${s % 60}″ ${side}`;
}
