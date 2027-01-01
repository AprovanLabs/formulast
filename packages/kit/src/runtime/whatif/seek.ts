// Finds the input that gives a wanted output.
import { MINUTE } from '../../core/clock';
import type { Spec, Value, Values } from '../../core/fields';
import { formatValue } from '../../core/format';
import type { RunResult } from '../run';
import { Spent } from './meter';
import { clamp, type Scale, snap, tidy } from './scale';

export interface Point {
  value: number | string;
  result: number | string;
}

export type SeekStatus = 'found' | 'none' | 'jump' | 'limit';

export interface Sought {
  type: 'seek';
  /**
   * `found`: `value` gives the target. `none`: no value tried does. `jump`: the output steps
   * over the target between two neighbouring values. `limit`: the work ran out first.
   */
  status: SeekStatus;
  message: string;
  input: string;
  output: string;
  target: number | string;
  /** The answer, when found. */
  value?: number | string;
  result?: number | string;
  outputs?: Values;
  /** Why there is none. */
  reason?: 'out_of_reach' | 'between' | 'flat' | 'no_result';
  /** The values on either side of a jump. */
  jump?: { before: Point; after: Point };
  /** The nearest miss. */
  closest?: Point;
  /** The lowest and highest results seen. */
  reached?: { low: number | string; high: number | string };
  /** The range searched. */
  range: { from: number | string; to: number | string };
  /** Other stretches where the output crosses the target. */
  others?: { from: number | string; to: number | string }[];
}

interface Sample {
  x: number;
  /** Distance from the target. NaN when there is no result. */
  d: number;
  y: number;
  outputs?: Values;
}

export interface Search {
  input: string;
  output: string;
  inSpec: Spec;
  outSpec: Spec;
  xs: Scale;
  ys: Scale;
  start: number;
  /** A typical size of the input, for searching out from zero. */
  size: number;
  target: number;
  targetValue: number | string;
  from?: number;
  to?: number;
  tolerance?: number;
  run(x: number): Promise<RunResult>;
  /** Receives every point tried. */
  trace?: Point[];
}

const ok = (s: Sample) => !Number.isNaN(s.d);
const crosses = (a: Sample, b: Sample) => ok(a) && ok(b) && a.d * b.d < 0;

/** Distances from the start to try when no range is given, nearest first. */
function outward(q: Search): number[] {
  const { xs, inSpec, start } = q;
  if (inSpec.kind === 'date')
    return [1, 3, 7, 14, 30, 60, 120, 240, 365, 730, 1825, 3650, 10950, 36500];
  if (inSpec.kind === 'time')
    return [5, 15, 30, 60, 120, 240, 360, 480, 720, 1440].map((m) => m * MINUTE);
  if (inSpec.kind === 'datetime')
    return [0.25, 1, 3, 6, 12, 24, 72, 168, 720, 2160, 8760, 43800, 175200].map((h) => h * 3600);
  const base = Math.abs(start) || Math.abs(q.size) || 1;
  const out = [0.1, 0.25, 0.5, 0.75, 0.9].map((m) => m * base);
  for (let m = 1; m <= 1e9; m *= m < 9 ? 3 : 10) {
    out.push(m * base);
    if (m * base > xs.hi - xs.lo) break;
  }
  return xs.grain ? [...new Set([1, 2, 3, ...out.map(Math.round)])].sort((a, b) => a - b) : out;
}

/** Whether a stretch spans so many orders of magnitude that ratios suit it better. */
const wide = (lo: number, hi: number) => lo > 0 && hi / lo > 1000;

/** The point a share `t` of the way from `lo` to `hi`, by ratio. */
function between(lo: number, hi: number, t: number) {
  // Repeated square roots keep this the same in every engine.
  let [a, b, u] = [lo, hi, t];
  for (let i = 0; i < 20; i++) {
    const m = Math.sqrt(a) * Math.sqrt(b);
    if (u < 0.5) [b, u] = [m, u * 2];
    else [a, u] = [m, u * 2 - 1];
  }
  return a;
}

/** The middle of a stretch, by ratio where it spans orders of magnitude. */
function middle(lo: number, hi: number, least: number) {
  if (lo > 0 && hi / lo > 8) return Math.sqrt(lo) * Math.sqrt(hi);
  if (hi < 0 && lo / hi > 8) return -Math.sqrt(-lo) * Math.sqrt(-hi);
  if (lo <= 0 && hi >= 0 && hi - lo > 16 * least) {
    // Close in on zero by ratio from the longer side.
    if (hi >= -lo) return Math.max(least, hi / 16);
    return -Math.max(least, -lo / 16);
  }
  return lo + (hi - lo) / 2;
}

/** Spacings an input may be held to, coarsest first. */
function grids(w: number, step?: number): number[] {
  const out: number[] = step && step > 0 ? [step] : [];
  let d = 1;
  while (d * 10 <= w && d < 1e300) d *= 10;
  while (d > w && d > 1e-300) d /= 10;
  for (let i = 0; i < 4; i++, d /= 10)
    for (const m of [5, 2.5, 2, 1, 5 / 6, 2 / 3]) out.push(m * d);
  return out.filter((g) => g > 0 && g < w).sort((a, b) => b - a);
}
const onGrid = (x: number, g: number) => Math.abs(x / g - Math.round(x / g)) < 1e-6;
const toGrid = (x: number, g: number) => tidy(Math.round(x / g) * g, 14);

