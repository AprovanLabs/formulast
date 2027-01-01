import { clamp, degrees, radians } from 'formulast';

export const NOAA = {
  title: 'NOAA Global Monitoring Laboratory, Solar Calculation Details',
  url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html',
};

const sin = (d: number) => Math.sin(radians(d));
const cos = (d: number) => Math.cos(radians(d));
export const wrap = (x: number, n = 360) => ((x % n) + n) % n;

/** Declination in degrees and equation of time in minutes at a Julian date. */
export function sun(jd: number) {
  const t = (jd - 2451545) / 36525;
  const L = wrap(280.46646 + t * (36000.76983 + t * 0.0003032));
  const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C =
    sin(M) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    sin(2 * M) * (0.019993 - 0.000101 * t) +
    sin(3 * M) * 0.000289;
  const node = 125.04 - 1934.136 * t;
  const lambda = L + C - 0.00569 - 0.00478 * sin(node);
  const tilt =
    23 +
    (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 +
    0.00256 * cos(node);
  const y = Math.tan(radians(tilt / 2)) ** 2;
  const eot =
    y * sin(2 * L) -
    2 * e * sin(M) +
    4 * e * y * sin(M) * cos(2 * L) -
    0.5 * y * y * sin(4 * L) -
    1.25 * e * e * sin(2 * M);
  return { declination: degrees(Math.asin(sin(tilt) * sin(lambda))), eot: 4 * degrees(eot) };
}

/** Atmospheric refraction in degrees for a geometric elevation. */
function refraction(h: number) {
  if (h > 85) return 0;
  const te = Math.tan(radians(h));
  const s =
    h > 5
      ? 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5
      : h > -0.575
        ? 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711)))
        : -20.774 / te;
  return s / 3600;
}

/** Where the sun stands at a Julian date (UTC). */
export function position(jd: number, lat: number, lon: number) {
  const { declination, eot } = sun(jd);
  const utc = wrap(jd - 0.5, 1) * 1440;
  const solar = wrap(utc + eot + 4 * lon, 1440);
  const H = solar / 4 - 180;
  const cz = clamp(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(H), -1, 1);
  const geometric = 90 - degrees(Math.acos(cz));
  const east = -cos(declination) * sin(H);
  const north = sin(declination) * cos(lat) - cos(declination) * sin(lat) * cos(H);
  const azimuth = wrap(degrees(Math.atan2(east, north)));
  return {
    elevation: geometric + refraction(geometric),
    geometric,
    azimuth,
    declination,
    eot,
    solar,
  };
}

/** Minutes after local midnight when the sun crosses `zenith`, or a polar state. */
function crossing(
  jd0: number,
  noon: number,
  lat: number,
  lon: number,
  zenith: number,
  side: 1 | -1,
) {
  let at = noon;
  for (let i = 0; i < 4; i++) {
    const { declination: d, eot } = sun(jd0 + at / 1440);
    const x = (cos(zenith) - sin(lat) * sin(d)) / (cos(lat) * cos(d));
    if (x > 1) return 'below' as const;
    if (x < -1) return 'above' as const;
    const shift = 4 * degrees(Math.acos(x));
    const base = 720 - 4 * lon - eot;
    at = base + 1440 * Math.round((noon - base) / 1440) + side * shift;
  }
  return at;
}

/** Solar events in minutes after local midnight of the day starting at `jd` (0h UTC). */
export function dayEvents(jd: number, lat: number, lon: number, offset: number) {
  const jd0 = jd - offset / 24;
  let noon = 720 - 4 * lon + 60 * offset;
  noon = wrap(noon, 1440);
  for (let i = 0; i < 2; i++) {
    const base = 720 - 4 * lon - sun(jd0 + noon / 1440).eot + 60 * offset;
    noon = base + 1440 * Math.round((noon - base) / 1440);
  }
  const at = (zenith: number, side: 1 | -1) => {
    const r = crossing(jd, noon - 60 * offset, lat, lon, zenith, side);
    return typeof r === 'number' ? r + 60 * offset : r;
  };
  return {
    noon,
    rise: at(90.833, -1),
    set: at(90.833, 1),
    dawn: at(96, -1),
    dusk: at(96, 1),
  };
}

/**
 * Every crossing of `zenith` within the local day, for days near the edge of polar day or night.
 * `up` is the time spent above it, in minutes.
 */
export function scanDay(
  jd: number,
  noon: number,
  lat: number,
  lon: number,
  offset: number,
  zenith: number,
) {
  const jd0 = jd - offset / 24;
  const height = (m: number) => position(jd0 + m / 1440, lat, lon).geometric - (90 - zenith);
  // The sun's height turns at solar noon and midnight and moves one way in between.
  const cuts = [0];
  for (let k = -3; k <= 3; k++) {
    const m = noon + 720 * k;
    if (m > 0 && m < 1440) cuts.push(m);
  }
  cuts.push(1440);
  const events: { at: number; rising: boolean }[] = [];
  let up = 0;
  let above = height(0) > 0;
  const start = above;
  for (let i = 1; i < cuts.length; i++) {
    let [a, b] = [cuts[i - 1], cuts[i]];
    if (height(b) > 0 === above) {
      if (above) up += b - a;
      continue;
    }
    for (let j = 0; j < 20; j++) {
      const mid = (a + b) / 2;
      if (height(mid) > 0 === above) a = mid;
      else b = mid;
    }
    const at = (a + b) / 2;
    up += above ? at - cuts[i - 1] : cuts[i] - at;
    above = !above;
    events.push({ at, rising: above });
  }
  return { events, up, start };
}
