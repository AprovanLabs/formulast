// Wraps a formula for the sandbox and for exported widgets.
import { evaluate } from '../core/evaluate';
import type { Formula } from '../core/formula';

export const guest = (f: Formula) => (inputs: unknown, debug?: boolean) =>
  evaluate(f, inputs, debug === true);

/** For exported widgets, which throw on refusal and ignore extra table columns. */
export function exported(f: Formula) {
  const specs = f.spec.inputs;
  return (given: Record<string, any>) => {
    const inputs: Record<string, any> = {};
    for (const k of Object.keys(specs)) {
      let v = given[k];
      if (v === undefined) continue;
      const s = specs[k];
      if (v === null && !s.optional) continue;
      if (s.kind === 'table' && Array.isArray(v))
        v = v.map((row: any) => {
          const out: any = {};
          for (const c of Object.keys(s.columns!)) if (row[c] !== undefined) out[c] = row[c];
          return out;
        });
      inputs[k] = v;
    }
    const r = evaluate(f, inputs);
    if (!r.ok) throw new Error(r.error);
    return r.outputs;
  };
}

export const describeGuest = (f: Formula) => () => f.spec;
