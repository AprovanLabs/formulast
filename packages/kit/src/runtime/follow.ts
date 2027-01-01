// How inputs move when one they depend on changes, in the form and in links.
import { countOf, initialInputs, problem, resolved, withDefaults } from '../core/evaluate';
import {
  applies,
  dependsOn,
  type Grid,
  holdsNull,
  inOrder,
  isSometimes,
  known,
  type Row,
  readsOf,
  resolve,
  type Scalar,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import type { Solve } from '../core/formula';
import { converts, followers, moved, mover } from './convert';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface Form {
  inputs: Record<string, Spec>;
  examples: { inputs: Partial<Values> }[];
  solve?: Solve;
  /** Outputs of the last run, for conditions that read them. */
  computed?: Values;
}

const hollow = (s: Spec, v: Value | undefined) =>
  (v === null && !holdsNull(s)) ||
  v === undefined ||
  ((s.kind === 'list' || s.kind === 'table') && Array.isArray(v) && !v.length) ||
  (s.kind === 'grid' && !(v as Grid).rows?.length);

const each = (v: Value, f: (x: number) => number): Value =>
  typeof v === 'number' && Number.isFinite(v) ? f(v) : v;

/** A value carried from one state of its field to another. */
function carry(
  base: Spec,
  v: Value,
  before: Partial<Values>,
  after: Partial<Values>,
  convert = true,
  /** Converts cells that sit at their default too. */
  whole = false,
): { value: Value; moved: boolean } {
  const [was, is] = [resolve(base, before), resolve(base, after)];
  const one = (b: Spec, w: Spec, i: Spec) => {
    const m = convert ? mover(b, w, i, before, after) : null;
    return m && ((x: number) => moved(x, m, i));
  };
  if (base.kind === 'number') {
    const m = one(base, was, is);
    return m ? { value: each(v, m), moved: true } : { value: v, moved: false };
  }
  if (base.of?.follows && v) {
    const m = one(base.of, was.of!, is.of!);
    if (!m) return { value: v, moved: false };
    if (Array.isArray(v)) return { value: v.map((x: any) => each(x, m)) as Value, moved: true };
    const g = v as Grid;
    return {
      value: { ...g, rows: g.rows.map((r) => r.map((x) => each(x, m))) } as Value,
      moved: true,
    };
  }
  if (base.columns && Array.isArray(v) && was !== is) {
    let any = false;
    let rows = v as Row[];
    for (const c of Object.keys(base.columns)) {
      const [w, i] = [was.columns![c], is.columns![c]];
      if (!base.columns[c].follows) continue;
      const m = one(base.columns[c], w, i);
      const fresh = i.default !== undefined && !same(w.default, i.default);
      if (!m && !fresh) continue;
      any = true;
      rows = rows.map((r) => {
        const x = r[c];
        if (fresh && !(whole && m) && same(x, w.default)) return { ...r, [c]: i.default as Scalar };
        const y = m ? (each(x, m) as Scalar) : x;
        return { ...r, [c]: fresh && problem(i, y) ? (i.default as Scalar) : y };
      });
    }
    return { value: rows, moved: any };
  }
  return { value: v, moved: false };
}

/** Whether two states of a field measure the same thing the same way. */
const alike = (a: Spec, b: Spec): boolean =>
  a.label === b.label &&
  a.unit === b.unit &&
  (a.format ?? 'plain') === (b.format ?? 'plain') &&
  a.currency === b.currency &&
  (!a.of || alike(a.of, b.of!)) &&
  Object.keys(a.columns ?? {}).every((c) => alike(a.columns![c], b.columns![c]));

/** A value for an input that just appeared empty, from an example that uses it. */
function seed(form: Form, k: string, now: Values): Value | undefined {
  const s = form.inputs[k];
  const deps = dependsOn(s);
  const is = resolve(s, now);
  const all = form.examples.map((e) => withDefaults(form.inputs, e.inputs));
  const on = (r: Values) => applies(s, { ...known(form.inputs), ...r });
  const runs = all.filter((r) => on(r) && !hollow(s, r[k]));
  const near = runs.find((r) => deps.every((d) => r[d] === now[d]));
  if (!isSometimes(s)) {
    // Left blank, an optional input may mean "automatic", as it does when the form opens
    // with it blank in this same mode. Only a needed input borrows from another unit.
    const [open] = all;
    if (
      s.optional &&
      open?.[k] === null &&
      on(open) &&
      readsOf(s.when).every((d) => open[d] === now[d])
    )
      return undefined;
    return (near ?? (s.follows ? undefined : runs[0]))?.[k];
  }
  if (near) return near[k];
  for (const r of runs) {
    const was = resolve(s, r);
    if (alike(was, is)) {
      if (!problem(is, r[k])) return r[k];
      continue;
    }
    if (!converts(form.inputs, r, now)) continue;
    const c = carry(s, r[k], r, now);
    if (c.moved && !problem(is, c.value)) return c.value;
  }
  return undefined;
}

/** A table whose left-out cells hold the defaults the run will use. */
function completed(s: Spec | undefined, v: Value, now: Values): Value {
  if (s?.kind !== 'table' || !Array.isArray(v)) return v;
  const cols = Object.entries(resolve(s, now).columns!).filter(
    ([, c]) => c.default !== undefined || c.optional,
  );
  const gaps = (r: Row) => !!r && typeof r === 'object' && cols.some(([c]) => r[c] === undefined);
  if (!(v as Row[]).some(gaps)) return v;
  return (v as Row[]).map((r) => {
    if (!gaps(r)) return r;
    const out = { ...r };
    for (const [c, col] of cols) if (out[c] === undefined) out[c] = blank(col);
    return out;
  });
}

/** The inputs a form opens with, given some beyond the first example's. */
export function opening(form: Form, given: Partial<Values> = {}): Values {
  const now: Values = { ...initialInputs(form), ...(given as Values) };
  for (const k of Object.keys(given))
    now[k] = completed(form.inputs[k], now[k], { ...known(form.inputs), ...now });
  return now;
}

/** The values conditions are judged by. */
const judged = (inputs: Record<string, Spec>, values: Values, outputs?: Values): Values => ({
  ...known(inputs, outputs),
  ...withDefaults(inputs, values, outputs),
});

/**
 * The form as it stands: each field resolved, and the names of those that apply. A hidden
 * field keeps its value here but counts as its default for fields that depend on it.
 */
export function formOf(inputs: Record<string, Spec>, values: Values, outputs?: Values) {
  if (!Object.keys(inputs).some((k) => dependsOn(inputs[k]).length))
    return { specs: inputs, keys: Object.keys(inputs) };
  const now = judged(inputs, values, outputs);
  return {
    specs: resolved({ inputs, outputs: {} }, now, outputs).inputs,
    keys: Object.keys(inputs).filter((k) => applies(inputs[k], now)),
  };
}

/** Fills inputs that computed conditions have just revealed. */
export function reveal(form: Form, values: Values, before: Values | undefined): Values {
  const was = formOf(form.inputs, values, before).keys;
  const is = formOf(form.inputs, values, form.computed).keys;
  let next = values;
  for (const k of is) {
    if (was.includes(k) || !hollow(form.inputs[k], values[k])) continue;
    if (form.solve?.inputs.includes(k)) continue;
    const v = seed(form, k, judged(form.inputs, values, form.computed));
    if (v !== undefined) next = { ...next, [k]: v };
  }
  return next;
}

/** Equal, give or take the rounding of a conversion. */
const near = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) <= 1e-4 * Math.max(Math.abs(a), Math.abs(b))
    : same(a, b);

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Whether a person has changed any number this switch converts, so that all of them should
 * convert together. Untouched numbers hold their default or what the opening form leads to.
 */
