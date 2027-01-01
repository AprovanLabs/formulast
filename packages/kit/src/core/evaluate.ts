import { readDateTime, readTime, writeDuration } from './clock';
import { readDay } from './dates';
import {
  applies,
  holdsNull,
  inOrder,
  isBlock,
  isRequired,
  isScalar,
  isSometimes,
  known,
  LIMITS,
  maxColumns,
  maxItems,
  maxText,
  resolve,
  resolveAll,
  type Spec,
  UNMET,
  type Value,
  type Values,
} from './fields';
import { type AnyChart, type Formula, type Outcome, Refused, type Specs } from './formula';

const has = (o: object, k: string) => Object.hasOwn(o, k);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** What an input reads as when left out or when it doesn't apply. */
export const fallback = (s: Spec): Value =>
  s.default !== undefined
    ? s.default
    : isSometimes(s) && (s.kind === 'list' || s.kind === 'table')
      ? []
      : null;
const cellOf = (s: Spec, v: unknown) =>
  s.off ? fallback(s) : v === undefined && !isRequired(s) ? fallback(s) : v;

let knownZone: (name: string) => boolean = (name) =>
  name.length <= 40 && /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/.test(name);
/** Lets the zone rules decide which names exist. @internal */
export const knowZones = (test: (name: string) => boolean) => {
  knownZone = test;
  return true;
};

const bound = (s: Spec, v: number) => (s.format === 'duration' ? writeDuration(v) : v);

const isName = (v: unknown) => typeof v === 'string' && v.length <= LIMITS.gridName;

function gridProblem(s: Spec, v: unknown, bounded: boolean): string | null {
  if (!isRecord(v) || !Array.isArray(v.columns) || !Array.isArray(v.rows))
    return 'must be an object with columns and rows';
  for (const k of Object.keys(v))
    if (k !== 'columns' && k !== 'rows' && k !== 'labels') return `has an unknown key "${k}"`;
  const { columns, rows, labels } = v;
  const w = columns.length;
  if (w > maxColumns(s)) return `must have at most ${maxColumns(s)} columns`;
  if (rows.length > maxItems(s)) return `must have at most ${maxItems(s)} rows`;
  if (w * rows.length > LIMITS.gridCells) return `must have at most ${LIMITS.gridCells} cells`;
  if (bounded && w < (s.minColumns ?? 1)) return `must have at least ${s.minColumns ?? 1} columns`;
  if (bounded && s.min !== undefined && rows.length < s.min)
    return `must have at least ${s.min} rows`;
  if (s.square && w !== rows.length) return 'must have as many rows as columns';
  if (!columns.every(isName))
    return `column names must be text of at most ${LIMITS.gridName} characters`;
  if (s.labels) {
    if (!Array.isArray(labels) || labels.length !== rows.length || !labels.every(isName))
      return 'needs one label for each row';
  } else if (labels !== undefined) return 'takes no labels';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length !== w) return `row ${i + 1} must have ${w} cells`;
    for (let j = 0; j < w; j++) {
      const c = row[j];
      const p = s.of
        ? problem(s.of, c, bounded)
        : c === null ||
            typeof c === 'boolean' ||
            (typeof c === 'number' && Number.isFinite(c)) ||
            (typeof c === 'string' && c.length <= LIMITS.text)
          ? null
          : 'must be a number, text, true, false, or null';
      if (p) return `row ${i + 1}, column ${j + 1}: ${p}`;
    }
  }
  return null;
}

function jsonProblem(v: unknown, depth: number): string | null {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : 'holds a number that is not finite';
  if (typeof v !== 'object') return 'must hold only JSON values';
  if (depth >= LIMITS.jsonDepth) return `must nest at most ${LIMITS.jsonDepth} levels`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const p = jsonProblem(v[i], depth + 1);
      if (p) return p;
    }
    return null;
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return 'must hold only JSON values';
  for (const k of Object.keys(v)) {
    if (k === '__proto__') return 'cannot use the key "__proto__"';
    const p = jsonProblem((v as any)[k], depth + 1);
    if (p) return p;
  }
  return null;
}

