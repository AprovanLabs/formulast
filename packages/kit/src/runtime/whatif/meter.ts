// Runs one formula many times under a single, deterministic budget.
import { type Executor, isSandboxError } from '@aprovan/rules-sandbox/host';
import { prepare } from '../../core/evaluate';
import { computedReads, LIMITS, type Spec, UNMET, type Values } from '../../core/fields';
import { RUN_LIMITS, type RunFailure, type RunResult, runFormula } from '../run';

/** Ends a whole request. */
export class Stop extends Error {
  constructor(
    readonly kind: RunFailure,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}
export const invalid = (message: string, field?: string): never => {
  throw new Stop('invalid', message, field);
};

/** The budget for one request ran out. */
export class Spent extends Error {
  constructor(readonly reason: 'work' | 'size') {
    super(reason);
  }
}

/**
 * The sandbox doesn't report what a run used, so each run gets the smallest allowance that
 * has sufficed so far and is charged all of it. A run that needs more is tried again with
 * the next allowance. The last is what a single run gets.
 */
const ALLOWANCES = [10, 50, 100, RUN_LIMITS.ticks!];
const cost = (ticks: number) => LIMITS.repeatOverhead + ticks;

export interface Meter {
  /** Runs once. Throws `Spent` when the budget is gone. */
  run(inputs: unknown): Promise<RunResult>;
  /** Whether another run fits. */
  room(): boolean;
  /** Counts text toward the size of the result. Throws `Spent` when it no longer fits. */
  keep(part: unknown): void;
  readonly runs: number;
  readonly work: number;
}

export function meter(
  exec: Executor,
  f: { program: string; inputs: Record<string, Spec> },
  signal?: AbortSignal,
): Meter {
  let level = 0;
  let runs = 0;
  let work = 0;
  let chars = 0;
  let failure: string | undefined;
  // Bounded by the run limit.
  const seen = new Map<string, RunResult>();
  const watched: Executor = {
    fold: (p, fold, l) => exec.fold(p, fold, l),
    run: async (p, a, l) => {
      try {
        return await exec.run(p, a, l);
      } catch (e) {
        failure = isSandboxError(e) ? e.kind : 'engine';
        throw e;
      }
    },
  };
  const affords = (i: number) => work + cost(ALLOWANCES[i]) <= LIMITS.repeatWork;
  const late = computedReads(f.inputs);
  const unmet: Values = Object.fromEntries(late.map((k) => [k, UNMET]));

  return {
    get runs() {
      return runs;
    },
    get work() {
      return work;
    },
    room: () => runs < LIMITS.repeatRuns && affords(level),
    keep(part) {
      chars += JSON.stringify(part).length;
      if (chars > LIMITS.repeatChars) throw new Spent('size');
    },
    async run(inputs) {
      if (signal?.aborted) throw new Stop('busy', 'Cancelled.');
      const ready = prepare(f.inputs, inputs);
      // A fault in an input that may not apply once outputs are known goes to the formula.
      if (!ready.ok && !(late.length && prepare(f.inputs, inputs, unmet).ok))
        return { ...ready, kind: 'invalid' };
      const given = ready.ok ? ready.inputs : inputs;
      const key = ready.ok ? JSON.stringify(given) : `?${JSON.stringify(given)}`;
      const known = seen.get(key);
      if (known) return known;
      if (runs >= LIMITS.repeatRuns || !affords(level)) throw new Spent('work');
      runs++;
      let r: RunResult;
      for (;;) {
        failure = undefined;
        work += cost(ALLOWANCES[level]);
        r = await runFormula(watched, f.program, given, {
          ...RUN_LIMITS,
          ticks: ALLOWANCES[level],
        });
        if (failure !== 'budget' || level === ALLOWANCES.length - 1) break;
        if (!affords(level + 1)) {
          runs--;
          throw new Spent('work');
        }
        level++;
      }
      // A failure of the machine says nothing about the inputs, so it ends the request.
      if (failure === 'busy' || failure === 'engine')
        throw new Stop('busy', 'These calculations could not finish. Try again.');
      // Running out of memory can cost as much as the largest allowance.
      if (failure === 'memory')
        work = Math.min(
          LIMITS.repeatWork,
          work + cost(ALLOWANCES[ALLOWANCES.length - 1]) - cost(ALLOWANCES[level]),
        );
      seen.set(key, r);
      return r;
    },
  };
}
