import { clamp, degrees, radians } from 'formulast';

const TAU = 2 * Math.PI;
const turn = (d: number) => radians(((d % 360) + 360) % 360);

/** A unit vector toward the sun: east, north, up. */
export type Ray = [number, number, number];

/** Hour angle and declination in radians. */
function orbit(t: number, lon: number) {
  const n = t / 86400 - 10957.5; // days since J2000.0
  const g = turn(357.528 + 0.9856003 * n);
  const lambda = turn(280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const tilt = radians(23.439 - 0.0000004 * n);
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda));
  const sidereal = turn(15 * (18.697374558 + 24.06570982441908 * n) + lon);
  return { hour: sidereal - ascension, decl: Math.asin(Math.sin(tilt) * Math.sin(lambda)) };
}

/**
 * The sun's apparent place over one site on one day, after the low-precision formulas of
 * The Astronomical Almanac. The result takes seconds since 1970 UTC and gives a unit vector.
 */
export function sky(lat: number, lon: number, mid: number) {
  const half = 43200;
  const early = orbit(mid - half, lon);
  const late = orbit(mid + half, lon);
  // The hour angle gains about one turn a day.
  let gain = (late.hour - early.hour) % TAU;
  if (gain > Math.PI) gain -= TAU;
  if (gain < -Math.PI) gain += TAU;
  const rate = (TAU + gain) / (2 * half);
  const sp = Math.sin(radians(lat));
  const cp = Math.cos(radians(lat));
  return (t: number): Ray => {
    const dt = t - mid + half;
    const h = early.hour + dt * rate;
    const decl = early.decl + ((late.decl - early.decl) * dt) / (2 * half);
    const sd = Math.sin(decl);
    const cd = Math.cos(decl);
    const ch = Math.cos(h);
    const e = -cd * Math.sin(h);
    const no = sd * cp - cd * sp * ch;
    const up = clamp(sd * sp + cd * cp * ch, -1, 1);
    const flat = Math.sqrt(e * e + no * no);
    if (up < -0.03 || flat < 1e-12) return [e, no, up];
    // Sæmundsson's refraction.
    const alt = degrees(Math.asin(up));
    const lift = 1.02 / Math.tan(radians(alt + 10.3 / (alt + 5.11))) / 60;
    const a = radians(Math.min(90, alt + lift));
    const k = Math.cos(a) / flat;
    return [e * k, no * k, Math.sin(a)];
  };
}

export const elevationOf = (r: Ray) => degrees(Math.asin(clamp(r[2], -1, 1)));
export const azimuthOf = (r: Ray) => (degrees(Math.atan2(r[0], r[1])) + 360) % 360;

export interface Scene {
  kind: 'wall' | 'tree';
  /** Spot relative to the obstacle's center. */
  east: number;
  north: number;
  above: number;
  height: number;
  /** Wall length or crown width. */
  width: number;
  /** Bearing the wall runs along. */
  bearing: number;
  /** Height of the crown's underside. */
  clear: number;
}

/** Half the wall as an east and north vector. */
export const halfWall = (s: Scene): [number, number] => {
  const b = radians(s.bearing);
  return [(Math.sin(b) * s.width) / 2, (Math.cos(b) * s.width) / 2];
};

/** Whether the obstacle stands between the spot and the sun. */
export function blocker(s: Scene): (r: Ray) => boolean {
  if (s.kind === 'wall') {
    const [wx, wy] = halfWall(s);
    const rise = s.height - s.above;
    if (rise <= 0) return () => false;
    // Solve spot + t·ray = u·halfWall.
    const across = wx * s.north - wy * s.east;
    if (Math.abs(across) < 1e-12 * s.width) return () => false;
    return ([e, n, up]) => {
      const den = e * wy - n * wx;
      if (den === 0) return false;
      const t = across / den;
      if (t <= 0 || t * up > rise) return false;
      const u = (e * s.north - n * s.east) / den;
      return u >= -1 && u <= 1;
    };
  }
  // Scale the crown to a unit sphere.
  const a = s.width / 2;
  const c = (s.height - s.clear) / 2;
  const ox = s.east / a;
  const oy = s.north / a;
  const oz = (s.above - (s.clear + c)) / c;
  const out = ox * ox + oy * oy + oz * oz - 1;
  if (out <= 0) return () => true;
  return ([e, n, up]) => {
    const dx = e / a;
    const dy = n / a;
    const dz = up / c;
    const b = ox * dx + oy * dy + oz * dz;
    if (b >= 0) return false;
    return b * b >= (dx * dx + dy * dy + dz * dz) * out;
  };
}

