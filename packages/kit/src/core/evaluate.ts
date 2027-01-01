import { readDay } from './dates';
import {
  applies,
  inOrder,
  isRequired,
  isScalar,
  maxItems,
  maxText,
  resolve,
  resolveAll,
  type Spec,
  type Value,
  type Values,
} from './fields';
import { type Formula, type Outcome, Refused, type Specs } from './formula';

const has = (o: object, k: string) => Object.hasOwn(o, k);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const fallback = (s: Spec): Value => (s.default === undefined ? null : s.default);
const cellOf = (s: Spec, v: unknown) => (v === undefined && !isRequired(s) ? fallback(s) : v);

/** What is wrong with one value, or null. Bounds apply to inputs only. */
export function problem(s: Spec, v: unknown, bounded = true): string | null {
  if (v === null) return s.optional ? null : 'needs a value';
  switch (s.kind) {
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return 'must be a number';
      if (s.integer && !Number.isInteger(v)) return 'must be a whole number';
      if (bounded && s.min !== undefined && v < s.min) return `must be at least ${s.min}`;
      if (bounded && s.max !== undefined && v > s.max) return `must be at most ${s.max}`;
      return null;
    case 'text':
      if (typeof v !== 'string') return 'must be text';
      if (bounded && v.length > maxText(s)) return `must be at most ${maxText(s)} characters`;
      return null;
    case 'boolean':
      return typeof v === 'boolean' ? null : 'must be true or false';
    case 'choice':
      return typeof v === 'string' && has(s.options!, v)
        ? null
        : `must be one of: ${Object.keys(s.options!).join(', ')}`;
    case 'date':
      return typeof v === 'string' && readDay(v) ? null : 'must be a date written YYYY-MM-DD';
    case 'list':
    case 'table': {
      if (!Array.isArray(v)) return 'must be a list';
      const noun = s.kind === 'table' ? 'rows' : 'items';
      if (v.length > maxItems(s)) return `must have at most ${maxItems(s)} ${noun}`;
      if (bounded && s.min !== undefined && v.length < s.min)
        return `must have at least ${s.min} ${noun}`;
      for (let i = 0; i < v.length; i++) {
        const item = v[i];
        if (s.kind === 'list') {
          const p = problem(s.of!, item, bounded);
          if (p) return `item ${i + 1} ${p}`;
          continue;
        }
        if (!isRecord(item)) return `row ${i + 1} must be an object`;
        const cols = s.columns!;
        for (const k of Object.keys(item))
          if (!has(cols, k)) return `row ${i + 1} has an unknown column "${k}"`;
        for (const k of Object.keys(cols)) {
          const p = problem(cols[k], cellOf(cols[k], item[k]), bounded);
          if (p) return `row ${i + 1}, ${cols[k].label}: ${p}`;
        }
      }
      return null;
    }
  }
}

const copy = (s: Spec, v: any): Value => {
  if (s.kind === 'list') return v.slice();
  if (s.kind === 'table')
    return v.map((row: any) => {
      const out: any = {};
      for (const k of Object.keys(s.columns!)) out[k] = cellOf(s.columns![k], row[k]);
      return out;
    });
  return v === 0 ? 0 : v;
};

/** Fills defaults and checks every input. */
export function prepare(
  specs: Record<string, Spec>,
  raw: unknown,
): { ok: true; inputs: Values } | { ok: false; error: string; field?: string } {
  if (!isRecord(raw)) return { ok: false, error: 'Inputs must be an object.' };
  for (const k of Object.keys(raw))
    if (!has(specs, k))
      return {
        ok: false,
        error: `Unknown input "${k.slice(0, 60)}". Inputs are: ${Object.keys(specs).join(', ')}.`,
      };
  const got: Values = {};
  const order = inOrder(specs);
  for (const k of order) {
    const s = resolve(specs[k], got);
    let v = has(raw, k) ? raw[k] : undefined;
    if (!applies(s, got)) v = fallback(s);
    else if (v === undefined) {
      if (isRequired(s)) return { ok: false, error: `${s.label} (${k}) is required.`, field: k };
      v = fallback(s);
    }
    const p = problem(s, v);
    if (p) return { ok: false, error: `${s.label} ${p}.`, field: k };
    got[k] = copy(s, v);
  }
  const inputs: Values = {};
  for (const k of Object.keys(specs)) inputs[k] = got[k];
  return { ok: true, inputs };
}

