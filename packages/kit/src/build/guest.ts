// Wraps a formula for the sandbox and for exported widgets.
import { evaluate, settled } from '../core/evaluate';
import { holdsNull } from '../core/fields';
import type { Formula, Outcome } from '../core/formula';

/** The first declared check a result breaks, or null. */
export function broken(f: Formula, inputs: unknown, r: Outcome): string | null {
  if (!r.ok || !f.checks) return null;
  const used = settled(f.spec.inputs, inputs, r.outputs);
  for (const name of Object.keys(f.checks)) {
    try {
      const v = f.checks[name](JSON.parse(JSON.stringify(r.outputs)), used);
      if (v !== true) return `check "${name}" failed${typeof v === 'string' && v ? `: ${v}` : ''}`;
    } catch (e) {
      return `check "${name}" threw: ${String((e as Error)?.message ?? e)}`;
    }
  }
  return null;
}

/** Runs a formula and then its declared checks. Used only by the build. */
export const checked = (f: Formula) => (inputs: unknown) => {
  const r = evaluate(f, inputs, true);
  const b = broken(f, inputs, r);
  return b ? { ok: false, error: b, fault: true } : r;
};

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
      if (v === null && !s.optional && !holdsNull(s)) continue;
      if (s.kind === 'table' && Array.isArray(v))
        v = v.map((row: any) => {
          const out: any = {};
          for (const c of Object.keys(s.columns!))
            if (row[c] !== undefined && !(row[c] === null && s.columns![c].when)) out[c] = row[c];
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
