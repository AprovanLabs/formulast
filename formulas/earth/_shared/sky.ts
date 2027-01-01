import { clamp, degrees, radians } from 'formulast';
import { compass } from './common';
import { wrap } from './sun';

export const MEEUS = {
  title: 'Jean Meeus, Astronomical Algorithms, 2nd ed. (Willmann-Bell, 1998)',
};
export const sinD = (d: number) => Math.sin(radians(d));
export const cosD = (d: number) => Math.cos(radians(d));
export const centuries = (jd: number) => (jd - 2451545) / 36525;

// Approximate ΔT in seconds every 20 years from 1900; later values are projections.
const DELTA_T = [-3, 21, 24, 33, 51, 64, 69, 75, 85, 100, 120];
/** Terrestrial time minus universal time, in days. */
export function deltaT(jd: number) {
  const k = clamp((jd - 2415020.5) / 7305, 0, 9.999);
  const i = Math.floor(k);
  return (DELTA_T[i] + (DELTA_T[i + 1] - DELTA_T[i]) * (k - i)) / 86400;
}

/** Greenwich mean sidereal time in degrees. */
export function gmst(jd: number) {
  const t = centuries(jd);
  return wrap(
    280.46061837 + 360.98564736629 * (jd - 2451545) + t * t * (0.000387933 - t / 38710000),
  );
}

export const obliquity = (t: number) => 23.4392911 - 0.0130042 * t;

/** Altitude and azimuth in degrees for an hour angle, declination, and latitude. */
export function horizontal(h: number, dec: number, lat: number) {
  const up = clamp(sinD(lat) * sinD(dec) + cosD(lat) * cosD(dec) * cosD(h), -1, 1);
  const east = -cosD(dec) * sinD(h);
  const north = sinD(dec) * cosD(lat) - cosD(dec) * sinD(lat) * cosD(h);
  return { altitude: degrees(Math.asin(up)), azimuth: wrap(degrees(Math.atan2(east, north))) };
}

/** Bennett's refraction in degrees, faded out below the horizon. */
export function refraction(alt: number) {
  if (alt <= -3) return 0;
  const a = Math.max(alt, -0.5);
  const r = Math.max(0, 1.02 / Math.tan(radians(a + 10.3 / (a + 5.11))) / 60);
  return alt < -0.5 ? (r * (alt + 3)) / 2.5 : r;
}

export const bearing = (az: number) => `${Math.round(az) % 360}° ${compass(az)}`;
