// How inputs that depend on a varied one move with it, by the same rules as the form.
import { problem, withDefaults } from '../../core/evaluate';
import {
  dependsOn,
  inOrder,
  known,
  resolve,
  type Spec,
  type Value,
  type Values,
} from '../../core/fields';
import { converts, moved, mover } from '../convert';
import { edit, type Form } from '../follow';
import type { Subject } from './scale';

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
