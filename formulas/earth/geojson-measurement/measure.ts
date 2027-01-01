import { refuse } from 'formulast';

export const MAX_POS = 4000;
export const MAX_FEATURES = 200;
const RAD = Math.PI / 180;

/** A run of positions with longitudes unwrapped across the antimeridian. */
export interface Run {
  x: number[];
  y: number[];
  w: number;
  e: number;
  s: number;
  n: number;
}
export interface Poly {
  rings: Run[];
  /** Steradians, holes removed. */
  area: number;
  /** Length of all rings in radians of arc. */
  perimeter: number;
  cx: number;
  cy: number;
}
export interface Shape {
  points: [number, number][];
  lines: Run[];
  polys: Poly[];
}
export interface Item {
  name: string;
  type: string;
  shape: Shape;
}
export interface Doc {
  items: Item[];
  crossed: number;
  altitude: boolean;
  empty: number;
}

export const fail = (m: string): never => refuse(m, 'geojson');
const isObj = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, any>, k: string) => (Object.hasOwn(o, k) ? o[k] : undefined);

export const wrap = (lon: number) =>
  lon > 180
    ? lon - 360 * Math.ceil((lon - 180) / 360)
    : lon < -180
      ? lon + 360 * Math.ceil((-180 - lon) / 360)
      : lon;

/** Great-circle angle in radians. */
export function arc(x1: number, y1: number, x2: number, y2: number): number {
  const a = Math.sin(((y2 - y1) * RAD) / 2);
  const b = Math.sin(((x2 - x1) * RAD) / 2);
  const h = a * a + Math.cos(y1 * RAD) * Math.cos(y2 * RAD) * b * b;
  return 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Four-point Gauss-Legendre nodes and weights on [0, 1].
const GT = [0.06943184420297371, 0.33000947820757187, 0.6699905217924281, 0.9305681557970262];
const GW = [0.17392742256872684, 0.3260725774312731, 0.3260725774312731, 0.17392742256872684];
/** Pieces an edge is split into for integration. */
const pieces = (dy: number, most: number) => (dy > most ? Math.ceil(dy / most) : 1);

/** Length in radians of arc of an edge that is straight in longitude and latitude. */
function edge(x1: number, y1: number, x2: number, y2: number): number {
  const dx = (x2 - x1) * RAD;
  const dy = (y2 - y1) * RAD;
  if (dx === 0) return Math.abs(dy);
  if (dy === 0) return Math.abs(dx) * Math.max(0, Math.cos(y1 * RAD));
  const f1 = y1 * RAD;
  const k = pieces(Math.abs(y2 - y1), 60);
  let t = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < 4; j++) {
      const c = dx * Math.cos(f1 + (dy * (i + GT[j])) / k);
      t += GW[j] * Math.sqrt(dy * dy + c * c);
    }
  return t / k;
}

