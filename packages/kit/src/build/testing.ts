import { evaluate } from '../core/evaluate';
import type { Values } from '../core/fields';
import type { Formula } from '../core/formula';

/** Runs a formula directly in a unit test. Throws when it refuses. */
export function run(formula: Formula, inputs: Values): Record<string, any> {
  const r = evaluate(formula, inputs, true);
  if (!r.ok) throw new Error(r.error);
  return r.outputs;
}

/** The message a formula refuses these inputs with. Throws when it accepts them. */
export function refusal(formula: Formula, inputs: Values): string {
  const r = evaluate(formula, inputs, true);
  if (r.ok) throw new Error('Expected a refusal');
  if (r.fault) throw new Error(r.error);
  return r.error;
}
