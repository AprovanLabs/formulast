import { connectWorker, createWorker } from '@aprovan/rules-sandbox/host';
import type { Values } from 'formulast';
import { type Loaded, runFormula } from 'formulast/runtime';
import type { Point, WhatIf } from 'formulast/whatif';

// One worker runs every formula on the page.
const worker = createWorker(
  () =>
    connectWorker(new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })),
  { timeoutMs: 10_000, startMs: 30_000, queue: 64, waitMs: 30_000, idleMs: 300_000 },
);

export const run = (program: string, inputs: unknown) => runFormula(worker, program, inputs);
/** Runs a what-if analysis on the same worker. */
export const analyse = async (
  f: Loaded,
  inputs: Values,
  q: WhatIf,
  o: { signal?: AbortSignal; trace?: Point[] },
) => (await import('formulast/whatif')).whatIf(worker, f, inputs, q, { ...o, follow: true });
/** Starts loading the engine before the first run. */
export const warm = () => void worker.run('(x) => x', [0]).catch(() => {});