type End = { hit: Sample } | { jump: [Sample, Sample] } | { dead: true } | { fine: true };
type Pair = [Sample, Sample];

export async function seek(q: Search): Promise<Sought> {
  const { xs, ys, start, target, inSpec, outSpec } = q;
  const given = q.from !== undefined || q.to !== undefined;
  const both = q.from !== undefined && q.to !== undefined;
  const lo = q.from ?? xs.lo;
  const hi = q.to ?? xs.hi;
  const inside = (x: number) => Math.min(hi, Math.max(lo, x));
  const home = inside(start);
  const tried = new Map<number, Sample>();
  let refusal = '';
  const numeric = inSpec.kind === 'number';
  /** A typical size of the input. */
  const typical = Math.abs(start) || Math.abs(q.size) || 1;

  const at = async (raw: number): Promise<Sample> => {
    const x = inside(xs.grain ? snap(xs, raw) : clamp(xs, raw)) + 0;
    const known = tried.get(x);
    if (known) return known;
    const r = await q.run(x);
    const y = r.ok ? ys.at(r.outputs[q.output]) : null;
    if (!r.ok && !refusal) refusal = r.error;
    const s: Sample =
      y === null || !r.ok ? { x, d: NaN, y: NaN } : { x, y, d: y - target, outputs: r.outputs };
    tried.set(x, s);
    if (ok(s)) q.trace?.push(point(s));
    return s;
  };
  const point = (s: Sample): Point => ({ value: xs.value(s.x), result: ys.value(s.y) });
  const sorted = () => [...tried.values()].sort((a, b) => a.x - b.x);
  const valid = () => sorted().filter(ok);
  const showIn = (x: number) => precise(inSpec, xs.value(x));
  const showOut = (y: number) => precise(outSpec, ys.value(y));
  const far = (x: number) => Math.abs(x - home);

  /** How close counts as a hit anywhere. */
  const tolerance = q.tolerance ?? (ys.grain ? 0 : 1e-7 * Math.abs(target));
  const hit = (s: Sample, slack = 0) => ok(s) && Math.abs(s.d) <= Math.max(tolerance, slack);
  const nearest = () =>
    valid().reduce<Sample | undefined>(
      (best, s) =>
        !best ||
        Math.abs(s.d) < Math.abs(best.d) ||
        (Math.abs(s.d) === Math.abs(best.d) && far(s.x) < far(best.x))
          ? s
          : best,
      undefined,
    );
  const gapOf = ([a, b]: Pair) => (home < a.x ? a.x - home : home > b.x ? home - b.x : 0);
  /** Stretches between neighbouring results that lie either side of the target. */
  const brackets = () => {
    const all = valid();
    const out: Pair[] = [];
    for (let i = 1; i < all.length; i++)
      if (crosses(all[i - 1], all[i])) out.push([all[i - 1], all[i]]);
    return out.sort((p, r) => gapOf(p) - gapOf(r) || p[0].x - r[0].x);
  };

  const head = { type: 'seek' as const, input: q.input, output: q.output, target: q.targetValue };
  const range = () => {
    const all = sorted();
    return {
      from: xs.value(q.from ?? all[0]?.x ?? home),
      to: xs.value(q.to ?? all[all.length - 1]?.x ?? home),
    };
  };
  const span = () => {
    const all = sorted();
    return `${showIn(q.from ?? all[0]?.x ?? home)} to ${showIn(q.to ?? all[all.length - 1]?.x ?? home)}`;
  };
  const reached = () => {
    const all = valid().map((s) => s.y);
    return all.length ? [Math.min(...all), Math.max(...all)] : undefined;
  };
  const seen = () => {
    const r = reached();
    const c = nearest();
    return {
      ...(c ? { closest: point(c) } : {}),
      ...(r ? { reached: { low: ys.value(r[0]), high: ys.value(r[1]) } } : {}),
    };
  };

  /** Stretches already narrowed without an answer. */
  const spent: Pair[] = [];
  const isSpent = ([a, b]: Pair) => spent.some(([l, r]) => l.x <= a.x && b.x <= r.x);
  let jumped: Pair | undefined;

  /** Whether a stretch looks like a reset, running against the slope on both sides. */
  const resets = ([a, b]: Pair) => {
    const all = valid();
    const i = all.indexOf(a);
    const dir = Math.sign(b.y - a.y);
    const before = all[i - 1];
    const after = all[i + 2];
    const l = before ? Math.sign(a.y - before.y) : 0;
    const r = after ? Math.sign(after.y - b.y) : 0;
    if (l === -dir && r === -dir) return true;
    // A cycle sampled coarsely: one side runs against it and the drop dwarfs that side's slope.
    const against = (p: Sample | undefined, s: number, u: Sample, v: Sample) =>
      !!p &&
      s === -dir &&
      Math.abs(b.y - a.y) > 2 * Math.abs(v.y - u.y) * ((b.x - a.x) / (v.x - u.x));
    return (!l && against(after, r, b, after)) || (!r && against(before, l, before, a));
  };

  /** The stretch that held the answer. */
  let held: Pair | undefined;
  const found = (s: Sample): Sought => {
    const [l, r] = [Math.min(s.x, held?.[0].x ?? s.x), Math.max(s.x, held?.[1].x ?? s.x)];
    const others = brackets().filter(
      (p) =>
        !isSpent(p) &&
        (r < p[0].x || l > p[1].x) &&
        !hit(p[0], slackUsed) &&
        !hit(p[1], slackUsed) &&
        !resets(p),
    );
    const more = others.slice(0, 5).map(([a, b]) => ({ from: xs.value(a.x), to: xs.value(b.x) }));
    return {
      ...head,
      status: 'found',
      message:
        `Setting ${inSpec.label} to ${showIn(s.x)} makes ${outSpec.label} ${showOut(s.y)}.` +
        (more.length
          ? ` The target is also crossed between ${showIn(others[0][0].x)} and ${showIn(others[0][1].x)}${more.length > 1 ? ' and elsewhere' : ''}.`
          : ''),
      ...point(s),
      outputs: s.outputs,
      range: range(),
      ...(more.length ? { others: more } : {}),
    };
  };

  /** The same answer with fewer digits, when that still hits. */
  const rounded = async (s: Sample, slack: number): Promise<Sample> => {
    if (xs.grain || grid || s.x === home || s.x === 0) return s;
    for (const digits of [4, 6, 8, 10]) {
      const x = tidy(s.x, digits);
      if (x === s.x) return s;
      if (x < lo || x > hi) continue;
      try {
        const t = await at(x);
        if (hit(t, slack)) return t;
      } catch (e) {
        if (e instanceof Spent) return s;
        throw e;
      }
    }
    return s;
  };

  /** The spacing this input turned out to be held to. */
  let grid = 0;
  let pole = false;

  /** Looks for an accepted value between `a` and `b` after `x` was refused. */
  const accepted = async (a: Sample, b: Sample, x: number): Promise<Sample | undefined> => {
    const w = b.x - a.x;
    if (xs.grain) {
      for (const t of [0.5, 0.25, 0.75]) {
        const v = snap(xs, a.x + w * t);
        if (v <= a.x || v >= b.x || tried.has(v)) continue;
        const m = await at(v);
        if (ok(m)) return m;
      }
      return undefined;
    }
    const list = grids(w, inSpec.step).filter((g) => !grid || g < grid * 0.999);
    if (pole) return undefined;
    // A spacing only holds if both ends sit on it.
    if (grid && !(onGrid(a.x, grid) && onGrid(b.x, grid))) grid = 0;
    // Spacings that both ends sit on come first.
    const fits = (g: number) => (onGrid(a.x, g) ? 1 : 0) + (onGrid(b.x, g) ? 1 : 0);
    const order = [...list].sort((g, h) => fits(h) - fits(g) || h - g);
    let tries = 0;
    for (const g of order) {
      if (tries >= (grid ? 3 : 6)) break;
      const first = Math.floor(a.x / g + 1e-6) + 1;
      const last = Math.ceil(b.x / g - 1e-6) - 1;
      if (first > last) continue;
      const v = toGrid(Math.min(last, Math.max(first, Math.round(x / g))) * g, g);
      if (v <= a.x || v >= b.x || tried.has(v)) continue;
      tries++;
      const m = await at(v);
      if (ok(m)) {
        // Running away from the target on the way in means a pole, not a spacing.
        if (Math.abs(m.d) > Math.abs(m.d * a.d > 0 ? a.d : b.d)) return m;
        grid = g;
        return m;
      }
    }
    if (grid) return undefined;
    for (const t of [0.5, 0.1, 0.9]) {
      const v = t === 0.5 ? middle(a.x, b.x, typical / 100) : a.x + w * t;
      if (v <= a.x || v >= b.x || tried.has(v)) continue;
      const m = await at(v);
      if (ok(m)) return m;
    }
    return undefined;
  };

  let slackUsed = 0;

  /** Narrows a stretch that crosses the target. */
  const narrow = async (left: Sample, right: Sample): Promise<End> => {
    const end = await close(left, right);
    held = 'hit' in end ? [left, right] : undefined;
    return end;
  };
  const close = async (left: Sample, right: Sample): Promise<End> => {
    let [a, b] = [left, right];
    const width = b.x - a.x;
    const first = Math.abs(b.d - a.d);
    const small = Math.min(Math.abs(a.d), Math.abs(b.d));
    const large = Math.max(Math.abs(a.d), Math.abs(b.d));
    const origin = tried.get(home + 0);
    const ceiling = Math.min(
      Math.sqrt(small) * Math.sqrt(large),
      origin && ok(origin) ? Math.max(Math.abs(origin.d), small) : Infinity,
    );
    const least = Math.min(typical, width) / 100;
    slackUsed = 0;

    /** How far the output moves over a modest change of the input near the answer. */
    const sizeNear = () => {
      const w = b.x - a.x;
      const c = numeric ? Math.max(Math.abs(a.x), Math.abs(b.x)) : 0;
      const reach = (c > 1e-6 * typical ? c : Math.min(width, numeric ? typical : width)) / 10;
      const moved = (Math.abs(b.d - a.d) / w) * reach;
      return Number.isFinite(moved) ? Math.min(moved, ceiling) : 0;
    };
    /** Room for rounding when the target is zero. */
    const slack = () =>
      q.tolerance !== undefined || ys.grain || xs.grain || target !== 0 ? 0 : 1e-8 * sizeNear();

    let side = 0;
    let [wa, wb] = [a.d, b.d];
    let since = 0;
    let before = width;
    let done = false;
    let holes = 0;
    pole = false;
    let mark: { w: number; gap: number } | undefined;
    for (let i = 0; i < 120; i++) {
      const w = b.x - a.x;
      const gap = Math.abs(b.d - a.d);
      const scale = Math.max(Math.abs(a.x), Math.abs(b.x));
      const grain = xs.grain || grid;
      if (xs.grain && w <= xs.grain) {
        done = true;
        break;
      }
      if (!xs.grain) {
        const finest = Math.max(2e-14 * scale, a.x <= 0 && b.x >= 0 ? 1e-12 * least : 0);
        if (w <= finest || w === 0) {
          done = true;
          break;
        }
        // Both ends running away from the target as they close in is a pole.
        if (Math.abs(a.d) > 100 * Math.abs(left.d) && Math.abs(b.d) > 100 * Math.abs(right.d)) {
          pole = true;
          return { jump: [a, b] };
        }
        // A gap that holds while a narrow stretch shrinks further is a step.
        const local = Math.max(scale, least);
        if (w <= 1e-5 * local) {
          mark ??= { w, gap };
          if (
            w <= mark.w / 1000 &&
            gap > 0.9 * mark.gap &&
            gap > 100 * Math.max(tolerance, slack())
          ) {
            done = true;
            break;
          }
        }
      }
      const roomy =
        !xs.grain &&
        numeric &&
        ((a.x > 0 && b.x / a.x > 8) ||
          (b.x < 0 && a.x / b.x > 8) ||
          (a.x <= 0 && b.x >= 0 && w > 16 * least));
      let x: number;
      const t = Math.min(0.999, Math.max(0.001, wa / (wa - wb)));
      if (roomy && (i % 2 === 1 || !Number.isFinite(t) || (a.x <= 0 && b.x >= 0) || since > 1)) {
        x = middle(a.x, b.x, least);
      } else if (since >= 3 && w > before / 2) {
        x = middle(a.x, b.x, least);
        since = 0;
      } else if (i > 60 && i % 2) {
        x = middle(a.x, b.x, least);
      } else {
        // Illinois: interpolate, halving the weight of an end that stays put.
        x = a.x + w * (Number.isFinite(t) ? t : 0.5);
      }
      if (since === 0) before = w;
      since++;
      let m: Sample | undefined;
      if (xs.grain) {
        x = Math.round(x / xs.grain) * xs.grain;
        x = Math.min(b.x - xs.grain, Math.max(a.x + xs.grain, x));
      } else if (grain) {
        const g0 = Math.floor(a.x / grain + 1e-6) + 1;
        const g1 = Math.ceil(b.x / grain - 1e-6) - 1;
        x =
          g0 > g1 ? NaN : toGrid(Math.min(g1, Math.max(g0, Math.round(x / grain))) * grain, grain);
      } else if (x <= a.x || x >= b.x) {
        x = a.x + w / 2;
        if (x <= a.x || x >= b.x) {
          done = true;
          break;
        }
      }
      if (!Number.isNaN(x) && x > a.x && x < b.x) m = await at(x);
      if (!m || !ok(m)) {
        const guess = Number.isNaN(x) ? a.x + w / 2 : x;
        const held = grid;
        m = ++holes > 6 ? undefined : await accepted(a, b, guess);
        if (m && Math.abs(m.d) > Math.abs(m.d * a.d > 0 ? a.d : b.d)) {
          pole = true;
          grid = 0;
        }
        if (!m) {
          if (pole) return { jump: [a, b] };
          if (held && onGrid(a.x, held) && onGrid(b.x, held) && w < 1.5 * held)
            return { jump: [a, b] };
          grid = 0;
          return { dead: true };
        }
      }
      const room = slack();
      if (hit(m, room)) {
        slackUsed = room;
        return { hit: m };
      }
      if (m.d * a.d > 0) {
        [a, wa] = [m, m.d];
        if (side === -1) wb /= 2;
        side = -1;
      } else {
        [b, wb] = [m, m.d];
        if (side === 1) wa /= 2;
        side = 1;
      }
    }
    const c = Math.abs(a.d) <= Math.abs(b.d) ? a : b;
    const gap = Math.abs(b.d - a.d);
    if (!xs.grain && !grid) {
      // Rounding noise in the output can keep a smooth curve from landing inside the tolerance.
      const smooth = gap < 1e-3 * first;
      if (q.tolerance === undefined && !ys.grain && target === 0 && smooth) {
        const noise = 1e-7 * sizeNear();
        if (hit(c, noise)) {
          slackUsed = noise;
          return { hit: c };
        }
      }
      if (q.tolerance === undefined && !ys.grain && target === 0) {
        // Samples that began very close to zero can understate its rounding noise.
        const scale = Math.max(Math.abs(a.x), Math.abs(b.x));
        const reach = (numeric && scale > 1e-6 * typical ? scale : typical) / 10;
        const beside = valid().filter((s) => Math.abs(s.x - c.x) <= 2 * reach);
        const [u, v] = [beside[0], beside[beside.length - 1]];
        const moved = v.x > u.x ? (Math.abs(v.y - u.y) / (v.x - u.x)) * reach : 0;
        const noise = 1e-9 * moved;
        if (Number.isFinite(noise) && gap <= 2 * noise && hit(c, noise)) {
          slackUsed = Math.abs(c.d);
          return { hit: c };
        }
      }
      if (!done) throw new Spent('work');
      if (!ys.grain && smooth && gap <= 1e-6 * Math.max(Math.abs(target), sizeNear()))
        return { fine: true };
    } else if (!done && xs.grain) throw new Spent('work');
    else if (hit(c, slack())) return { hit: c };
    return { jump: [a, b] };
  };

  /** A point `t` of the way from `g` toward `n`, by ratio over long distances. */
  const toward = (g: number, n: number) => {
    const dist = Math.abs(n - g);
    const dir = Math.sign(n - g);
    if (numeric && g !== 0 && n !== 0 && g * n > 0 && Math.max(g / n, n / g) > 8)
      return Math.sign(g) * Math.sqrt(Math.abs(g)) * Math.sqrt(Math.abs(n));
    if (numeric && dist > 8 * typical) return g + dir * Math.sqrt(dist) * Math.sqrt(typical / 10);
    if (!numeric && dist > 2000 * xs.grain)
      return snap(xs, g + dir * Math.sqrt(dist * 100 * xs.grain));
    return xs.grain ? snap(xs, (g + n) / 2) : (g + n) / 2;
  };
  const fresh = () => brackets().some((p) => !isSpent(p)) || valid().some((s) => hit(s));

  /** Moves from a point with a result toward one without, looking for a crossing. */
  const edge = async (good: Sample, bad: Sample) => {
    let [g, n] = [good, bad];
    for (let i = 0; i < 14; i++) {
      let x = toward(g.x, n.x);
      if (grid) x = toGrid(x, grid);
      if (x === g.x || x === n.x) return;
      const m = await at(x);
      if (hit(m) || crosses(g, m)) return;
      if (ok(m)) g = m;
      else n = m;
    }
  };

  /** The same by halving the gap, by ratio while it is long. */
  const halve = async (good: Sample, bad: Sample) => {
    let [g, n] = [good, bad];
    for (let i = 0; i < 24; i++) {
      const long = g.x * n.x > 0 && Math.max(g.x / n.x, n.x / g.x) > 4;
      let x = long
        ? Math.sign(g.x) * Math.sqrt(Math.abs(g.x)) * Math.sqrt(Math.abs(n.x))
        : (g.x + n.x) / 2;
      if (xs.grain) x = snap(xs, x);
      else if (grid) x = toGrid(x, grid);
      if (x === g.x || x === n.x) return;
      const m = await at(x);
      if (hit(m) || crosses(g, m)) return;
      if (ok(m)) g = m;
      else n = m;
    }
  };

  /** Looks for a crossing around the closest point, in case it sits beside a peak. */
  const peak = async (l: Sample, c: Sample, r: Sample) => {
    let [a, m, b] = [l, c, r];
    for (let i = 0; i < 10; i++) {
      const left = m.x - a.x >= b.x - m.x;
      const x = left ? toward(m.x, a.x) : toward(m.x, b.x);
      const p = await at(x);
      if (p === a || p === m || p === b || !ok(p)) return;
      if (hit(p) || crosses(p, m)) return;
      if (Math.abs(p.d) < Math.abs(m.d)) [a, m, b] = left ? [a, p, m] : [m, p, b];
      else if (left) a = p;
      else b = p;
    }
  };

  // Searching outward from the start, resumable after a dead end.
  const steps = outward({ ...q, start: home === start || !numeric ? start : home || start });
  let next = 0;
  let [down, up] = [home > lo, home < hi];
  let [missDown, missUp] = [0, 0];
  let lastDown: Sample | undefined;
  let lastUp: Sample | undefined;
  let looked = false;
  const explore = async (most = Infinity) => {
    let extra = -1;
    const until = tried.size + most;
    while (next < steps.length && next <= 40 && (down || up) && tried.size < until) {
      const step = steps[next++];
      for (const dir of [-1, 1]) {
        if (dir < 0 ? !down : !up) continue;
        const x = inside(home + dir * step);
        const s = await at(x);
        const was = dir < 0 ? lastDown : lastUp;
        if (ok(s)) {
          if (dir < 0) lastDown = s;
          else lastUp = s;
          // Falling back after closing in may mean a step skipped over the answer.
          if (!looked && was && Math.abs(s.d) > Math.abs(was.d) && s.d * was.d > 0) {
            const o = tried.get(home + 0);
            if (o && ok(o) && Math.abs(was.d) < Math.abs(o.d)) {
              looked = true;
              await ahead();
            }
          }
        }
        const misses = ok(s) ? 0 : (dir < 0 ? missDown : missUp) + 1;
        const go = x !== (dir < 0 ? lo : hi) && misses < (grid ? 8 : 5);
        if (dir < 0) [down, missDown] = [go, misses];
        else [up, missUp] = [go, misses];
      }
      // Look a little further, in case the target is crossed again.
      if (extra < 0 && fresh()) {
        extra = most < Infinity && spent.length ? 0 : 1;
        if (!spent.length && !looked) await ahead();
      } else if (extra === 0) return;
      else if (extra > 0) extra--;
    }
  };
  /** Follows the slope at the start, in case a coarse step skipped over the answer. */
  const ahead = async () => {
    const all = valid();
    const o = tried.get(home + 0);
    if (!o || !ok(o)) return;
    const i = all.indexOf(o);
    const n = [all[i - 1], all[i + 1]].find((s) => s && s.y !== o.y);
    if (!n) return;
    let slope = (n.y - o.y) / (n.x - o.x);
    const dir = Math.sign(-o.d / slope);
    // Only when every crossing lies the other way or runs against this slope, as with resets.
    const plain = ([a, b]: Pair) => (b.y - a.y) * slope > 0 && (a.x - o.x) * dir > 0;
    if (valid().some((s) => hit(s)) || brackets().some(plain)) return;
    let p = o;
    for (let k = 0; k < 4; k++) {
      const unit = xs.grain || Math.abs(p.d / slope) / 10 || typical / 1000;
      let x = p.x - p.d / slope;
      if (xs.grain) x = Math.round(x / xs.grain) * xs.grain;
      if (x < lo || x > hi) return;
      let m = await at(x);
      if (m === p) m = await at(p.x + dir * unit);
      if (!ok(m) || m === p || hit(m) || crosses(m, p)) return;
      const s2 = (m.y - p.y) / (m.x - p.x);
      if (s2 * slope <= 0) return;
      [p, slope] = [m, s2];
    }
  };
  const scan = async (n: number) => {
    if (xs.grain) n = Math.min(n, Math.round((hi - lo) / xs.grain));
    for (let i = 0; i <= n; i++) {
      const x =
        i === 0
          ? lo
          : i === n
            ? hi
            : wide(lo, hi) && numeric
              ? between(lo, hi, i / n)
              : lo + ((hi - lo) * i) / n;
      await at(x);
    }
  };
  const broad =
    both &&
    (numeric
      ? hi - lo > 10 * typical || wide(lo, hi)
      : inSpec.kind === 'date'
        ? hi - lo > 800
        : inSpec.kind === 'datetime' && hi - lo > 60 * 86400);

  let fine = false;
  let cycle = null as { at: Pair; slope: number } | null;
  let narrowed = 0;
  /** Tries the crossings seen so far, nearest first. */
  const settle = async (): Promise<Sample | undefined> => {
    for (;;) {
      const exact = valid()
        .filter((s) => hit(s))
        .sort((a, b) => far(a.x) - far(b.x))[0];
      const open = brackets().filter((p) => !isSpent(p));
      const near = open.find((p) => !resets(p)) ?? open[0];
      if (exact && (!near || far(exact.x) <= gapOf(near))) {
        slackUsed = 0;
        return exact;
      }
      if (!near || narrowed >= 6) {
        if (exact) slackUsed = 0;
        return exact;
      }
      narrowed++;
      const end = await narrow(near[0], near[1]);
      if ('hit' in end) return rounded(end.hit, slackUsed);
      spent.push(near);
      if ('jump' in end) {
        jumped ??= end.jump;
        const [l, r] = end.jump;
        // Where the output runs off to infinity there is no cycle to follow.
        const flares =
          !xs.grain &&
          (pole ||
            (Math.abs(l.d) > 4 * Math.abs(near[0].d) && Math.abs(r.d) > 4 * Math.abs(near[1].d)));
        if (!cycle && !flares) {
          const slope = await follow(end.jump);
          if (slope) cycle = { at: end.jump, slope };
        }
      }
      if ('fine' in end) fine = true;
    }
  };

  /** After a reset, follows the slope away from it to where the answer may lie. */
  const follow = async ([a, b]: Pair) => {
    const all = valid();
    const drop = Math.abs(b.y - a.y);
    const aims: { p: Sample; slope: number; dir: number; x: number }[] = [];
    for (const [p, dir, known] of [
      [b, 1, all[all.indexOf(b) + 1]],
      [a, -1, all[all.indexOf(a) - 1]],
    ] as [Sample, number, Sample | undefined][]) {
      const step = xs.grain || Math.max(b.x - a.x, (Math.abs(p.x) || typical) / 100);
      let n = known;
      if (!n || Math.abs(n.y - p.y) > drop / 2 || (n.y - p.y) * dir * (b.y - a.y) >= 0) {
        if (known && (known.y - p.y) * dir * (b.y - a.y) > 0 && Math.abs(known.x - p.x) <= step)
          continue;
        n = await at(p.x + dir * step);
      }
      if (!ok(n) || n.x === p.x) continue;
      const slope = (n.y - p.y) / (n.x - p.x);
      // Only a reset runs against the slope beside it.
      if (!slope || slope * (b.y - a.y) > 0) continue;
      aims.push({ p, slope, dir, x: p.x - p.d / slope });
    }
    aims.sort((u, v) => far(u.x) - far(v.x));
    for (let { p, slope, dir } of aims.slice(0, 1)) {
      for (let k = 0; k < 4; k++) {
        const unit = xs.grain || Math.abs(p.d / slope) / 10 || typical / 1000;
        let x = p.x - p.d / slope;
        if (xs.grain) x = Math.round(x / xs.grain) * xs.grain;
        if ((x - p.x) * dir <= 0) x = p.x + dir * unit;
        if (x < lo || x > hi) break;
        let m = await at(x);
        if (m === p) m = await at(p.x + dir * unit);
        if (!ok(m) || m === p || fresh()) break;
        const s2 = (m.y - p.y) / (m.x - p.x);
        if (s2 * slope <= 0) break;
        [p, slope] = [m, s2];
      }
    }
    return aims[0]?.slope;
  };

  /** Steps through later cycles of an output that resets. */
  const cycles = async ([a, b]: Pair, slope: number) => {
    const r = reached()!;
    const period = (r[1] - r[0]) / Math.abs(slope);
    if (!(period > 0) || !Number.isFinite(period)) return undefined;
    const order = [1, -1].sort(
      (u, v) =>
        far((u > 0 ? b.x : a.x) + (u * period) / 2) - far((v > 0 ? b.x : a.x) + (v * period) / 2),
    );
    for (let c = 0; c < 6 && tried.size < 80; c++)
      for (const dir of order) {
        // Start inside the cycle and walk to the crossing.
        let x = (dir > 0 ? b.x : a.x) + dir * (c + 0.5) * period;
        if (x < lo || x > hi) continue;
        let p = await at(x);
        for (let k = 0; k < 3 && ok(p) && !hit(p); k++) {
          x = p.x - p.d / slope;
          if (xs.grain) x = Math.round(x / xs.grain) * xs.grain;
          if (x < lo || x > hi) break;
          const m = await at(x);
          if (m === p || !ok(m)) break;
          if (crosses(m, p)) {
            const pair: Pair = m.x < p.x ? [m, p] : [p, m];
            if (isSpent(pair)) break;
            const end = await narrow(pair[0], pair[1]);
            if ('hit' in end) return rounded(end.hit, slackUsed);
            spent.push(pair);
            break;
          }
          p = m;
        }
        const got = valid().find((s) => hit(s));
        if (got) return got;
      }
    return undefined;
  };

  const later = async () => (cycle ? cycles(cycle.at, cycle.slope) : undefined);

  /** Looks harder around the closest point. */
  const probe = async () => {
    const c = nearest();
    if (!c) return;
    const all = sorted();
    const i = all.indexOf(c);
    for (const n of [all[i - 1], all[i + 1]]) if (n && !ok(n)) await edge(c, n);
    const good = valid();
    const j = good.indexOf(c);
    const [l, r] = [good[j - 1], good[j + 1]];
    if (!fresh() && l && r) await peak(l, c, r);
  };

  const jump = ([a, b]: Pair): Sought => {
    const side = Math.abs(a.d) <= Math.abs(b.d) ? a : b;
    const c = nearest() ?? side;
    const [xa, xb] = apart(inSpec, xs.value(a.x), xs.value(b.x));
    const [ya, yb] = apart(outSpec, ys.value(a.y), ys.value(b.y));
    const close = !xs.grain && showIn(a.x) === showIn(b.x);
    const where = close
      ? `when ${inSpec.label} is near ${showIn(a.x)}`
      : `as ${inSpec.label} goes from ${xa} to ${xb}`;
    return {
      ...head,
      status: 'jump',
      message: `${outSpec.label} jumps from ${ya} to ${yb} ${where}, so no value gives exactly ${apart(outSpec, q.targetValue, ys.value(c.y))[0]}. The closest is ${c === a || c === b ? `${c === a ? ya : yb} at ${close ? showIn(c.x) : c === a ? xa : xb}` : `${apart(outSpec, q.targetValue, ys.value(c.y))[1]} at ${showIn(c.x)}`}.`,
      jump: { before: point(a), after: point(b) },
      closest: point(c),
      range: range(),
    };
  };

  try {
    const first = await at(home);
    if (hit(first)) return found(first);

    let got: Sample | undefined;
    if (both && !broad) {
      await scan(16);
      got = await settle();
      if (!got) got = await later();
      if (!got && !spent.length) {
        await probe();
        got = await settle();
      }
    } else {
      await explore(broad ? 36 : Infinity);
      got = await settle();
      if (!got && broad && !spent.length) {
        await explore(16);
        got = await settle();
      }
      // Every crossing so far was a dead end, so look further out.
      if (!got) got = await later();
      while (
        !got &&
        !cycle &&
        spent.length &&
        narrowed < 6 &&
        next < steps.length &&
        (down || up) &&
        tried.size < 70
      ) {
        const was = next;
        await explore(20);
        if (next === was) break;
        got = await settle();
        if (!got) got = await later();
      }
      if (!got && !spent.length) {
        await probe();
        got = await settle();
      }
      const bounded =
        !numeric || (Number.isFinite(inSpec.min ?? q.from) && Number.isFinite(inSpec.max ?? q.to));
      if (
        !got &&
        bounded &&
        (broad ||
          !valid().length ||
          (given &&
            !spent.length &&
            tried.size < 60 &&
            (Math.min(...tried.keys()) > lo || Math.max(...tried.keys()) < hi)))
      ) {
        if (broad || !valid().length || numeric) {
          await scan(broad && tried.size > 50 ? 6 : 10);
          got = await settle();
          if (!got && !spent.length && broad) {
            await probe();
            got = await settle();
          }
        }
      }
    }
    if (!got && !spent.length && numeric) {
      // Small steps toward a distant refusal may have stopped short.
      const c = nearest();
      const all = sorted();
      const i = c ? all.indexOf(c) : -1;
      try {
        for (const n of c ? [all[i - 1], all[i + 1]] : [])
          if (n && !ok(n) && Math.abs(n.x - c!.x) > typical && !fresh()) await halve(c!, n);
        if (fresh()) got = await settle();
      } catch (e) {
        if (!(e instanceof Spent)) throw e;
      }
    }
    if (got) return found(got);
    if (jumped) return jump(jumped);

    const r = reached();
    const c = nearest();
    if (!r || !c)
      return {
        ...head,
        status: 'none',
        reason: 'no_result',
        message: `No answer found. ${outSpec.label} has no value anywhere tried for ${inSpec.label} (${span()}).${refusal ? ` ${refusal}` : ''}`,
        range: range(),
      };
    if (r[0] === r[1])
      return {
        ...head,
        status: 'none',
        reason: 'flat',
        message: `No answer found. ${outSpec.label} stays at ${showOut(r[0])} everywhere tried for ${inSpec.label} (${span()}).`,
        ...seen(),
        range: range(),
      };
    if (r[0] < target && target < r[1]) {
      const [want, have] = apart(outSpec, q.targetValue, ys.value(c.y));
      return {
        ...head,
        status: 'none',
        reason: 'between',
        message: fine
          ? `No answer found. The closest value that can be computed is ${have} at ${showIn(c.x)}, which is outside the tolerance for ${want}. A larger tolerance would accept it.`
          : `No answer found. With ${inSpec.label} from ${span()}, ${outSpec.label} passes ${want} only where there is no result.${refusal ? ` ${refusal}` : ''} The closest is ${have} at ${showIn(c.x)}.`,
        ...seen(),
        range: range(),
      };
    }
    return {
      ...head,
      status: 'none',
      reason: 'out_of_reach',
      message: `No answer found. With ${inSpec.label} from ${span()}, ${outSpec.label} only reaches ${showOut(r[0])} to ${showOut(r[1])}. The closest to ${showOut(target)} is ${showOut(c.y)} at ${showIn(c.x)}.`,
      ...seen(),
      range: range(),
    };
  } catch (e) {
    if (!(e instanceof Spent)) throw e;
    if (jumped) return jump(jumped);
    const c = nearest();
    return {
      ...head,
      status: 'limit',
      message: `The search used up its work limit before finding an answer.${c ? ` The closest so far is ${showOut(c.y)} at ${showIn(c.x)}.` : ''} Try a narrower range.`,
      ...seen(),
      range: range(),
    };
  }
}

/** A value as people read it. */
const precise = (s: Spec, v: Value) => formatValue(s, typeof v === 'number' ? tidy(v, 10) : v);

/** Two values, with extra digits when they would otherwise read the same. */
export function apart(s: Spec, a: Value, b: Value): [string, string] {
  const [p, q] = [precise(s, a), precise(s, b)];
  if (p !== q || a === b || typeof a !== 'number' || typeof b !== 'number') return [p, q];
  if (s.format === 'duration') return [`${tidy(a, 10)} s`, `${tidy(b, 10)} s`];
  const fine = { ...s, integer: false, decimals: undefined };
  const gap = Math.abs(a - b);
  let decimals = 0;
  for (let g = gap; g < 10 && decimals < 20; g *= 10) decimals++;
  return [formatValue({ ...fine, decimals }, a), formatValue({ ...fine, decimals }, b)];
}