function edited(form: Form, k: string, before: Values, after: Values): boolean {
  const { inputs } = form;
  const group = followers(inputs).filter(({ key, spec }) => {
    if (key === k || spec.kind !== 'number' || !applies(inputs[key], before)) return false;
    const [was, is] = [resolve(spec, before), resolve(spec, after)];
    return !was.off && !!mover(spec, was, is, before, after);
  });
  // Without a new default to choose, every number converts either way.
  const fresh = group.some(({ key, spec }) => {
    const top = inputs[key];
    const [a, b] = [spec, top].map((s) => [resolve(s, before).default, resolve(s, after).default]);
    return [a, b].some(([w, i]) => i !== undefined && !same(w, i));
  });
  if (!fresh) return false;

  const keys = new Set(group.map((g) => g.key));
  const controls = new Set(Object.keys(inputs).flatMap((d) => dependsOn(inputs[d])));
  let ref = initialInputs(form);
  for (const c of inOrder(inputs))
    if (controls.has(c) && !keys.has(c) && before[c] !== undefined && !same(ref[c], before[c]))
      ref = step(form, ref, c, before[c], [], false, true);

  for (const key of keys) {
    const parts = group.filter((g) => g.key === key);
    const [v, r] = [before[key], ref[key]];
    const top = inputs[key];
    if (top.kind === 'number') {
      if (num(v) && !near(v, r) && !near(v, resolve(top, before).default)) return true;
    } else if (top.columns) {
      const rows = Array.isArray(v) ? (v as Row[]) : [];
      const base = Array.isArray(r) ? (r as Row[]) : [];
      const cols = parts.map((g) => g.part!);
      const kept =
        rows.length === base.length &&
        rows.every((row, i) => cols.every((c) => near(row?.[c] ?? null, base[i]?.[c] ?? null)));
      const plain = rows.every((row) =>
        parts.every(({ part, spec }) => {
          const x = row?.[part!];
          return !num(x) || near(x, resolve(spec, before).default);
        }),
      );
      if (!kept && !plain) return true;
    } else {
      const flat = (x: Value) =>
        (Array.isArray(x) ? x : ((x as Grid)?.rows ?? []).flat()) as unknown[];
      const [xs, ys] = [flat(v), flat(r)];
      if (xs.some(num) && (xs.length !== ys.length || xs.some((x, i) => !near(x, ys[i]))))
        return true;
    }
  }
  return false;
}

