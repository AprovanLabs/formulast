// Numbers, dates, and times on one number line, and the ranges to try along it.
import {
  DAY,
  HOUR,
  MINUTE,
  readDateTime,
  readTime,
  writeDateTime,
  writeTime,
} from '../../core/clock';
import { dayNumber, fromDayNumber, readDay } from '../../core/dates';
import { leadOf, pointerOf, withDefaults } from '../../core/evaluate';
import {
  applies,
  computedReads,
  dependsOn,
  isScalar,
  known,
  resolve,
  type Spec,
  type Value,
  type Values,
} from '../../core/fields';
import type { Specs } from '../../core/formula';

export type Subject = Pick<Specs, 'inputs' | 'outputs' | 'examples' | 'headline' | 'solve'>;

/** A field whose values lie on a line. */
export interface Scale {
  /** Smallest and largest position. */
  lo: number;
  hi: number;
  /** Distance between neighbouring positions, or 0 when any position is allowed. */
  grain: number;
  at(v: Value | undefined): number | null;
  value(x: number): number | string;
}

const FIRST_DAY = -719162;
const LAST_DAY = 2932896;

/** Drops the noise that arithmetic leaves in the last digits. */
export const tidy = (x: number, digits = 12) => {
  const y = Number(x.toPrecision(digits));
  return Number.isFinite(y) ? y + 0 : x;
};

export const clamp = (s: Scale, x: number) => Math.min(s.hi, Math.max(s.lo, x));
export const snap = (s: Scale, x: number) =>
  clamp(s, s.grain ? Math.round(x / s.grain) * s.grain + 0 : x);

/** The line a field's values lie on, or null for fields without an order. */
export function scaleOf(s: Spec, grain?: number): Scale | null {
  const text = (read: (t: string) => number | null) => (v: Value | undefined) =>
    typeof v === 'string' ? read(v) : null;
  switch (s.kind) {
    case 'number':
      return {
        lo: s.min ?? -1e100,
        hi: s.max ?? 1e100,
        grain: s.integer ? 1 : 0,
        at: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null),
        value: (x) => x + 0,
      };
    case 'date':
      return {
        lo: FIRST_DAY,
        hi: LAST_DAY,
        grain: 1,
        at: text((t) => (readDay(t) ? dayNumber(t) : null)),
        value: (x) => fromDayNumber(Math.round(x)),
      };
    case 'time':
      return {
        lo: 0,
        hi: DAY - (grain ?? 1),
        grain: grain ?? 1,
        at: text(readTime),
        value: writeTime,
      };
    case 'datetime':
      return {
        lo: FIRST_DAY * DAY,
        hi: (LAST_DAY + 1) * DAY - (grain ?? 1),
        grain: grain ?? 1,
        at: text(readDateTime),
        value: (x) => writeDateTime(x),
      };
    default:
      return null;
  }
}

/** The line an input is varied along. Times move by whole minutes unless seconds are in use. */
export function inputScale(s: Spec, ...near: unknown[]): Scale | null {
  const fine = near.some(
    (v) => typeof v === 'string' && /:\d\d:\d\d$/.test(v) && !v.endsWith(':00'),
  );
  return scaleOf(s, fine ? 1 : MINUTE);
}

/** The power of ten at or below `x`. */
function decade(x: number) {
  let d = 1;
  if (!(x > 0) || !Number.isFinite(x)) return 1;
  if (x >= 1) while (d * 10 <= x) d *= 10;
  else while (d > x) d /= 10;
  return tidy(d, 1);
}

/** The round step nearest `x`: 1, 2, 2.5, or 5 times a power of ten. */
export function roundStep(x: number) {
  const d = decade(x);
  const off = (m: number) => Math.max((m * d) / x, x / (m * d));
  return tidy([1, 2, 2.5, 5, 10].reduce((a, b) => (off(b) < off(a) ? b : a)) * d);
}

const CLOCK_STEPS = [
  1, 5, 10, 15, 30, 60, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800,
  1209600, 2592000, 7776000, 31536000,
];

/** A round step for a field. */
export function stepFor(s: Spec, sc: Scale, x: number) {
  if (s.kind === 'time' || s.kind === 'datetime' || s.format === 'duration') {
    const hit = CLOCK_STEPS.find((c) => c >= x * 0.999 && c >= sc.grain);
    if (hit && (s.format !== 'duration' || x >= 1)) return hit;
  }
  if (s.kind === 'date')
    return [1, 2, 7, 14, 30, 91, 182, 365].find((c) => c >= x * 0.999) ?? Math.ceil(x);
  const step = roundStep(x);
  return sc.grain ? Math.max(1, Math.round(step)) : step;
}

