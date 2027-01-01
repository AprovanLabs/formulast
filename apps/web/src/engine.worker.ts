import { createBytecodeCache, createSandbox, serveWorker } from '@aprovan/rules-sandbox';

serveWorker(
  self,
  createSandbox({ bytecodeCache: createBytecodeCache({ maxBytes: 8 * 1024 * 1024 }) }),
);
