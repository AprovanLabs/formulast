import { Worker } from 'node:worker_threads';
import { connectWorker, createWorker, type Executor } from '@aprovan/rules-sandbox/host';
import { BUDGET } from './config';

/** A few supervised workers. Each call goes to the least busy one. */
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
  const load = (w: (typeof workers)[number]) => {
    const s = w.stats();
    return s.waiting + (s.busy ? 1 : 0);
  };
  const pick = () => workers.reduce((a, b) => (load(b) < load(a) ? b : a));
  const pool: Executor & { close(): void } = {
    run: (p, a, l) => pick().run(p, a, l),
    fold: (p, f, l) => pick().fold(p, f, l),
    close: () => {
      for (const w of workers) w.close();
    },
  };
  return pool;
}
