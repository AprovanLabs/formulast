// Rebuilds the catalog. `rebuild.mjs <formulas> <out>` builds another folder without checks.
import { run } from './run.mjs';

const [from, out] = process.argv.slice(2);
const { buildCatalog } = await run('scripts/build.ts');
await (from ? buildCatalog(false, out, from) : buildCatalog(true));
process.exit(0);