/**
 * Outline of the shadow on the level plane at the spot's height, around the obstacle's center.
 * Only the part of the obstacle above that plane casts it. It is cut off `reach` from the center.
 */
export function shadowOf(s: Scene, ray: Ray, reach: number): [number, number][] {
  const rise = s.height - s.above;
  if (ray[2] <= 0 || rise <= 1e-9 * s.height) return [];
  const flat = Math.hypot(ray[0], ray[1]);
  const k = flat / ray[2];
  const [ux, uy] = flat > 1e-12 ? [-ray[0] / flat, -ray[1] / flat] : [0, 1];
  if (s.kind === 'wall') {
    if (k < 1e-9) return [];
    const [wx, wy] = halfWall(s);
    const far = Math.min(k * rise, reach);
    const [dx, dy] = [ux * far, uy * far];
    return [
      [-wx, -wy],
      [wx, wy],
      [wx + dx, wy + dy],
      [-wx + dx, -wy + dy],
    ];
  }
  // In the unit sphere's space, `p` runs away from the sun and `h` is the plane's height.
  const a = s.width / 2;
  const c = (s.height - s.clear) / 2;
  const h = (s.above - (s.clear + c)) / c;
  const m = (k * c) / a;
  const long = Math.hypot(1, m);
  const mid = -h * m;
  const cut = Math.sqrt(Math.max(0, 1 - h * h));
  // Where the plane crosses the crown's outline, as a cosine around that outline. Nearer the
  // sun the cut through the crown bounds the shadow, and farther off the outline does.
  const cross = m < 1e-12 ? (h < 0 ? -1 : 1) : clamp((h * long) / m, -1, 1);
  const join = mid + long * cross;
  const from = cross > -1 ? -cut : mid - long;
  const to = Math.min(cross < 1 ? mid + long : cut, reach / a);
  if (to <= from) return [];
  const half = (p: number) =>
    Math.sqrt(Math.max(0, p < join ? cut * cut - p * p : 1 - ((p - mid) / long) ** 2));
  const N = 48;
  const ps = Array.from(
    { length: N + 1 },
    (_, i) => from + ((to - from) * (1 - Math.cos((i / N) * Math.PI))) / 2,
  );
  if (join > from && join < to) {
    ps.push(join);
    ps.sort((x, y) => x - y);
  }
  const put = (p: number, q: number): [number, number] => [
    (ux * p - uy * q) * a,
    (uy * p + ux * q) * a,
  ];
  return [...ps.map((p) => put(p, half(p))), ...ps.reverse().map((p) => put(p, -half(p)))];
}

export type State = 0 | 1 | 2; // night, shade, sun
export interface Span {
  from: number;
  to: number;
  state: State;
}

/** Stretches of night, shade, and sun between two instants. */
export function scan(
  state: (t: number) => State,
  from: number,
  to: number,
  step: number,
  depth: number,
): Span[] {
  const spans: Span[] = [];
  const count = Math.ceil((to - from) / step);
  const dt = (to - from) / count;
  let now = state(from);
  let start = from;
  for (let i = 1; i <= count; i++) {
    let lo = from + (i - 1) * dt;
    const end = i === count ? to : from + i * dt;
    const next = state(end);
    // One step may cross two changes, such as sunrise straight into shade.
    for (let k = 0; k < 3 && now !== next; k++) {
      let [a, b] = [lo, end];
      let after = next;
      for (let j = 0; j < depth; j++) {
        const m = (a + b) / 2;
        const s = state(m);
        if (s === now) a = m;
        else {
          b = m;
          after = s;
        }
      }
      const at = (a + b) / 2;
      if (at > start) spans.push({ from: start, to: at, state: now });
      start = at;
      now = after;
      lo = b;
    }
    if (now !== next) {
      if (end > start) spans.push({ from: start, to: end, state: now });
      start = end;
      now = next;
    }
  }
  if (to > start) spans.push({ from: start, to, state: now });
  return spans;
}

export const total = (spans: Span[], s: State) =>
  spans.reduce((t, x) => (x.state === s ? t + x.to - x.from : t), 0);
