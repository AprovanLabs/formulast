// How inputs that depend on a varied one move with it, by the same rules as the form.
import { problem, withDefaults } from '../../core/evaluate';
import {
  applies,
  type Change,
  type Conditions,
  changesOf,
  dependsOn,
  followed,
  inOrder,
  known,
  resolve,
  type Scalar,
  type Spec,
  setsOf,
  type Value,
  type Values,
} from '../../core/fields';
import { converts, factorOf, moved, mover } from '../convert';
import { edit, type Form } from '../follow';
import { clamp, judged, type Subject, scaleOf } from './scale';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const has = (o: object, k: string) => Object.hasOwn(o, k);

/** The inputs that other inputs depend on. */
function controls(f: Subject): Set<string> {
  const out = new Set<string>();
  for (const k of Object.keys(f.inputs)) for (const d of dependsOn(f.inputs[k])) out.add(d);
  for (const k of f.solve?.inputs ?? []) out.add(k);
  if (f.solve && typeof f.solve.count === 'object')
    for (const k of Object.keys(f.solve.count)) out.add(k);
  return out;
}

const formOf = (f: Subject, outputs?: Partial<Values>): Form => ({
  inputs: f.inputs,
  examples: f.examples,
  solve: f.solve,
  computed: outputs as Values | undefined,
});

/**
 * `over` laid on `base`, as if a person had set each value of `over` in the form. Inputs
 * that `over` leaves out take new defaults, convert to new units, or fill in when revealed.
 * Values `over` gives are kept as given.
 */
export function overlay(
  f: Subject,
  base: Values,
  over: Partial<Values>,
  outputs?: Partial<Values>,
): Values {
  const out: Values = { ...base, ...(over as Values) };
  const specs = f.inputs;
  const lead = controls(f);
  if (!Object.keys(over).some((k) => lead.has(k) && !same(base[k], over[k]))) return out;
  const extra = known(specs, outputs);
  const start: Values = { ...withDefaults(specs, base, outputs), ...base };
  // Malformed shared inputs are left for the run to refuse.
  for (const k of Object.keys(specs)) {
    const v = start[k];
    if (v !== null && problem(resolve(specs[k], { ...extra, ...start }), v, false)) return out;
  }
  const given = inOrder(specs).filter((k) => has(over, k) && over[k] !== undefined);
  const form = formOf(f, outputs);
  let now = start;
  for (const k of given) {
    const v = over[k] as Value;
    if (same(now[k], v)) continue;
    const s = resolve(specs[k], { ...extra, ...now });
    now = problem(s, v) ? { ...now, [k]: v } : edit(form, now, k, v, given);
  }
  for (const k of Object.keys(specs))
    if (!has(over, k) && now[k] !== undefined && !same(now[k], start[k])) out[k] = now[k];
  return out;
}

/**
 * A number of input `k` carried from the units of `before` into those of `after`, or null
 * when the form wouldn't convert it.
 */
export function carried(
  f: Subject,
  k: string,
  v: Value | undefined,
  before: Partial<Values>,
  after: Partial<Values>,
): number | null {
  const base: Spec = f.inputs[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || !base.follows) return null;
  const [a, b] = [withDefaults(f.inputs, before), withDefaults(f.inputs, after)];
  const [was, is] = [resolve(base, a), resolve(base, b)];
  const m = mover(base, was, is, a, b);
  if (!m || !converts(f.inputs, a, b)) return null;
  return moved(v, m, is);
}

/** Whether a change can alter what a field measures. */
const alters = (c: Change) =>
  c.label !== undefined ||
  c.unit !== undefined ||
  c.format !== undefined ||
  c.currency !== undefined ||
  (c.convert !== undefined && c.convert !== false && c.convert !== 'difference');

/** What a field measures in one state, in the terms the form uses to carry a value over. */
function meaning(s: Spec, at: Values): string {
  const r = resolve(s, at);
  const format = r.format ?? 'plain';
  const currency = r.currency ?? (format === 'money' ? 'USD' : '');
  return JSON.stringify([r.label, r.unit ?? '', format, currency, factorOf(s, at)]);
}

/** Values of input `c` that reach each side of the conditions reading it. */
function probes(f: Subject, c: string, at: Values): Scalar[] {
  const s = resolve(f.inputs[c], at);
  if (s.kind === 'choice') return Object.keys(s.options!);
  if (s.kind === 'boolean') return [false, true];
  const sc = scaleOf(s);
  if (!sc) return [];
  const out = new Set<number>();
  const near = (v: unknown) => {
    const x = sc.at(v as Value);
    if (x === null) return;
    const gap = sc.grain || Math.max(1, Math.abs(x)) * 1e-6;
    for (const y of [x - gap, x, x + gap]) out.add(clamp(sc, y));
  };
  const read = (w: Conditions | undefined) => {
    for (const set of setsOf(w)) {
      const t: any = set[c];
      if (t === undefined || t === null) continue;
      const all = typeof t === 'object' && !Array.isArray(t) ? Object.values(t) : [t];
      all.flat().forEach(near);
    }
  };
  for (const k of Object.keys(f.inputs)) {
    read(f.inputs[k].when);
    const rules = f.inputs[k].follows;
    if (Array.isArray(rules)) for (const r of rules) read(r.when);
  }
  return [...out].map((x) => sc.value(x));
}

/** Whether varying input `c` can change the unit or meaning of input `k`. */
function reshapes(f: Subject, c: string, k: string, now: Values, outputs?: Partial<Values>) {
  const s = f.inputs[k];
  if (!s.follows || !changesOf(s).some(([, , ch]) => alters(ch))) return false;
  const seen = new Set<string>();
  const reaches = (d: string): boolean => {
    if (d === c) return true;
    if (seen.has(d) || !has(f.inputs, d)) return false;
    seen.add(d);
    return dependsOn(f.inputs[d]).some(reaches);
  };
  if (!followed(s).some(reaches)) return false;
  const at = judged(f, now, outputs);
  const states = [
    at,
    ...probes(f, c, at).map((v) => judged(f, overlay(f, now, { [c]: v }, outputs), outputs)),
  ];
  const found = new Set(states.filter((t) => applies(s, t)).map((t) => meaning(s, t)));
  return found.size > 1;
}

/**
 * Whether two inputs can be varied together on the page. Each axis shows one unit and one
 * label, so neither may change the other's.
 */
export const pairable = (
  f: Subject,
  a: string,
  b: string,
  now: Values,
  outputs?: Partial<Values>,
): boolean => a !== b && !reshapes(f, a, b, now, outputs) && !reshapes(f, b, a, now, outputs);
