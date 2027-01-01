import { connectWorker, createWorker } from '@aprovan/rules-sandbox/host';
import { runFormula } from 'formulast/runtime';

// One worker runs every formula on the page.
const worker = createWorker(
  () =>
    connectWorker(new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })),
  { timeoutMs: 10_000, startMs: 30_000, queue: 64, waitMs: 30_000, idleMs: 300_000 },
);

export const run = (program: string, inputs: unknown) => runFormula(worker, program, inputs);
/** Starts loading the engine before the first run. */
export const warm = () => void worker.run('(x) => x', [0]).catch(() => {});