/** A stand-in for an input left empty: what an example uses, or something inside its bounds. */
export function guessFor(f: Subject, k: string, s: Spec): number {
  const sc = scaleOf(s)!;
  for (const e of f.examples) {
    const x = sc.at(e.inputs[k] as Value);
    if (x !== null && x !== 0) return clamp(sc, x);
  }
  const d = sc.at(s.default);
  if (d !== null && d !== 0) return clamp(sc, d);
  if (s.kind === 'date') return dayNumber('2027-01-01');
  if (s.kind === 'datetime') return dayNumber('2027-01-01') * DAY + 9 * HOUR;
  if (s.kind === 'time') return 9 * HOUR;
  if (sc.lo > 0 && sc.lo * 10 > sc.hi) return snap(sc, (sc.lo + sc.hi) / 2);
  const usual = s.format === 'money' ? 100 : s.format === 'duration' ? HOUR : 10;
  return snap(sc, Math.max(usual, sc.lo > 0 ? sc.lo * 10 : 0));
}

interface Range {
  from: number;
  to: number;
  step: number;
}

/** A sensible range around the current value, with a round step between `count` points. */
export function rangeFor(
  f: Subject,
  k: string,
  s: Spec,
  now: Value | undefined,
  count: number,
): Range {
  const r = roundRange(f, k, s, now, count);
  const sc = inputScale(s, now)!;
  const x = sc.at(now);
  if (x === null || x < sc.lo || x > sc.hi || (r.from <= x && x <= r.to)) return r;
  // Rounding left the current value out. Try finer steps, then anchor on the nearer bound.
  const gaps = Math.max(1, count - 1);
  const up = x > r.to;
  const end = up ? sc.hi : sc.lo;
  const room = sc.hi - sc.lo;
  if (sc.grain) {
    const step = Math.max(
      sc.grain,
      Math.floor(Math.min(r.step, room / gaps) / sc.grain) * sc.grain,
    );
    const n = Math.max(1, Math.min(gaps, Math.floor(room / step)));
    return up ? { from: end - n * step, to: end, step } : { from: end, to: end + n * step, step };
  }
  if (s.kind === 'number')
    for (let d = decade(r.step); d > r.step / 1000; d /= 10)
      for (const m of [5, 2.5, 2, 1]) {
        const step = tidy(m * d);
        if (step >= r.step) continue;
        const n = up ? Math.floor(end / step + 1e-9) - gaps : Math.ceil(end / step - 1e-9);
        const [from, to] = [tidy(n * step), tidy((n + gaps) * step)];
        if (from >= sc.lo && to <= sc.hi && from <= x && x <= to) return { from, to, step };
      }
  const width = Math.min(room, Math.max(r.to - r.from, 2 * Math.abs(end - x)));
  const step = width / gaps;
  return up
    ? { from: Math.max(sc.lo, tidy(end - width, 14)), to: end, step }
    : { from: end, to: Math.min(sc.hi, tidy(end + width, 14)), step };
}

function roundRange(f: Subject, k: string, s: Spec, now: Value | undefined, count: number): Range {
  const sc = inputScale(s, now)!;
  const x = sc.at(now);
  const gaps = Math.max(1, count - 1);
  let lo: number;
  let hi: number;
  if (s.kind === 'date') {
    const c = x ?? guessFor(f, k, s);
    [lo, hi] = [c, c + (gaps <= 7 ? gaps : gaps * 7)];
  } else if (s.kind === 'time' || s.kind === 'datetime') {
    const c = x ?? guessFor(f, k, s);
    [lo, hi] = [c, c + (s.kind === 'time' ? 6 : 12) * HOUR];
    if (hi > sc.hi) [lo, hi] = [sc.hi + sc.grain - (hi - lo), sc.hi + sc.grain];
  } else if (s.format === 'seed') {
    const c = x ?? 1;
    [lo, hi] = [c, c + gaps];
  } else if (sc.grain && sc.hi - sc.lo <= gaps) {
    [lo, hi] = [sc.lo, sc.hi];
  } else if (x === null || x === 0) {
    const g = guessFor(f, k, s);
    // Bounds that start well above zero, as for a year, call for a range around the guess.
    if (x === null && sc.lo >= g / 4 && g - sc.lo > 100 * sc.grain && g > 0) {
      const half = Math.max(gaps * sc.grain, Math.min(g - sc.lo, g / 100));
      // Centred on the guess itself, so that it is one of the values tried.
      const step = stepFor(s, sc, (2 * half) / gaps);
      const from = tidy(g - Math.floor(gaps / 2) * step, 14);
      const to = tidy(from + gaps * step, 14);
      if (from >= sc.lo && to <= sc.hi) return { from, to, step };
      [lo, hi] = [g - half, g + half];
    } else [lo, hi] = g > 0 ? [Math.max(0, sc.lo), g] : [g, Math.min(0, sc.hi)];
    if (lo === hi) [lo, hi] = [sc.lo, sc.hi];
  } else {
    // About half the value either side, centred on it.
    let step = stepFor(s, sc, Math.abs(x) / gaps);
    if (step * gaps > sc.hi - sc.lo)
      step = sc.grain
        ? Math.max(1, Math.floor((sc.hi - sc.lo) / gaps))
        : tidy((sc.hi - sc.lo) / gaps, 2);
    const at = (n: number) => tidy(n * step);
    let n = Math.round(x / step) - Math.floor(gaps / 2);
    const [least, most] = [Math.ceil(sc.lo / step - 1e-9), Math.floor(sc.hi / step + 1e-9) - gaps];
    n = Math.max(least, Math.min(most, n));
    // Stay on the same side of zero.
    if (x > 0 && n < 0) n = 0;
    if (x < 0 && n + gaps > 0) n = -gaps;
    const [from, to] = [at(n), at(n + gaps)];
    if (from >= sc.lo && to <= sc.hi && to > from && from <= x && x <= to)
      return { from, to, step };
    const half = Math.abs(x) / 2;
    [lo, hi] = [x - half, x + half];
    if (sc.grain && hi - lo < gaps) [lo, hi] = [x - gaps / 2, x + gaps / 2];
  }
  // Slide the range back inside the bounds before cutting it.
  const width = Math.min(hi - lo, sc.hi - sc.lo);
  if (lo < sc.lo) [lo, hi] = [sc.lo, sc.lo + width];
  if (hi > sc.hi) [lo, hi] = [sc.hi - width, sc.hi];
  let step = stepFor(s, sc, (hi - lo) / gaps);
  if (step * gaps > sc.hi - sc.lo && !sc.grain) step = tidy((sc.hi - sc.lo) / gaps, 2);
  const down = (v: number) => tidy(Math.floor(v / step + 1e-9) * step);
  let from = s.kind === 'date' || s.format === 'seed' ? lo : down(lo);
  if (from < sc.lo) from = tidy(from + step);
  if (s.kind === 'number' && !sc.grain && from < sc.lo) from = sc.lo;
  let to = tidy(from + step * gaps);
  if (to > sc.hi) {
    from = Math.max(sc.lo, tidy(from - step * Math.ceil((to - sc.hi) / step - 1e-9)));
    to = tidy(from + step * Math.floor((sc.hi - from) / step + 1e-9));
  }
  if (to <= from) return { from: sc.lo, to: sc.hi, step: tidy((sc.hi - sc.lo) / gaps) };
  return { from, to, step };
}

