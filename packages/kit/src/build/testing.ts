import { evaluate } from '../core/evaluate';
import type { Values } from '../core/fields';
import type { Formula } from '../core/formula';
import { installZones } from '../lib/zones';
import { broken } from './guest';

installZones();

/** Runs a formula directly in a unit test. Throws when it refuses or breaks a check. */
export function run(formula: Formula, inputs: Values): Record<string, any> {
  const r = evaluate(formula, inputs, true);
  if (!r.ok) throw new Error(r.error);
  const b = broken(formula, inputs, r);
  if (b) throw new Error(b);
  return r.outputs;
}

/** The message a formula refuses these inputs with. Throws when it accepts them. */
export function refusal(formula: Formula, inputs: Values): string {
  const r = evaluate(formula, inputs, true);
  if (r.ok) throw new Error('Expected a refusal');
  if (r.fault) throw new Error(r.error);
  return r.error;
}