function ringLength(r: Run): number {
  let t = 0;
  for (let i = 1; i < r.x.length; i++) t += edge(r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
  return t;
}

/** sin(h)/h - 1, accurate for small h. */
function sincLess1(h: number): number {
  if (Math.abs(h) < 0.1) {
    const q = h * h;
    return (q / 6) * (-1 + (q / 20) * (1 - (q / 42) * (1 - q / 72)));
  }
  return Math.sin(h) / h - 1;
}

/**
 * Signed area in steradians and centroid of a ring whose edges are straight in
 * longitude and latitude. The area integrates sin(latitude) exactly along each edge.
 */
function ringArea(r: Run) {
  const { x, y } = r;
  const x0 = x[0];
  const y0 = y[0];
  const s0 = Math.sin(y0 * RAD);
  // sin(latitude) - s0, written to keep precision for small shapes.
  const up = (lat: number) =>
    2 * Math.cos(((lat + y0) / 2) * RAD) * Math.sin(((lat - y0) / 2) * RAD);
  let a = 0;
  let q = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 1; i < x.length; i++) {
    const dx = (x[i] - x[i - 1]) * RAD;
    if (dx === 0) continue;
    const xa = (x[i - 1] - x0) * RAD;
    const ya = y[i - 1];
    const dy = y[i] - ya;
    if (dy === 0) {
      const d = up(ya);
      const w = -dx * d;
      a += w;
      q += w;
      cx += w * (xa + dx / 2);
      cy += (w * d) / 2;
      continue;
    }
    const d = up(ya + dy / 2);
    a -= dx * (d + (s0 + d) * sincLess1((dy * RAD) / 2));
    const k = pieces(Math.abs(dy), 90);
    for (let p = 0; p < k; p++)
      for (let j = 0; j < 4; j++) {
        const t = (p + GT[j]) / k;
        const v = up(ya + dy * t);
        const w = (-dx * GW[j] * v) / k;
        q += w;
        cx += w * (xa + dx * t);
        cy += (w * v) / 2;
      }
  }
  if (a === 0) return { a: 0, cx: x0, cs: s0 };
  if (q === 0) return { a, cx: (r.w + r.e) / 2, cs: Math.sin(((r.s + r.n) / 2) * RAD) };
  return { a, cx: x0 + cx / q / RAD, cs: s0 + cy / q };
}

const latOf = (s: number) => Math.asin(Math.max(-1, Math.min(1, s))) / RAD;