/** The values conditions on inputs are judged by. Outputs not known yet leave theirs open. */
export const judged = (f: Subject, inputs: Partial<Values>, outputs?: Partial<Values>): Values => ({
  ...known(f.inputs, outputs),
  ...withDefaults(f.inputs, inputs, outputs),
});

/** Whether an input applies with these inputs and, once known, their outputs. */
export const inUse = (f: Subject, k: string, inputs: Partial<Values>, outputs?: Partial<Values>) =>
  !f.inputs[k].when || applies(f.inputs[k], judged(f, inputs, outputs));

/** Whether an input's use depends, directly or through other inputs, on an output. */
export function awaits(f: Subject, k: string): boolean {
  const late = computedReads(f.inputs);
  if (!late.length) return false;
  const seen = new Set<string>();
  const walk = (d: string): boolean => {
    if (late.includes(d)) return true;
    if (seen.has(d) || !Object.hasOwn(f.inputs, d)) return false;
    seen.add(d);
    return dependsOn(f.inputs[d]).some(walk);
  };
  return walk(k);
}

/** Inputs a sweep can vary from these values, the most useful first. */
export function sweepable(f: Subject, inputs: Values, outputs?: Partial<Values>): string[] {
  const now = judged(f, inputs, outputs);
  const rank = (k: string) => {
    const s = resolve(f.inputs[k], now);
    const empty = inputs[k] === null || inputs[k] === undefined;
    const kind =
      s.format === 'seed'
        ? 3
        : s.kind === 'number'
          ? 0
          : scaleOf(s)
            ? 1
            : s.kind === 'choice' || s.kind === 'boolean'
              ? 2
              : 4;
    return kind + (empty ? 10 : 0) + (s.advanced ? 5 : 0);
  };
  return Object.keys(f.inputs)
    .filter((k) => isScalar(f.inputs[k]) && applies(f.inputs[k], now))
    .sort((a, b) => rank(a) - rank(b));
}

/** Inputs goal seek can adjust from these values, the most useful first. */
export function adjustable(f: Subject, inputs: Values, outputs?: Partial<Values>): string[] {
  return sweepable(f, inputs, outputs).filter(
    (k) => scaleOf(f.inputs[k]) && f.inputs[k].format !== 'seed' && inputs[k] !== null,
  );
}

/** Outputs worth following, the leading one first. */
export function followable(f: Subject, inputs: Values, outputs: Partial<Values> = {}): string[] {
  const skip = pointerOf(f);
  const keys = Object.keys(f.outputs).filter((k) => k !== skip && !f.outputs[k].hidden);
  const lead = leadOf(f, inputs, outputs);
  return lead && keys.includes(lead) ? [lead, ...keys.filter((k) => k !== lead)] : keys;
}

/** Outputs goal seek can aim at, numbers before dates and times. */
export function targets(f: Subject, inputs: Values, outputs: Partial<Values> = {}): string[] {
  const keys = followable(f, inputs, outputs).filter(
    (k) => scaleOf(f.outputs[k]) && outputs[k] !== null,
  );
  return [
    ...keys.filter((k) => f.outputs[k].kind === 'number'),
    ...keys.filter((k) => f.outputs[k].kind !== 'number'),
  ];
}
