import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { createBytecodeCache, createSandbox, serveWorker } from '@aprovan/rules-sandbox';

serveWorker(
  parentPort!,
  createSandbox({
    wasm: readFileSync(workerData.wasm),
    bytecodeCache: createBytecodeCache({ maxBytes: workerData.cache }),
  }),
);
