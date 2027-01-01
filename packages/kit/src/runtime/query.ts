import { problem } from '../core/evaluate';
import type { Spec, Values } from '../core/fields';

/** Inputs as a query string, for links and embeds. */
export function toQuery(specs: Record<string, Spec>, inputs: Values): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(specs)) {
    const v = inputs[k];
    if (v === undefined) continue;
    if (v === null) q.set(k, '');
    else if (Array.isArray(v)) q.set(k, JSON.stringify(v));
    else q.set(k, String(v));
  }
  return q.toString();
}

/** Reads inputs from a query string and skips any that don't fit. */
export function fromQuery(specs: Record<string, Spec>, query: string): Values {
  const q = new URLSearchParams(query);
  const out: Values = {};
  for (const [k, s] of Object.entries(specs)) {
    const raw = q.get(k);
    if (raw === null) continue;
    let v: unknown = raw;
    try {
      if (raw === '' && s.optional) v = null;
      else if (s.kind === 'number') v = raw.trim() === '' ? NaN : Number(raw);
      else if (s.kind === 'boolean') v = raw === 'true' ? true : raw === 'false' ? false : raw;
      else if (s.kind === 'list' || s.kind === 'table') v = JSON.parse(raw);
    } catch {
      continue;
    }
    if (!problem(s, v)) out[k] = v as Values[string];
  }
  return out;
}
