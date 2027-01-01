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
  reason?: 'out_of_reach' | 'flat' | 'no_result';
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

export async function seek(q: Search): Promise<Sought> {
  const { xs, ys, start, target, inSpec, outSpec } = q;
  const given = q.from !== undefined || q.to !== undefined;
  const lo = q.from ?? xs.lo;
  const hi = q.to ?? xs.hi;
  const inside = (x: number) => Math.min(hi, Math.max(lo, x));
  const home = inside(start);
  const tried = new Map<number, Sample>();
  let refusal = '';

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

  /** How far the output moves near the start, which sets the tolerance for targets near 0. */
  let spread = 0;
  /** How close counts as a hit. */
  const tolerance = () => {
    if (q.tolerance !== undefined) return q.tolerance;
    if (ys.grain) return 0;
    return Math.max(1e-7 * Math.abs(target), 1e-8 * spread);
  };
  const hit = (s: Sample) => ok(s) && Math.abs(s.d) <= tolerance();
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
  const brackets = () => {
    const all = sorted();
    const out: [Sample, Sample][] = [];
    for (let i = 1; i < all.length; i++)
      if (crosses(all[i - 1], all[i])) out.push([all[i - 1], all[i]]);
    const gap = ([a, b]: [Sample, Sample]) =>
      home < a.x ? a.x - home : home > b.x ? home - b.x : 0;
    return out.sort((p, r) => gap(p) - gap(r) || p[0].x - r[0].x);
  };

  const head = { type: 'seek' as const, input: q.input, output: q.output, target: q.targetValue };
  const range = () => {
    const all = sorted();
    return given
      ? { from: xs.value(lo), to: xs.value(hi) }
      : { from: xs.value(all[0]?.x ?? home), to: xs.value(all[all.length - 1]?.x ?? home) };
  };
  const span = () => {
    const all = sorted();
    return given
      ? `${showIn(lo)} to ${showIn(hi)}`
      : `${showIn(all[0]?.x ?? home)} to ${showIn(all[all.length - 1]?.x ?? home)}`;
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

  let others: [Sample, Sample][] = [];
  const found = (s: Sample): Sought => {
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
  const rounded = async (s: Sample): Promise<Sample> => {
    if (xs.grain || s.x === home || s.x === 0) return s;
    for (const digits of [4, 6, 8, 10]) {
      const x = tidy(s.x, digits);
      if (x === s.x) return s;
      if (x < lo || x > hi) continue;
      try {
        const t = await at(x);
        if (hit(t)) return t;
      } catch (e) {
        if (e instanceof Spent) return s;
        throw e;
      }
    }
    return s;
  };

  type End = { hit: Sample } | { jump: [Sample, Sample] } | { dead: true };

  /** Narrows a stretch that crosses the target. */
  const narrow = async (left: Sample, right: Sample): Promise<End> => {
    let [a, b] = [left, right];
    const first = Math.abs(b.d - a.d);
    spread = Math.min(Math.abs(a.d), Math.abs(b.d)) * 2;
    if (hit(a)) return { hit: a };
    if (hit(b)) return { hit: b };
    const width = b.x - a.x;
    const scale = Math.max(Math.abs(a.x), Math.abs(b.x));
    let side = 0;
    let [wa, wb] = [a.d, b.d];
    let since = 0;
    let before = width;
    for (let i = 0; i < 80; i++) {
      const w = b.x - a.x;
      const gap = Math.abs(b.d - a.d);
      if (xs.grain ? w <= xs.grain : w <= Math.max(1e-13 * scale, 1e-12 * width)) break;
      // A gap that holds while the stretch shrinks a millionfold is a step.
      if (!xs.grain && w <= 1e-7 * width && gap > 0.5 * first) break;
      if (!Number.isFinite(gap) && w <= 1e-9 * width) break;
      if (!xs.grain && w <= 1e-10 * width && gap > 100 * tolerance()) break;
      let x: number;
      if (wide(a.x, b.x)) x = between(a.x, b.x, 0.5);
      else if (since >= 3 && w > before / 2) {
        x = a.x + w / 2;
        since = 0;
      } else {
        // Illinois: interpolate, halving the weight of an end that stays put.
        const t = Math.min(0.999, Math.max(0.001, wa / (wa - wb)));
        x = a.x + w * (Number.isFinite(t) ? t : 0.5);
      }
      if (since === 0) before = w;
      since++;
      if (xs.grain) {
        x = Math.round(x / xs.grain) * xs.grain;
        x = Math.min(b.x - xs.grain, Math.max(a.x + xs.grain, x));
      } else if (x <= a.x || x >= b.x) {
        x = a.x + w / 2;
        if (x <= a.x || x >= b.x) break;
      }
      const m = await at(x);
      if (hit(m)) return { hit: m };
      if (!ok(m)) return { dead: true };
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
    return { jump: [a, b] };
  };

  /** Moves from a point with a result toward one without, looking for a crossing. */
  const edge = async (good: Sample, bad: Sample) => {
    let [g, n] = [good, bad];
    for (let i = 0; i < 8; i++) {
      const x = xs.grain ? snap(xs, (g.x + n.x) / 2) : (g.x + n.x) / 2;
      if (x === g.x || x === n.x) return;
      const m = await at(x);
      if (hit(m) || crosses(g, m)) return;
      if (ok(m)) g = m;
      else n = m;
    }
  };

  try {
    const first = await at(home);
    if (hit(first)) return found(first);

    if (given) {
      const n = xs.grain ? Math.min(16, (hi - lo) / xs.grain) : 16;
      for (let i = 0; i <= n; i++) {
        const x =
          i === 0
            ? lo
            : i === n
              ? hi
              : wide(lo, hi) && inSpec.kind === 'number'
                ? between(lo, hi, i / n)
                : lo + ((hi - lo) * i) / n;
        await at(x);
      }
    } else {
      let [down, up] = [true, true];
      let [missDown, missUp] = [0, 0];
      let extra = -1;
      const steps = outward(q);
      for (const [i, step] of steps.entries()) {
        for (const dir of [-1, 1]) {
          if (dir < 0 ? !down : !up) continue;
          const x = inside(home + dir * step);
          const s = await at(x);
          const misses = ok(s) ? 0 : (dir < 0 ? missDown : missUp) + 1;
          const go = x !== (dir < 0 ? lo : hi) && misses < 4;
          if (dir < 0) [down, missDown] = [go, misses];
          else [up, missUp] = [go, misses];
        }
        // Look a little further, in case the target is crossed again.
        if (extra < 0 && (brackets().length || valid().some(hit))) extra = 1;
        else if (extra === 0) break;
        else if (extra > 0) extra--;
        if ((!down && !up) || i > 40) break;
      }
      // Nothing nearby gave a result, so try across the whole range.
      if (
        !valid().length &&
        inSpec.kind === 'number' &&
        Number.isFinite(inSpec.min) &&
        Number.isFinite(inSpec.max)
      )
        for (let i = 0; i <= 8; i++) await at(lo + ((hi - lo) * i) / 8);
    }

    const near0 = valid()
      .sort((a, b) => far(a.x) - far(b.x))
      .slice(0, 5)
      .map((s) => s.y);
    if (near0.length) spread = Math.max(...near0) - Math.min(...near0);
    if (!Number.isFinite(spread)) spread = 0;
    const exact = valid()
      .filter(hit)
      .sort((a, b) => far(a.x) - far(b.x))[0];
    let list = brackets();
    if (exact) {
      const near = list[0];
      const gap = near ? Math.min(far(near[0].x), far(near[1].x)) : Infinity;
      if (far(exact.x) <= gap) {
        others = list;
        return found(exact);
      }
    }

    if (!list.length) {
      // The crossing may lie just past the last point that gave a result.
      const c = nearest();
      if (c) {
        const all = sorted();
        const i = all.indexOf(c);
        for (const n of [all[i - 1], all[i + 1]]) if (n && !ok(n)) await edge(c, n);
        // Or at a peak between two points.
        const [l, r] = [all[i - 1], all[i + 1]];
        if (!brackets().length && l && r && ok(l) && ok(r)) await peak(l, c, r);
        list = brackets();
        const got = valid().find(hit);
        if (got && !list.length) return found(got);
      }
    }

    let jumped: [Sample, Sample] | undefined;
    for (const [i, [a, b]] of list.slice(0, 4).entries()) {
      const end = await narrow(a, b);
      if ('hit' in end) {
        others = list.filter((_, j) => j !== i);
        return found(await rounded(end.hit));
      }
      if ('jump' in end) jumped ??= end.jump;
    }

    if (jumped) {
      const [a, b] = jumped;
      const c = Math.abs(a.d) <= Math.abs(b.d) ? a : b;
      const [xa, xb] = apart(inSpec, xs.value(a.x), xs.value(b.x));
      const [ya, yb] = apart(outSpec, ys.value(a.y), ys.value(b.y));
      const close = !xs.grain && showIn(a.x) === showIn(b.x);
      const where = close
        ? `when ${inSpec.label} is near ${showIn(a.x)}`
        : `as ${inSpec.label} goes from ${xa} to ${xb}`;
      return {
        ...head,
        status: 'jump',
        message: `${outSpec.label} jumps from ${ya} to ${yb} ${where}, so no value gives exactly ${apart(outSpec, q.targetValue, ys.value(c.y))[0]}. The closest is ${c === a ? ya : yb} at ${close ? showIn(c.x) : c === a ? xa : xb}.`,
        jump: { before: point(a), after: point(b) },
        closest: point(c),
        range: range(),
      };
    }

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
    const c = nearest();
    return {
      ...head,
      status: 'limit',
      message: `The search used up its work limit before finding an answer.${c ? ` The closest so far is ${showOut(c.y)} at ${showIn(c.x)}.` : ''} Try a narrower range.`,
      ...seen(),
      range: range(),
    };
  }

  /** Looks for a crossing around the closest point, in case it sits beside a peak. */
  async function peak(l: Sample, c: Sample, r: Sample) {
    let [a, m, b] = [l, c, r];
    for (let i = 0; i < 6; i++) {
      const left = m.x - a.x >= b.x - m.x;
      const x = left ? (a.x + m.x) / 2 : (m.x + b.x) / 2;
      const p = await at(x);
      if (p === a || p === m || p === b || !ok(p)) return;
      if (hit(p) || crosses(p, m)) return;
      if (Math.abs(p.d) < Math.abs(m.d)) [a, m, b] = left ? [a, p, m] : [m, p, b];
      else if (left) a = p;
      else b = p;
    }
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
