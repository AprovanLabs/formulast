// How the form changes its values. Kept apart from React so it can be tested alone.
import { problem, resolved, withDefaults } from '../core/evaluate';
import {
  applies,
  dependsOn,
  inOrder,
  resolve,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import type { Solve } from '../core/formula';

/** What a person typed, read as a number. Accepts 1,200 and $5 and 6%. */
export function readNumber(text: string): number {
  const t = text
    .trim()
    .replace(/[,$%\s_]/g, '')
    .replace(/^−/, '-');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
}

const GROUPED = /^[-−+]?\$?\d{1,3}(,\d{3})+(\.\d+)?%?$/;

/**
 * Numbers typed as a list. Commas separate them, unless the list is also split another way
 * ("1,200; 3,400" or "1,200, 3,400") and every bare comma groups thousands.
 */
export function readNumbers(text: string): number[] {
  const cut = (t: string, by: RegExp) => t.split(by).filter(Boolean);
  const outer = /[;\s]+|,\s+|,$/g;
  const parts = cut(text.trim(), outer).map((p) => p.replace(/,$/, ''));
  const inner = parts.filter((p) => p.includes(','));
  const grouped = parts.length > 1 && inner.length > 0 && inner.every((p) => GROUPED.test(p));
  return (grouped ? parts : cut(text, /[\s,;]+/)).map(readNumber);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface Form {
  inputs: Record<string, Spec>;
  examples: { inputs: Partial<Values> }[];
  solve?: Solve;
}

/** A value for an input that just appeared empty, from an example that uses it. */
function seed(form: Form, k: string, now: Values): Value | undefined {
  const s = form.inputs[k];
  const deps = dependsOn(s);
  const runs = form.examples
    .map((e) => withDefaults(form.inputs, e.inputs))
    .filter((r) => applies(s, r) && r[k] !== null);
  const near = runs.find((r) => deps.every((d) => r[d] === now[d]));
  return (near ?? (s.follows ? undefined : runs[0]))?.[k];
}

/**
 * The form as it stands: each field resolved, and the names of those that apply. A hidden
 * field keeps its value here but counts as its default for fields that depend on it.
 */
export function formOf(inputs: Record<string, Spec>, values: Values) {
  if (!Object.keys(inputs).some((k) => dependsOn(inputs[k]).length))
    return { specs: inputs, keys: Object.keys(inputs) };
  const now = withDefaults(inputs, values);
  return {
    specs: resolved({ inputs, outputs: {} }, now).inputs,
    keys: Object.keys(inputs).filter((k) => applies(inputs[k], now)),
  };
}

/**
 * The values after a person sets one. Fields that follow it move to their new defaults, and
 * filling one too many of a `solve` group clears the one touched longest ago.
 */
export function edit(form: Form, old: Values, k: string, v: Value, touched: string[] = []): Values {
  const next: Values = { ...old, [k]: v };
  const group = form.solve;
  if (group?.inputs.includes(k) && old[k] === null && v !== null) {
    const others = group.inputs.filter(
      (o) => o !== k && next[o] !== null && applies(form.inputs[o], next),
    );
    if (others.length >= group.count) {
      const age = (o: string) => touched.indexOf(o);
      // Among untouched fields the last one goes.
      const drop = others.reduce((a, b) => (age(b) <= age(a) ? b : a));
      next[drop] = null;
    }
  }
  for (const d of inOrder(form.inputs)) {
    const s: Spec = form.inputs[d];
    if (d === k || !dependsOn(s).some((c) => !same(old[c], next[c]))) continue;
    const [was, is] = [resolve(s, old), resolve(s, next)];
    if (is.default !== undefined && !same(was.default, is.default)) {
      if (same(next[d], was.default) || problem(is, next[d])) next[d] = is.default;
    }
    if (s.when && !applies(s, old) && applies(s, next) && next[d] === null) {
      if (group?.inputs.includes(d)) continue;
      const v0 = seed(form, d, next);
      if (v0 !== undefined) next[d] = v0;
    }
  }
  return next;
}