export function read(doc: unknown): Doc {
  const out: Doc = { items: [], crossed: 0, altitude: false, empty: 0 };
  let count = 0;

  const pos = (p: unknown, at: string): [number, number] => {
    if (!Array.isArray(p) || p.length < 2)
      return fail(`${at}: a position must be [longitude, latitude].`);
    const lon = p[0];
    const lat = p[1];
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat)
    )
      return fail(`${at}: coordinates must be numbers.`);
    if (p.length > 2) out.altitude = true;
    if (lon < -180 || lon > 180)
      fail(`${at}: longitude ${lon} is outside -180 to 180. GeoJSON uses WGS 84 degrees.`);
    if (lat < -90 || lat > 90)
      fail(`${at}: latitude ${lat} is outside -90 to 90. GeoJSON puts longitude first.`);
    if (++count > MAX_POS)
      fail(`This GeoJSON has more than ${MAX_POS} positions. Simplify it first.`);
    return [lon, lat];
  };
  const list = (v: unknown, at: string): unknown[] =>
    Array.isArray(v) ? v : fail(`${at} must be an array.`);

  const run = (v: unknown, at: string, ring: boolean): Run => {
    const ps = list(v, at);
    if (ring && ps.length < 4) fail(`${at}: a polygon ring needs at least 4 positions.`);
    if (!ring && ps.length < 2) fail(`${at}: a line needs at least 2 positions.`);
    const x: number[] = [];
    const y: number[] = [];
    let shift = 0;
    let prev = 0;
    let first = 0;
    let w = Infinity;
    let e = -Infinity;
    let s = Infinity;
    let n = -Infinity;
    for (let i = 0; i < ps.length; i++) {
      const [lon, lat] = pos(ps[i], at);
      if (i === 0) first = lon;
      else {
        const d = lon - prev;
        if (Math.abs(d) > 180 && Math.abs(d) < 360) {
          shift += d > 0 ? -360 : 360;
          out.crossed++;
        }
      }
      prev = lon;
      const u = lon + shift;
      x.push(u);
      y.push(lat);
      if (u < w) w = u;
      if (u > e) e = u;
      if (lat < s) s = lat;
      if (lat > n) n = lat;
    }
    if (ring) {
      if (prev !== first || y[0] !== y[y.length - 1])
        fail(`${at}: the ring is not closed. Repeat its first position at the end.`);
      if (shift !== 0)
        fail(
          `${at}: the ring winds around a pole. Split it at the antimeridian as RFC 7946 section 3.1.9 describes.`,
        );
      if (e - w > 360) fail(`${at}: the ring spans more than 360° of longitude.`);
    }
    return { x, y, w, e, s, n };
  };

  const poly = (v: unknown, at: string, into: Shape) => {
    const rs = list(v, at);
    if (!rs.length) {
      out.empty++;
      return;
    }
    const rings = rs.map((r, i) => run(r, `${at} ring ${i + 1}`, true));
    const o = rings[0];
    const mid = (o.w + o.e) / 2;
    let area = 0;
    let mx = 0;
    let my = 0;
    let perimeter = 0;
    rings.forEach((r, i) => {
      if (i > 0) {
        const k = 360 * Math.round((mid - (r.w + r.e) / 2) / 360);
        if (k) {
          r.x = r.x.map((u) => u + k);
          r.w += k;
          r.e += k;
        }
      }
      const m = ringArea(r);
      perimeter += ringLength(r);
      const a = (i ? -1 : 1) * Math.abs(m.a);
      area += a;
      mx += a * m.cx;
      my += a * m.cs;
      if (i && area < -1e-9 * Math.abs(a) - 1e-18)
        fail(`${at}: the holes are larger than the outer ring. Put the outer ring first.`);
    });
    if (area > 0) into.polys.push({ rings, area, perimeter, cx: mx / area, cy: my / area });
    else
      into.polys.push({
        rings,
        area: 0,
        perimeter,
        cx: mid,
        cy: Math.sin(((o.s + o.n) / 2) * RAD),
      });
  };

  const crs = (o: Record<string, any>) => {
    const c = own(o, 'crs');
    if (c === undefined || c === null) return;
    const name = isObj(c) && isObj(own(c, 'properties')) ? own(c.properties, 'name') : undefined;
    if (typeof name === 'string' && /(CRS84|EPSG::?4326)$/i.test(name)) return;
    fail(
      'This GeoJSON declares another coordinate system. Reproject it to WGS 84 longitude and latitude first.',
    );
  };

  const geom = (g: unknown, at: string, into: Shape, depth: number): string => {
    if (!isObj(g)) return fail(`${at} must be a GeoJSON geometry object.`);
    const type = own(g, 'type');
    crs(g);
    if (type === 'GeometryCollection') {
      if (depth > 4) fail('GeometryCollections are nested too deeply.');
      list(own(g, 'geometries'), `${at} geometries`).forEach((c, i) => {
        geom(c, `${at} geometry ${i + 1}`, into, depth + 1);
      });
      return type;
    }
    const c = own(g, 'coordinates');
    const many = () => {
      const l = list(c, `${at} coordinates`);
      if (!l.length) out.empty++;
      return l;
    };
    switch (type) {
      case 'Point':
        if (many().length) into.points.push(pos(c, at));
        break;
      case 'MultiPoint':
        for (const p of many()) into.points.push(pos(p, at));
        break;
      case 'LineString':
        if (many().length) into.lines.push(run(c, at, false));
        break;
      case 'MultiLineString':
        many().forEach((l, i) => {
          into.lines.push(run(l, `${at} line ${i + 1}`, false));
        });
        break;
      case 'Polygon':
        poly(c, at, into);
        break;
      case 'MultiPolygon':
        many().forEach((p, i) => {
          poly(p, `${at} polygon ${i + 1}`, into);
        });
        break;
      default:
        if (typeof type === 'string')
          fail(`${at}: “${type.slice(0, 40)}” is not a GeoJSON geometry type.`);
        fail(`${at}: "type" must be the name of a GeoJSON geometry type, such as "Polygon".`);
    }
    return type;
  };

  const blank = (): Shape => ({ points: [], lines: [], polys: [] });
  const feature = (ft: unknown, i: number) => {
    const at = `Feature ${i + 1}`;
    if (!isObj(ft) || own(ft, 'type') !== 'Feature') return fail(`${at} must have type "Feature".`);
    crs(ft);
    const props = own(ft, 'properties');
    let name: unknown = isObj(props)
      ? (own(props, 'name') ?? own(props, 'Name') ?? own(props, 'title'))
      : undefined;
    if (typeof name !== 'string' && typeof name !== 'number') name = own(ft, 'id');
    const label =
      (typeof name === 'string' && name.trim()) || typeof name === 'number'
        ? String(name).trim().slice(0, 60)
        : at;
    const g = own(ft, 'geometry');
    const shape = blank();
    if (g === null) {
      out.empty++;
      out.items.push({ name: label, type: 'None', shape });
      return;
    }
    out.items.push({ name: label, type: geom(g, at, shape, 0), shape });
  };

  if (!isObj(doc)) return fail('Enter a GeoJSON object.');
  crs(doc);
  const type = own(doc, 'type');
  if (type === 'FeatureCollection') {
    const fs = list(own(doc, 'features'), 'features');
    if (fs.length > MAX_FEATURES) fail(`Use at most ${MAX_FEATURES} features.`);
    fs.forEach(feature);
  } else if (type === 'Feature') feature(doc, 0);
  else {
    if (type === undefined)
      fail('This object has no "type". Enter a GeoJSON geometry, Feature, or FeatureCollection.');
    const shape = blank();
    out.items.push({ name: 'Geometry', type: geom(doc, 'Geometry', shape, 0), shape });
  }
  return out;
}

