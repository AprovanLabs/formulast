import { run } from './run.mjs';

const { buildCatalog } = await run('scripts/build.ts');
await buildCatalog(true);
process.exit(0);