/** The one way a formula runs, in the browser and on the server. */
export function evaluate(formula: Formula, raw: unknown, debug = false): Outcome {
  const ready = prepare(formula.spec.inputs, raw);
  if (!ready.ok) return ready;
  let result: Values;
  try {
    result = formula.compute(ready.inputs);
  } catch (e) {
    if (e instanceof Refused)
      return e.field
        ? { ok: false, error: e.message, field: e.field }
        : { ok: false, error: e.message };
    return {
      ok: false,
      error: debug
        ? `compute threw: ${String((e as Error)?.message ?? e)}`
        : 'This formula failed on these inputs.',
      fault: true,
    };
  }
  const outputs: Values = {};
  const specs = formula.spec.outputs;
  for (const k of Object.keys(specs)) {
    const s = specs[k];
    const v = isRecord(result) ? result[k] : undefined;
    if (!debug && typeof v === 'number' && !Number.isFinite(v))
      return { ok: false, error: 'These inputs give no finite result.' };
    if (problem(s, v, false))
      return {
        ok: false,
        error: debug
          ? `output ${k} ${problem(s, v, false)} (got ${String(v).slice(0, 80)})${!isScalar(s) && s.max === undefined && Array.isArray(v) && v.length > maxItems(s) ? '; set max on the output to allow more' : ''}`
          : `This formula gave an invalid result for ${k}.`,
        fault: true,
      };
    outputs[k] = copy(s, v);
  }
  return { ok: true, outputs };
}

/** Every input of one run, such as an example: the values given, over the defaults. */
export function withDefaults(specs: Record<string, Spec>, given: Partial<Values>): Values {
  const got: Values = {};
  for (const k of inOrder(specs)) {
    const s = resolve(specs[k], got);
    const v = applies(s, got) ? given[k] : undefined;
    got[k] = v === undefined ? fallback(s) : filled(s, v);
  }
  const out: Values = {};
  for (const k of Object.keys(specs)) out[k] = got[k];
  return out;
}

/** A table with the cells its rows left out. */
export function filled(s: Spec, v: Value): Value {
  if (s.kind !== 'table' || !Array.isArray(v)) return v;
  const cols = Object.keys(s.columns!);
  const gaps = (row: any) => isRecord(row) && cols.some((c) => row[c] === undefined);
  if (!v.some(gaps)) return v;
  return v.map((row: any) => {
    if (!gaps(row)) return row;
    const out: any = {};
    for (const c of cols) out[c] = cellOf(s.columns![c], row[c]);
    return out;
  });
}

/** The inputs and outputs of one run as they read for these values. */
export function resolved<S extends Pick<Specs, 'inputs' | 'outputs'>>(
  spec: S,
  inputs: Partial<Values>,
): S {
  return {
    ...spec,
    inputs: resolveAll(spec.inputs, inputs),
    outputs: resolveAll(spec.outputs, inputs),
  };
}

/** The output that names the headline, when one does. */
export const pointerOf = (spec: Pick<Specs, 'headline'>) =>
  typeof spec.headline === 'string' ? spec.headline : undefined;

/**
 * The output to lead with: the one `headline` picks, or else the first single value present.
 * None when the first output is a list or table.
 */
export function leadOf(
  spec: Pick<Specs, 'headline' | 'outputs'>,
  inputs: Partial<Values>,
  outputs: Partial<Values>,
): string | undefined {
  const h = spec.headline;
  let pick: unknown;
  if (typeof h === 'string') pick = outputs[h];
  else if (h)
    for (const k of Object.keys(h)) {
      const v = String(has(spec.outputs, k) ? outputs[k] : inputs[k]);
      if (has(h[k], v)) pick = h[k][v];
    }
  const there = (k: unknown): k is string =>
    typeof k === 'string' &&
    has(spec.outputs, k) &&
    isScalar(spec.outputs[k]) &&
    outputs[k] !== null &&
    outputs[k] !== undefined;
  if (there(pick)) return pick;
  const keys = Object.keys(spec.outputs).filter((k) => k !== h);
  if (!keys.length || !isScalar(spec.outputs[keys[0]])) return undefined;
  return keys.find(there) ?? keys[0];
}

/** The inputs a widget opens with: the first example over the defaults. */
export function initialInputs(spec: {
  inputs: Record<string, Spec>;
  examples: { inputs: Partial<Values> }[];
}): Values {
  return withDefaults(spec.inputs, spec.examples[0]?.inputs ?? {});
}