/** Longitude intervals [w, e] of every part. */
function spans(shapes: Shape[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const sh of shapes) {
    for (const [x, y] of sh.points) out.push([x, x, y, y]);
    for (const r of sh.lines) out.push([r.w, r.e, r.s, r.n]);
    for (const p of sh.polys) for (const r of p.rings) out.push([r.w, r.e, r.s, r.n]);
  }
  return out;
}

/** The narrowest box as [west, south, east, north] with east possibly past 180. */
export function frame(shapes: Shape[]): [number, number, number, number] | null {
  const sp = spans(shapes);
  if (!sp.length) return null;
  let w = Infinity;
  let e = -Infinity;
  let s = Infinity;
  let n = -Infinity;
  for (const b of sp) {
    w = Math.min(w, b[0]);
    e = Math.max(e, b[1]);
    s = Math.min(s, b[2]);
    n = Math.max(n, b[3]);
  }
  if (e - w <= 180) return [w, s, e, n];
  // Merge intervals on the circle and drop the widest gap.
  const iv: [number, number][] = sp.map((b) => {
    const len = b[1] - b[0];
    const a = ((((b[0] + 180) % 360) + 360) % 360) - 180;
    return [a, a + len];
  });
  iv.sort((p, q) => p[0] - q[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of iv) {
    const top = merged[merged.length - 1];
    if (top && a <= top[1]) top[1] = Math.max(top[1], b);
    else merged.push([a, b]);
  }
  let gap: number;
  let start: number;
  // An interval reaching past 180 may cover the first ones.
  const top = merged[merged.length - 1];
  let skip = 0;
  while (skip < merged.length - 1 && merged[skip][0] <= top[1] - 360)
    top[1] = Math.max(top[1], merged[skip++][1] + 360);
  if (skip) merged.splice(0, skip);
  gap = merged[0][0] + 360 - merged[merged.length - 1][1];
  start = 0;
  for (let i = 1; i < merged.length; i++) {
    const g = merged[i][0] - merged[i - 1][1];
    if (g > gap) {
      gap = g;
      start = i;
    }
  }
  if (gap <= 0) return [-180, s, 180, n];
  const west = merged[start][0];
  const east = start === 0 ? merged[merged.length - 1][1] : merged[start - 1][1] + 360;
  // Prefer the plain box when wrapping gains nothing.
  if (e <= 180 && w >= -180 && e - w <= east - west) return [w, s, e, n];
  return [west, s, east, n];
}

/** Shift by whole turns that brings longitude x nearest the frame's middle. */
export const near = (x: number, mid: number) => 360 * Math.round((mid - x) / 360);

export interface Totals {
  area: number;
  perimeter: number;
  length: number;
  /** Line length if each segment were straight in longitude and latitude. */
  flat: number;
  box: [number, number, number, number] | null;
  center: [number, number] | null;
  basis: 'area' | 'length' | 'points' | 'none';
}

export function measure(shapes: Shape[]): Totals {
  const box = frame(shapes);
  const t: Totals = { area: 0, perimeter: 0, length: 0, flat: 0, box, center: null, basis: 'none' };
  if (!box) return t;
  const mid = (box[0] + box[2]) / 2;
  const full = box[2] - box[0] >= 360;
  const off = (r: Run) => (full ? 0 : near((r.w + r.e) / 2, mid));
  let ax = 0;
  let ay = 0;
  let lx = 0;
  let ly = 0;
  let px = 0;
  let py = 0;
  let np = 0;
  for (const sh of shapes) {
    for (const p of sh.polys) {
      t.area += p.area;
      ax += p.area * (p.cx + off(p.rings[0]));
      ay += p.area * p.cy;
      t.perimeter += p.perimeter;
    }
    for (const r of sh.lines) {
      const k = off(r);
      for (let i = 1; i < r.x.length; i++) {
        const d = arc(r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
        t.length += d;
        t.flat += edge(r.x[i - 1], r.y[i - 1], r.x[i], r.y[i]);
        lx += d * ((r.x[i - 1] + r.x[i]) / 2 + k);
        ly += (d * (r.y[i - 1] + r.y[i])) / 2;
      }
    }
  }
  if (t.area > 0) {
    t.center = [wrap(ax / t.area), latOf(ay / t.area)];
    t.basis = 'area';
  } else if (t.length > 0) {
    t.center = [wrap(lx / t.length), ly / t.length];
    t.basis = 'length';
  } else {
    const add = (x: number, y: number) => {
      px += x + (full ? 0 : near(x, mid));
      py += y;
      np++;
    };
    for (const sh of shapes) {
      for (const [x, y] of sh.points) add(x, y);
      for (const r of sh.lines) add(r.x[0], r.y[0]);
      for (const p of sh.polys) add(p.cx, latOf(p.cy));
    }
    t.center = [wrap(px / np), py / np];
    t.basis = 'points';
  }
  return t;
}

/** 0 outside, 1 inside, 2 on the edge. */
function inRing(r: Run, x: number, y: number): number {
  if (x < r.w || x > r.e || y < r.s || y > r.n) return 0;
  let inside = false;
  const xs = r.x;
  const ys = r.y;
  for (let i = 1; i < xs.length; i++) {
    const x1 = xs[i - 1];
    const y1 = ys[i - 1];
    const x2 = xs[i];
    const y2 = ys[i];
    if ((y1 < y && y2 < y) || (y1 > y && y2 > y)) continue;
    const cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
    if (
      x >= Math.min(x1, x2) &&
      x <= Math.max(x1, x2) &&
      Math.abs(cross) <= 1e-12 * (Math.abs(x2 - x1) + Math.abs(y2 - y1))
    )
      return 2;
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
  }
  return inside ? 1 : 0;
}

export function contains(p: Poly, lon: number, lat: number): 'inside' | 'edge' | null {
  const o = p.rings[0];
  for (let k = -360; k <= 360; k += 360) {
    const x = lon + k;
    const c = inRing(o, x, lat);
    if (!c) continue;
    if (c === 2) return 'edge';
    let hole = false;
    for (let i = 1; i < p.rings.length; i++) {
      const h = inRing(p.rings[i], x, lat);
      if (h === 2) return 'edge';
      if (h === 1) {
        hole = true;
        break;
      }
    }
    return hole ? null : 'inside';
  }
  return null;
}
