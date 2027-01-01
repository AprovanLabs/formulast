import { fileURLToPath } from 'node:url';
import { type Config, readConfig } from './config';
import { createPool } from './pool';
import { openStore } from './store';

export const here = (f: string) => fileURLToPath(new URL(f, import.meta.url));

export function boot(config: Config = readConfig(process.env)) {
  const store = openStore(process.env.CATALOG || here('./catalog'));
  const pool = createPool(new URL('./worker.mjs', import.meta.url), here('./quickjs.wasm'));
  return { config, store, pool };
}