/**
 * The values after a person sets one. Fields that follow it move to their new defaults or
 * convert to their new units, and filling one too many of a `solve` group clears the one
 * touched longest ago.
 */
export function edit(
  form: Form,
  old: Values,
  k: string,
  v: Value,
  touched: string[] = [],
  /** For links: takes every new default and leaves revealed optional inputs blank. */
  link = false,
): Values {
  return step(form, old, k, v, touched, link, false);
}

function step(
  form: Form,
  old: Values,
  k: string,
  v: Value,
  touched: string[],
  link: boolean,
  /** Moves untouched values to their new defaults whatever else changed. */
  plain: boolean,
): Values {
  const next: Values = {
    ...old,
    [k]: link ? v : completed(form.inputs[k], v, { ...known(form.inputs, form.computed), ...old }),
  };
  const group = form.solve;
  const extra = known(form.inputs, form.computed);
  const count = countOf(form, next);
  if (group && count > 0) {
    const filling = group.inputs.includes(k) && old[k] === null && v !== null;
    const others = group.inputs.filter(
      (o) =>
        (!filling || o !== k) && next[o] !== null && applies(form.inputs[o], { ...extra, ...next }),
    );
    const room = filling
      ? others.length - (others.length >= count ? 1 : 0)
      : count < countOf(form, old)
        ? count
        : others.length;
    const age = (o: string) => touched.indexOf(o);
    while (others.length > Math.max(0, room)) {
      // Among untouched fields the last one goes.
      const drop = others.reduce((a, b) => (age(b) <= age(a) ? b : a));
      next[drop] = null;
      others.splice(others.indexOf(drop), 1);
    }
  }
  const order = inOrder(form.inputs).filter((d) => d !== k);
  const before = { ...extra, ...old };
  // Whether to convert depends on every field this edit reaches, so settle those first.
  const reach: Values = { ...extra, ...next };
  for (const d of order) {
    const s = form.inputs[d];
    if (!s.follows || (s.kind !== 'choice' && s.kind !== 'boolean')) continue;
    const [was, is] = [resolve(s, before), resolve(s, reach)];
    if (is.default === undefined || same(was.default, is.default)) continue;
    if (link || same(reach[d], was.default) || problem(is, reach[d])) reach[d] = is.default;
  }
  const convert = converts(form.inputs, before, reach);
  // Once one number is changed, those still at a default convert with it, since the other
  // defaults are often rounded and would no longer agree.
  const whole = convert && !link && !plain && edited(form, k, before, reach);
  for (const d of order) {
    const s: Spec = form.inputs[d];
    if (!dependsOn(s).some((c) => !same(old[c], next[c]))) continue;
    const after = { ...extra, ...next };
    const [was, is] = [resolve(s, before), resolve(s, after)];
    const fresh = is.default !== undefined && !same(was.default, is.default);
    const c = whole ? carry(s, next[d], before, after, convert, true) : undefined;
    if (fresh && (link || (!c?.moved && same(next[d], was.default)))) next[d] = is.default!;
    else {
      next[d] = (c ?? carry(s, next[d], before, after, convert)).value;
      if (fresh && problem(is, next[d])) next[d] = is.default!;
    }
    if (s.when && !applies(s, before) && applies(s, after) && hollow(s, next[d])) {
      if (group?.inputs.includes(d)) continue;
      // Older links leave out blank inputs, so a link fills only what can't stay blank.
      if (link && !isSometimes(s)) continue;
      const v0 = seed(form, d, after);
      if (v0 !== undefined) next[d] = v0;
      else if (s.kind === 'boolean' && isSometimes(s)) next[d] = false;
    }
    if (is.columns && Array.isArray(next[d])) {
      const shown = Object.keys(is.columns).filter(
        (c) => was.columns![c].off && !is.columns![c].off && isSometimes(is.columns![c]),
      );
      if (shown.length) {
        const from = form.examples
          .flatMap((e) => (Array.isArray(e.inputs[d]) ? (e.inputs[d] as Row[]) : []))
          .filter((r) => shown.every((c) => (r[c] ?? null) !== null));
        next[d] = (next[d] as Row[]).map((r, i) => {
          const row = { ...r };
          for (const c of shown)
            if ((row[c] ?? null) === null)
              row[c] = from[i % Math.max(1, from.length)]?.[c] ?? blank(is.columns![c]);
          return row;
        });
      }
    }
  }
  return next;
}

/** The value of an empty cell. */
export const blank = (s: Spec): Scalar | null =>
  s.default !== undefined
    ? (s.default as Scalar)
    : s.optional
      ? null
      : s.kind === 'number'
        ? Math.min(s.max ?? 0, Math.max(s.min ?? 0, 0))
        : s.kind === 'boolean'
          ? false
          : s.kind === 'choice'
            ? Object.keys(s.options!)[0]
            : s.kind === 'date'
              ? '2027-01-01'
              : s.kind === 'time'
                ? '09:00'
                : s.kind === 'datetime'
                  ? '2027-01-01T09:00'
                  : s.kind === 'zone'
                    ? 'UTC'
                    : '';