/** What is wrong with one value, or null. Bounds apply to inputs only. */
export function problem(s: Spec, v: unknown, bounded = true): string | null {
  if (v === null) return s.optional || holdsNull(s) ? null : 'needs a value';
  switch (s.kind) {
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return 'must be a number';
      if (s.integer && !Number.isInteger(v)) return 'must be a whole number';
      if (bounded && s.min !== undefined && v < s.min) return `must be at least ${bound(s, s.min)}`;
      if (bounded && s.max !== undefined && v > s.max) return `must be at most ${bound(s, s.max)}`;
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
    case 'time':
      return typeof v === 'string' && readTime(v) !== null ? null : 'must be a time written HH:MM';
    case 'datetime':
      return typeof v === 'string' && readDateTime(v) !== null
        ? null
        : 'must be a date and time written YYYY-MM-DDTHH:MM';
    case 'zone':
      return typeof v === 'string' && knownZone(v)
        ? null
        : 'must be a time zone such as Europe/Paris';
    case 'grid':
      return gridProblem(s, v, bounded);
    case 'json': {
      if (s.shape === 'object' && !isRecord(v)) return 'must be a JSON object';
      if (s.shape === 'array' && !Array.isArray(v)) return 'must be a JSON array';
      const p = jsonProblem(v, 0);
      if (p) return p;
      const most = bounded ? maxText(s) : LIMITS.jsonOut;
      return JSON.stringify(v).length > most ? `must be at most ${most} characters of JSON` : null;
    }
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
  if (s.kind === 'grid') {
    const g: any = { columns: v.columns.slice(), rows: v.rows.map((r: any[]) => r.slice()) };
    if (s.labels) g.labels = v.labels.slice();
    return g;
  }
  if (s.kind === 'json') return JSON.parse(JSON.stringify(v));
  return v === 0 ? 0 : v;
};

/**
 * Fills defaults and checks every input. Conditions on outputs hold until `outputs` are given.
 */
export function prepare(
  specs: Record<string, Spec>,
  raw: unknown,
  outputs?: Partial<Values>,
): { ok: true; inputs: Values } | { ok: false; error: string; field?: string } {
  if (!isRecord(raw)) return { ok: false, error: 'Inputs must be an object.' };
  for (const k of Object.keys(raw))
    if (!has(specs, k))
      return {
        ok: false,
        error: `Unknown input "${k.slice(0, 60)}". Inputs are: ${Object.keys(specs).join(', ')}.`,
      };
  const got: Values = known(specs, outputs);
  const order = inOrder(specs);
  for (const k of order) {
    const s = resolve(specs[k], got);
    let v = has(raw, k) ? raw[k] : undefined;
    if (!applies(s, got)) {
      got[k] = copy(s, fallback(s));
      continue;
    }
    if (v === undefined || (v === null && isSometimes(s))) {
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

let depth = 0;
let calls = 0;
/** Counts a call from one formula into another. @internal */
export function nested<T>(call: () => T): T {
  if (++calls > LIMITS.calls) throw new Error(`More than ${LIMITS.calls} calls to compose`);
  depth++;
  try {
    return call();
  } finally {
    depth--;
  }
}

/** The one way a formula runs, in the browser and on the server. */
export function evaluate(formula: Formula, raw: unknown, debug = false): Outcome {
  if (depth === 0) calls = 0;
  const specs = formula.spec.inputs;
  const ready = prepare(specs, raw);
  const first: Outcome = ready.ok ? run(formula, ready.inputs, debug) : ready;
  const late = Object.keys(known(specs));
  if (!late.length) return first;
  if (first.ok && ready.ok) return settle(formula, raw, ready.inputs, first, debug);
  // The failure may come from an input that doesn't apply. Learn the outputs without such
  // inputs, and keep that answer only when none of the given ones applies after all.
  const unmet: Values = {};
  for (const k of late) unmet[k] = UNMET;
  const bare = prepare(specs, raw, unmet);
  if (!bare.ok || (ready.ok && JSON.stringify(bare.inputs) === JSON.stringify(ready.inputs)))
    return first;
  const r = run(formula, bare.inputs, debug);
  if (!r.ok) return first;
  const again = prepare(specs, raw, r.outputs);
  return again.ok && JSON.stringify(again.inputs) === JSON.stringify(bare.inputs) ? r : first;
}

/** Inputs whose computed conditions failed go back to their defaults, and the run repeats. */
function settle(formula: Formula, raw: unknown, used: Values, r: Outcome, debug: boolean): Outcome {
  for (let i = 0; i < 3 && r.ok; i++) {
    const again = prepare(formula.spec.inputs, raw, r.outputs);
    if (!again.ok) return again;
    if (JSON.stringify(again.inputs) === JSON.stringify(used)) break;
    used = again.inputs;
    r = run(formula, used, debug);
  }
  return r;
}

/** The inputs `compute` saw for a finished run. */
export function settled(specs: Record<string, Spec>, raw: unknown, outputs: Values): Values {
  const r = prepare(specs, raw, outputs);
  return r.ok ? r.inputs : {};
}

function run(formula: Formula, inputs: Values, debug: boolean): Outcome {
  let result: Values;
  try {
    result = formula.compute(inputs);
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
export function withDefaults(
  specs: Record<string, Spec>,
  given: Partial<Values>,
  outputs?: Partial<Values>,
): Values {
  const got: Values = known(specs, outputs);
  for (const k of inOrder(specs)) {
    const s = resolve(specs[k], got);
    const v = applies(s, got) ? given[k] : undefined;
    got[k] = v === undefined ? fallback(s) : filled(s, v);
  }
  const out: Values = {};
  for (const k of Object.keys(specs)) out[k] = got[k];
  return out;
}

/** Whether a field that follows another moves to its new default when that one changes. */
export function refollows(was: Spec, is: Spec, v: Value | undefined): boolean {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return (
    is.default !== undefined &&
    !same(was.default, is.default) &&
    (same(v, was.default) || !!problem(is, v))
  );
}

/** A table with the cells its rows left out. */
export function filled(s: Spec, v: Value): Value {
  if (s.kind !== 'table' || !Array.isArray(v)) return v;
  const cols = Object.keys(s.columns!);
  const gaps = (row: any) =>
    isRecord(row) && cols.some((c) => row[c] === undefined || s.columns![c].off);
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
  outputs?: Partial<Values>,
): S {
  const all = { ...known(spec.inputs, outputs), ...inputs };
  return {
    ...spec,
    inputs: resolveAll(spec.inputs, all),
    outputs: resolveAll(spec.outputs, outputs ? { ...all, ...outputs } : all),
  };
}

/** How many of a `solve` group's inputs a caller gives. */
export function countOf(spec: Pick<Specs, 'solve'>, inputs: Partial<Values>): number {
  const g = spec.solve;
  if (!g) return 0;
  let n = typeof g.count === 'number' ? g.count : 0;
  if (typeof g.count !== 'number')
    for (const k of Object.keys(g.count)) {
      const v = String(inputs[k]);
      if (has(g.count[k], v)) n = g.count[k][v];
    }
  return n;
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
  if (h === false) return undefined;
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
    !isBlock(spec.outputs[k]) &&
    !spec.outputs[k].hidden &&
    outputs[k] !== null &&
    outputs[k] !== undefined &&
    outputs[k] !== '';
  if (there(pick)) return pick;
  const keys = Object.keys(spec.outputs).filter((k) => k !== h && !spec.outputs[k].hidden);
  if (!keys.length || isBlock(spec.outputs[keys[0]])) return undefined;
  return keys.find(there) ?? keys[0];
}

/** The inputs a widget opens with: the first example over the defaults. */
export function initialInputs(spec: {
  inputs: Record<string, Spec>;
  examples: { inputs: Partial<Values> }[];
}): Values {
  return withDefaults(spec.inputs, spec.examples[0]?.inputs ?? {});
}

/** Every declared view of a formula, in order. */
export const chartsOf = (spec: Pick<Specs, 'chart' | 'moreCharts'>): AnyChart[] =>
  spec.chart ? [spec.chart, ...(spec.moreCharts ?? [])] : [];
