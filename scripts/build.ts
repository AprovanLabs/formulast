import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { buildFormulas, describeProblems, writeCatalog } from 'formulast/build';
import { build as viteBuild } from 'vite';

const dist = resolve('dist');

export async function buildCatalog(check = true, out = join(dist, 'catalog'), from = 'formulas') {
  const built = await buildFormulas(from, 'packages/kit/src', { check });
  if (built.problems.length) {
    console.error(describeProblems(built));
    process.exit(1);
  }
  const catalog = writeCatalog(out, built);
  console.log(`Built ${catalog.formulas.length} formulas (${catalog.version}).`);
}

/** License texts of every package that ends up in `dist/`. */
function licenses(inputs: string[]) {
  const dirs = new Set<string>();
  for (const i of inputs) {
    const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(i);
    if (m) dirs.add(resolve(m[1]));
  }
  const req = createRequire(resolve('package.json'));
  const from = (r: NodeJS.Require, name: string) => dirname(r.resolve(`${name}/package.json`));
  const react = from(req, 'react-dom');
  dirs.add(from(req, 'react'));
  dirs.add(react);
  dirs.add(from(createRequire(join(react, 'x')), 'scheduler'));
  dirs.add(from(req, '@fontsource-variable/bricolage-grotesque'));
  dirs.add(from(createRequire(req.resolve('@aprovan/rules-sandbox/package.json')), 'quickjs-wasi'));
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const d of [...dirs].sort()) {
    if (!existsSync(join(d, 'package.json'))) continue;
    const { name, version, license } = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
    if (seen.has(`${name}@${version}`)) continue;
    seen.add(`${name}@${version}`);
    const file = readdirSync(d).find((f) => /^(licen[sc]e|copying)/i.test(f));
    parts.push(
      `${name} ${version} (${license})\n\n${file ? readFileSync(join(d, file), 'utf8').trim() : `Licensed under ${license}.`}`,
    );
  }
  return `${parts.join(`\n\n${'-'.repeat(72)}\n\n`)}\n`;
}

export async function buildAll({ web = true, check = true } = {}) {
  mkdirSync(dist, { recursive: true });
  await buildCatalog(check);
  const out = await build({
    metafile: true,
    entryPoints: {
      server: 'apps/server/src/main.ts',
      vercel: 'deploy/vercel/main.ts',
      mcp: 'apps/server/src/stdio.ts',
      worker: 'apps/server/src/worker.ts',
    },
    outdir: dist,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    minifySyntax: true,
    legalComments: 'eof',
    banner: {
      js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
    },
    logLevel: 'warning',
  });
  const wasm = createRequire(
    createRequire(import.meta.url).resolve('@aprovan/rules-sandbox/package.json'),
  ).resolve('quickjs-wasi/quickjs.wasm');
  copyFileSync(wasm, join(dist, 'quickjs.wasm'));
  for (const f of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) copyFileSync(f, join(dist, f));
  writeFileSync(join(dist, 'BUNDLED_LICENSES.txt'), licenses(Object.keys(out.metafile.inputs)));
  if (web) await viteBuild({ root: resolve('apps/web'), logLevel: 'warn' });
}
