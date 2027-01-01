import { initialInputs, problem, withDefaults } from '../core/evaluate';
import {
  dependsOn,
  holdsNull,
  inOrder,
  isScalar,
  isSometimes,
  known,
  resolve,
  type Spec,
  type Values,
} from '../core/fields';
import { edit, type Form } from './follow';

/** Inputs as a query string, for links and embeds. */
export function toQuery(specs: Record<string, Spec>, inputs: Values): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(specs)) {
    const v = inputs[k];
    if (v === undefined) continue;
    if (v === null && !holdsNull(specs[k])) q.set(k, '');
    else if (!isScalar(specs[k])) q.set(k, JSON.stringify(v));
    else q.set(k, String(v));
  }
  return q.toString();
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const linked = (spec: Form) =>
  !!spec.solve || Object.keys(spec.inputs).some((k) => dependsOn(spec.inputs[k]).length);

/** The opening inputs after the given ones are set, with the inputs that depend on them moved. */
function opened(spec: Form, given: Values): Values {
  let now = initialInputs(spec);
  if (!linked(spec)) return { ...now, ...given };
  const keys = inOrder(spec.inputs).filter((k) => given[k] !== undefined);
  for (const k of keys) if (!same(now[k], given[k])) now = edit(spec, now, k, given[k], keys, true);
  return { ...now, ...given };
}

/** Writes every input needed for `linkInputs` to open with `want`. */
function queryFor(spec: Form, want: Values, given: Values): string {
  const start = initialInputs(spec);
  const out: Values = { ...given };
  for (const k of Object.keys(want)) if (!same(want[k], start[k])) out[k] = want[k];
  if (linked(spec)) {
    // An input left out may have moved; write it when that isn't where it should be.
    for (let i = 0; i < 3; i++) {
      const got = opened(spec, out);
      const off = Object.keys(want).filter((k) => out[k] === undefined && !same(got[k], want[k]));
      if (!off.length) break;
      for (const k of off) out[k] = want[k];
    }
  }
  return toQuery(spec.inputs, out);
}

/** A query for the inputs that differ from what a formula opens with. */
export function changedQuery(spec: Form, now: Values): string {
  return queryFor(spec, now, {});
}

/**
 * A query for the inputs of one run. The site fills gaps from the first example,
 * so an input left out is written when its default differs from that.
 */
export function runQuery(spec: Form, given: Values): string {
  const full = withDefaults(spec.inputs, given);
  const want: Values = {};
  for (const k of Object.keys(full)) if (given[k] === undefined) want[k] = full[k];
  return queryFor(spec, want, given);
}

/**
 * The inputs a link opens a formula with, beyond the first example's. Inputs the link leaves
 * out follow those it sets, as if a person had changed them in the form.
 */
export function linkInputs(spec: Form, query: string): Values {
  const start = initialInputs(spec);
  const given = fromQuery(spec.inputs, query, start);
  if (!linked(spec) || !Object.keys(given).length) return given;
  const now = opened(spec, given);
  const out: Values = { ...given };
  for (const k of Object.keys(now)) if (!same(now[k], start[k])) out[k] = now[k];
  return out;
}

/**
 * Reads inputs from a query string and skips any that don't fit. `base` holds the inputs the
 * query leaves out, for fields whose bounds follow another input.
 */
export function fromQuery(
  specs: Record<string, Spec>,
  query: string,
  base: Partial<Values> = {},
): Values {
  const q = new URLSearchParams(query);
  const out: Values = {};
  const now = { ...known(specs), ...withDefaults(specs, {}), ...base };
  for (const k of inOrder(specs)) {
    const s = resolve(specs[k], now);
    const raw = q.get(k);
    if (raw === null) {
      // A left-out input moves to the default of the case the query chose.
      if (specs[k].follows && s.default !== undefined) {
        const was = resolve(specs[k], { ...known(specs), ...withDefaults(specs, {}), ...base });
        if (!same(was.default, s.default)) now[k] = s.default;
      }
      continue;
    }
    let v: unknown = raw;
    try {
      if (raw === '' && isSometimes(s)) {
        now[k] = out[k] = null;
        continue;
      }
      if (raw === '' && s.optional) v = null;
      else if (s.kind === 'number') v = raw.trim() === '' ? NaN : Number(raw);
      else if (s.kind === 'boolean') v = raw === 'true' ? true : raw === 'false' ? false : raw;
      else if (!isScalar(s)) v = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!problem(s, v)) now[k] = out[k] = v as Values[string];
  }
  return out;
}
