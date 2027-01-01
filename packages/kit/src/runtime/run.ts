import { type Executor, isSandboxError, type Limits } from '@aprovan/rules-sandbox/host';
import type { Values } from '../core/fields';
import type { Outcome } from '../core/formula';

/** Limits on one run, the same in the browser and on the server. */
export const RUN_LIMITS: Partial<Limits> = {
  ticks: 200,
  memoryBytes: 16 * 1024 * 1024,
  programChars: 100_000,
  inputChars: 160_000,
  outputChars: 200_000,
};

export type RunFailure = 'invalid' | 'limit' | 'busy' | 'internal';
export type RunResult =
  { ok: true; outputs: Values } | { ok: false; error: string; field?: string; kind: RunFailure };

/** Runs a formula's program. Never rejects. */
export async function runFormula(
  exec: Executor,
  program: string,
  inputs: unknown,
  limits: Partial<Limits> = RUN_LIMITS,
): Promise<RunResult> {
  try {
    const r = (await exec.run(program, [inputs ?? null], limits)) as Outcome;
    if (r.ok) return r;
    const { fault, ...rest } = r;
    return { ...rest, kind: fault ? 'internal' : 'invalid' };
  } catch (e) {
    const kind = isSandboxError(e) ? e.kind : 'engine';
    if (kind === 'budget' || kind === 'memory')
      return { ok: false, kind: 'limit', error: 'These inputs take too much work to compute.' };
    if (kind === 'size')
      return { ok: false, kind: 'limit', error: 'These inputs or their result are too large.' };
    if (kind === 'busy')
      return { ok: false, kind: 'busy', error: 'Too many calculations at once. Try again.' };
    return { ok: false, kind: 'internal', error: 'This formula could not run.' };
  }
}
