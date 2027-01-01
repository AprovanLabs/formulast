import { Worker } from 'node:worker_threads';
import {
  connectWorker,
  createWorker,
  type Executor,
  SandboxError,
} from '@aprovan/rules-sandbox/host';
import { BUDGET } from './config';

/** An executor that can report how long each call ran, leaving out time spent queued. */
export interface Pool extends Executor {
  timed?(spent: (ms: number) => void): Executor;
}

/**
 * `exec`, reporting to `spent` the time each call ran and to `took` the time until it
 * answered.
 */
export function timed(
  exec: Pool,
  spent: (ms: number) => void,
  took: (ms: number) => void = () => {},
): Executor {
  const own = exec.timed?.(spent);
  const from = own ?? exec;
  const time = async (call: Promise<unknown>) => {
    const start = performance.now();
    try {
      return await call;
    } finally {
      const t = performance.now() - start;
      if (!own) spent(t);
      took(t);
    }
  };
  return {
    run: (p, a, l) => time(from.run(p, a, l)),
    fold: (p, f, l) => time(from.fold(p, f, l)),
  };
}

type Call = (w: Executor) => Promise<unknown>;

/**
 * Hands calls to workers one at a time each, in the order they came, so the time a call
 * takes is its own.
 */
export function createQueue(workers: Executor[], size = BUDGET.queue * workers.length) {
  const idle = [...workers];
  const waiting: { start(w: Executor): void; no(e: Error): void }[] = [];
  let closed = false;
  const busy = () => new SandboxError('busy', 'The worker is busy');

  const run = async (w: Executor, call: Call, spent?: (ms: number) => void) => {
    const start = performance.now();
    try {
      return await call(w);
    } finally {
      spent?.(performance.now() - start);
      const next = waiting.shift();
      if (next) next.start(w);
      else idle.push(w);
    }
  };
  const add = (call: Call, spent?: (ms: number) => void): Promise<unknown> => {
    if (closed) return Promise.reject(busy());
    const w = idle.pop();
    if (w) return run(w, call, spent);
    if (waiting.length >= size) return Promise.reject(busy());
    return new Promise((ok, no) => {
      const job = {
        start(w: Executor) {
          clearTimeout(timer);
          run(w, call, spent).then(ok, no);
        },
        no(e: Error) {
          clearTimeout(timer);
          no(e);
        },
      };
      const timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(job), 1);
        no(busy());
      }, BUDGET.waitMs);
      waiting.push(job);
    });
  };
  const over = (spent?: (ms: number) => void): Executor => ({
    run: (p, a, l) => add((w) => w.run(p, a, l), spent),
    fold: (p, f, l) => add((w) => w.fold(p, f, l), spent),
  });
  return {
    ...over(),
    timed: over,
    close() {
      closed = true;
      for (const job of waiting.splice(0)) job.no(busy());
    },
  };
}

/** A few supervised workers. */
export function createPool(file: URL, wasm: string, size = BUDGET.workers) {
  const workers = Array.from({ length: size }, () =>
    createWorker(
      () =>
        connectWorker(
          new Worker(file, {
            workerData: { wasm, cache: BUDGET.bytecodeBytes },
            resourceLimits: { maxOldGenerationSizeMb: 48, maxYoungGenerationSizeMb: 8 },
          }),
        ),
      { queue: BUDGET.queue, waitMs: BUDGET.waitMs, timeoutMs: BUDGET.timeoutMs },
    ),
  );
  const queue = createQueue(workers);
  const pool: Pool & { close(): void } = {
    ...queue,
    close: () => {
      queue.close();
      for (const w of workers) w.close();
    },
  };
  return pool;
}
