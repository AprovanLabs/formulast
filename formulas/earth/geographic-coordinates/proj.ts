// Transverse Mercator on WGS 84 by Krüger's series to sixth order (Karney 2011).
const A = 6378137;
const F = 1 / 298.257223563;
const K0 = 0.9996;
const N = F / (2 - F);
const E = Math.sqrt(F * (2 - F));
const RAD = Math.PI / 180;
const n2 = N * N;
const n3 = n2 * N;
const n4 = n3 * N;
const n5 = n4 * N;
const n6 = n5 * N;
const R = (K0 * A * (1 + n2 / 4 + n4 / 64 + n6 / 256)) / (1 + N);
const ALPHA = [
  N / 2 - (2 / 3) * n2 + (5 / 16) * n3 + (41 / 180) * n4 - (127 / 288) * n5 + (7891 / 37800) * n6,
  (13 / 48) * n2 - (3 / 5) * n3 + (557 / 1440) * n4 + (281 / 630) * n5 - (1983433 / 1935360) * n6,
  (61 / 240) * n3 - (103 / 140) * n4 + (15061 / 26880) * n5 + (167603 / 181440) * n6,
  (49561 / 161280) * n4 - (179 / 168) * n5 + (6601661 / 7257600) * n6,
  (34729 / 80640) * n5 - (3418889 / 1995840) * n6,
  (212378941 / 319334400) * n6,
];
const BETA = [
  N / 2 - (2 / 3) * n2 + (37 / 96) * n3 - (1 / 360) * n4 - (81 / 512) * n5 + (96199 / 604800) * n6,
  (1 / 48) * n2 + (1 / 15) * n3 - (437 / 1440) * n4 + (46 / 105) * n5 - (1118711 / 3870720) * n6,
  (17 / 480) * n3 - (37 / 840) * n4 - (209 / 4480) * n5 + (5569 / 90720) * n6,
  (4397 / 161280) * n4 - (11 / 504) * n5 - (830251 / 7257600) * n6,
  (4583 / 161280) * n5 - (108847 / 3991680) * n6,
  (20648693 / 638668800) * n6,
];

export const BANDS = 'CDEFGHJKLMNPQRSTUVWX';

export const inUtm = (lat: number) => lat >= -80 && lat <= 84;

/** Standard UTM zone, with the Norway and Svalbard exceptions. */
export function zoneOf(lat: number, lon: number): number {
  const z = Math.min(60, Math.floor((lon + 180) / 6) + 1);
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) return 32;
  if (lat >= 72 && lon >= 0 && lon < 42) return lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  return z;
}

export const bandOf = (lat: number) => BANDS[Math.min(19, Math.floor((lat + 80) / 8))];
export const central = (zone: number) => zone * 6 - 183;

const eatanhe = (x: number) => E * Math.atanh(E * x);
/** Tangent of conformal latitude from tangent of geodetic latitude. */
function taup(tau: number): number {
  const tau1 = Math.hypot(1, tau);
  const sig = Math.sinh(eatanhe(tau / tau1));
  return Math.hypot(1, sig) * tau - sig * tau1;
}
function tauf(tp: number): number {
  const e2m = 1 - E * E;
  let tau = tp / e2m;
  for (let i = 0; i < 6; i++) {
    const t = taup(tau);
    const d = ((tp - t) * (1 + e2m * tau * tau)) / (e2m * Math.hypot(1, tau) * Math.hypot(1, t));
    tau += d;
    if (Math.abs(d) < 1e-14 * Math.max(1, Math.abs(tau))) break;
  }
  return tau;
}

export function forward(lat: number, lon: number, zone: number, south: boolean): [number, number] {
  let dl = lon - central(zone);
  if (dl > 180) dl -= 360;
  if (dl < -180) dl += 360;
  const l = dl * RAD;
  const tp = taup(Math.tan(lat * RAD));
  const xi = Math.atan2(tp, Math.cos(l));
  const eta = Math.asinh(Math.sin(l) / Math.hypot(tp, Math.cos(l)));
  let x = xi;
  let y = eta;
  for (let j = 1; j <= 6; j++) {
    x += ALPHA[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    y += ALPHA[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  return [500000 + R * y, R * x + (south ? 10000000 : 0)];
}

export function inverse(e: number, n: number, zone: number, south: boolean): [number, number] {
  const xi = (n - (south ? 10000000 : 0)) / R;
  const eta = (e - 500000) / R;
  let x = xi;
  let y = eta;
  for (let j = 1; j <= 6; j++) {
    x -= BETA[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    y -= BETA[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const tp = Math.sin(x) / Math.hypot(Math.sinh(y), Math.cos(x));
  const lat = Math.atan(tauf(tp)) / RAD;
  let lon = central(zone) + Math.atan2(Math.sinh(y), Math.cos(x)) / RAD;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return [lat, lon];
}

const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export function geohash(lat: number, lon: number, len: number): string {
  const lo = [-180, -90];
  const hi = [180, 90];
  const v = [lon, lat];
  let out = '';
  let bit = 0;
  let acc = 0;
  while (out.length < len) {
    const k = bit & 1;
    const mid = (lo[k] + hi[k]) / 2;
    acc <<= 1;
    if (v[k] >= mid) {
      acc |= 1;
      lo[k] = mid;
    } else hi[k] = mid;
    if (++bit % 5 === 0) {
      out += B32[acc];
      acc = 0;
    }
  }
  return out;
}

/** Center and half-size of a geohash cell, or null when invalid. */
export function unhash(s: string): { lat: number; lon: number; dLat: number; dLon: number } | null {
  const lo = [-180, -90];
  const hi = [180, 90];
  let bit = 0;
  for (const c of s) {
    const d = B32.indexOf(c);
    if (d < 0) return null;
    for (let b = 4; b >= 0; b--) {
      const k = bit++ & 1;
      const mid = (lo[k] + hi[k]) / 2;
      if ((d >> b) & 1) lo[k] = mid;
      else hi[k] = mid;
    }
  }
  return {
    lat: (lo[1] + hi[1]) / 2,
    lon: (lo[0] + hi[0]) / 2,
    dLat: (hi[1] - lo[1]) / 2,
    dLon: (hi[0] - lo[0]) / 2,
  };
}
