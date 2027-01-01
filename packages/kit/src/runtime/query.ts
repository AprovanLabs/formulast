import { initialInputs, problem, withDefaults } from '../core/evaluate';
import { holdsNull, inOrder, isScalar, resolve, type Spec, type Values } from '../core/fields';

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

/** A query for the inputs that differ from what a formula opens with. */
export function changedQuery(spec: Parameters<typeof initialInputs>[0], now: Values): string {
  const start = initialInputs(spec);
  return toQuery(
    spec.inputs,
    Object.fromEntries(
      Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(start[k])),
    ),
  );
}

/**
 * A query for the inputs of one run. The site fills gaps from the first example,
 * so an input left out is written when its default differs from that.
 */
export function runQuery(spec: Parameters<typeof initialInputs>[0], given: Values): string {
  const start = initialInputs(spec);
  const full = withDefaults(spec.inputs, given);
  const out: Values = { ...given };
  for (const k of Object.keys(full))
    if (given[k] === undefined && JSON.stringify(full[k]) !== JSON.stringify(start[k]))
      out[k] = full[k];
  return toQuery(spec.inputs, out);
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
  const now = { ...withDefaults(specs, {}), ...base };
  for (const k of inOrder(specs)) {
    const s = resolve(specs[k], now);
    const raw = q.get(k);
    if (raw === null) continue;
    let v: unknown = raw;
    try {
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
