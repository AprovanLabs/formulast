// Prints the formulas a change touches, or nothing when the change reaches beyond `formulas/`.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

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

// Formulas that compose a changed one change with it.
if (ids.size) {
  const dirs = (d) =>
    readdirSync(d, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  const code = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? code(join(d, e.name)) : e.name.endsWith('.ts') ? [join(d, e.name)] : [],
    );
  const uses = new Map();
  for (const cat of dirs('formulas'))
    for (const slug of dirs(`formulas/${cat}`)) {
      if (slug === '_shared') continue;
      const deps = new Set();
      for (const file of code(`formulas/${cat}/${slug}`))
        for (const m of readFileSync(file, 'utf8').matchAll(
          /from\s+['"](\.[^'"]*\/formula(\.ts)?)['"]/g,
        )) {
          const dep = normalize(join(dirname(file), m[1])).split('/')[2];
          if (dep && dep !== slug) deps.add(dep);
        }
      if (deps.size) uses.set(slug, deps);
    }
  for (let grew = true; grew; ) {
    grew = false;
    for (const [slug, deps] of uses)
      if (!ids.has(slug) && [...deps].some((d) => ids.has(d))) {
        ids.add(slug);
        grew = true;
      }
  }
}
console.log([...ids].join(','));
