// One formula calling another. The build inlines the called formula into the same program.
import { evaluate, nested } from './evaluate';
import type { Field, Spec } from './fields';
import { type Formula, type Given, Refused } from './formula';

type In<F> = F extends Formula<infer I, any> ? I : never;
type Out<F> = F extends Formula<any, infer O> ? O : never;

/** Where a refusal from a called formula lands: one of your inputs, or one per input of its own. */
export type Landing<I = any> = string | ({ [K in keyof I]?: string } & { '*'?: string });

/**
 * Runs another formula inside `compute`, with its defaults, bounds, and refusals. Inputs left
 * out take their defaults. A refusal passes through; `fields` puts it beside one of your inputs.
 */
export function compose<F extends Formula>(
  formula: F,
  inputs: Given<In<F>>,
  fields?: Landing<In<F>>,
): Out<F> {
  const r = nested(() => evaluate(formula, inputs));
  if (r.ok) return r.outputs as Out<F>;
  if (r.fault) {
    const why = evaluate(formula, inputs, true);
    throw new Error(`${formula.spec.title}: ${why.ok ? r.error : why.error}`);
  }
  const map: any = fields;
  const at =
    typeof map === 'string'
      ? map
      : map && (r.field !== undefined && Object.hasOwn(map, r.field) ? map[r.field] : map['*']);
  throw new Refused(r.error, at);
}

type Edits = { [K in keyof Omit<Spec, 'kind'>]?: Spec[K] };

function take(formula: Formula, from: Record<string, Spec>, name: string, edits: Edits) {
  if (!Object.hasOwn(from, name)) throw new Error(`${formula.spec.title} has no field ${name}`);
  const spec: any = JSON.parse(JSON.stringify(from[name]));
  for (const k of Object.keys(edits)) {
    const v = (edits as any)[k];
    if (v === undefined) delete spec[k];
    else spec[k] = v;
  }
  return { spec };
}

/** Reuses an input of another formula. `edits` overrides parts such as `label` or `default`. */
export const borrow = <F extends Formula, K extends keyof In<F> & string>(
  formula: F,
  name: K,
  edits: Edits = {},
): Field<In<F>[K]> => take(formula, formula.spec.inputs, name, edits);

/** Reuses an output of another formula. */
export const borrowOutput = <F extends Formula, K extends keyof Out<F> & string>(
  formula: F,
  name: K,
  edits: Edits = {},
): Field<Out<F>[K]> => take(formula, formula.spec.outputs, name, edits);
