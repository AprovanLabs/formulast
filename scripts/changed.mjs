// Prints the formulas a change touches, or nothing when the change reaches beyond `formulas/`.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const files = execFileSync('git', ['diff', '--name-only', `${process.argv[2]}...HEAD`], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);
const ids = new Set();
for (const f of files) {
  if (f.endsWith('.md')) continue;
  const m = /^formulas\/([^/]+)\/([^/]+)\//.exec(f);
  if (!m) process.exit(0);
  const [, cat, slug] = m;
  if (!existsSync(`formulas/${cat}`)) continue;
  for (const s of slug === '_shared' ? readdirSync(`formulas/${cat}`) : [slug])
    if (existsSync(`formulas/${cat}/${s}/formula.ts`)) ids.add(s);
}
console.log([...ids].join(','));
