import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve, sep } from 'node:path';
import { createFrameCompiler, reactRuntime } from '@aprovan/patchwork/compile';
import type { Executor } from '@aprovan/rules-sandbox/host';
import type { BuildOptions, Plugin } from 'esbuild';
import * as esbuild from 'esbuild';
import { LIMITS } from '../core/fields';
import type { Specs } from '../core/formula';
import { SHARED_FRAME, shownOf } from '../runtime/bridge';
import { toolName } from '../runtime/catalog';
import { categoryOf } from '../runtime/categories';
import { FRAME_IMPORTS, type FrameKit, formulaFrame } from '../runtime/frame';
import { runFormula } from '../runtime/run';
import { widgetSource } from './export';
import { lean, sourceProblems } from './source';
import { trusted } from './trials';

export const SIZE = {
  /** Source in one formula's folder, tests aside. */
  sourceBytes: 48 * 1024,
  /** `.json` and `.txt` data in one folder. */
  dataBytes: 64 * 1024,
  /** The bundled program, and the exported widget. */
  programChars: 100_000,
};

export interface Found {
  id: string;
  category: string;
  dir: string;
  root: string;
}

const SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** Every `formulas/<category>/<slug>/formula.ts`. */
export function discover(root: string): { found: Found[]; problems: string[] } {
  root = resolve(root);
  const found: Found[] = [];
  const problems: string[] = [];
  const seen = new Map<string, string>();
  const dirs = (d: string) =>
    readdirSync(d, { withFileTypes: true })
      .filter((e) => !e.name.startsWith('.'))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const cat of dirs(root)) {
    if (!cat.isDirectory()) {
      if (cat.name !== 'README.md')
        problems.push(`formulas/${cat.name}: put formulas in a category folder`);
      continue;
    }
    if (!categoryOf(cat.name)) {
      problems.push(
        `formulas/${cat.name}: not a category in packages/kit/src/runtime/categories.ts`,
      );
      continue;
    }
    for (const e of dirs(join(root, cat.name))) {
      const at = `formulas/${cat.name}/${e.name}`;
      if (e.name === '_shared' && e.isDirectory()) continue;
      const dir = join(root, cat.name, e.name);
      if (!e.isDirectory() || !existsSync(join(dir, 'formula.ts'))) {
        problems.push(`${at}: expected a folder holding formula.ts`);
        continue;
      }
      if (!SLUG.test(e.name) || e.name.length > 60)
        problems.push(`${at}: name folders in lowercase-with-dashes, starting with a letter`);
      const key = toolName('', e.name);
      if (seen.has(key)) problems.push(`${at}: ${seen.get(key)} already uses this name`);
      seen.set(key, at);
      found.push({ id: e.name, category: cat.name, dir, root });
    }
  }
  return { found, problems };
}

export interface Kit {
  src: string;
  frame: FrameKit;
  /** Hash of the shared frame. */
  shared: string;
  compile: (source: string) => Promise<string>;
}

const browser: BuildOptions = {
  bundle: true,
  write: false,
  target: 'es2020',
  jsx: 'automatic',
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'silent',
  define: { 'process.env.NODE_ENV': '"production"' },
};

async function bundle(o: BuildOptions) {
  try {
    const r = await esbuild.build({ ...browser, ...o });
    return { ...r, outputFiles: r.outputFiles! };
  } catch (e: any) {
    const msgs = (e.errors ?? []).map((m: any) =>
      m.location ? `${m.location.file}:${m.location.line}: ${m.text}` : m.text,
    );
    throw new Error(msgs.join('\n') || e.message);
  }
}

/** Builds what every frame shares. `src` is the kit's source folder. */
export async function buildKit(src: string): Promise<Kit> {
  src = resolve(src);
  const runtime = await bundle({
    entryPoints: [join(src, 'ui/runtime.ts')],
    format: 'iife',
    external: ['react', 'react/jsx-runtime'],
    banner: { js: 'var require = function (n) { return window.__patchwork.modules[n]; };' },
  });
  const font = createRequire(join(src, '../package.json')).resolve(
    '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',
  );
  const face = `@font-face{font-family:'Bricolage Grotesque Variable';font-style:normal;font-display:swap;font-weight:200 800;src:url(data:font/woff2;base64,${readFileSync(font).toString('base64')}) format('woff2')}`;
  const css = await esbuild.transform(
    ['tokens.css', 'kit.css'].map((f) => readFileSync(join(src, 'ui', f), 'utf8')).join('\n'),
    {
      loader: 'css',
      minify: true,
    },
  );
  const compiler = createFrameCompiler({
    imports: FRAME_IMPORTS,
    esbuild: { build: (o) => esbuild.build(o), stop: () => {} },
    queue: 1000,
    cacheSize: 1,
  });
  const compile = async (source: string) => (await compiler.compile(source)).code;
  const frame: FrameKit = {
    runtime: [reactRuntime(), runtime.outputFiles[0].text],
    css: face + css.code,
    shared: await compile(
      "import { formulaWidget } from 'formulast/ui'; export default formulaWidget();",
    ),
  };
  return { src, frame, shared: formulaFrame(SHARED_FRAME, frame.shared, frame).hash, compile };
}

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/**
 * Lets a formula import only the kit, its own files, its category's `_shared`, and other
 * formulas' `formula.ts`, which bring their own files along.
 */
function fence(f: Found, kit: Kit, view: boolean): Plugin {
  const inside = (p: string, d: string) => p.startsWith(d + sep);
  const home = (p: string) => {
    const [category, slug] = relative(f.root, p).split(sep);
    return { category, slug, dir: join(f.root, category, slug ?? '') };
  };
  const composed = new Set<string>();
  return {
    name: 'fence',
    setup(b) {
      b.onLoad({ filter: /formula\.ts$/ }, (a) =>
        composed.has(a.path)
          ? { contents: lean(readFileSync(a.path, 'utf8')), loader: 'ts' }
          : undefined,
      );
      b.onResolve({ filter: /.*/ }, async (a) => {
        if (a.pluginData || a.kind === 'entry-point') return;
        if (a.importer === '<stdin>' || a.importer.endsWith('<stdin>')) return;
        if (inside(a.importer, kit.src)) return;
        if (a.path === 'formulast')
          return view ? { path: a.path, external: true } : { path: join(kit.src, 'core/index.ts') };
        const lib = /^formulast\/lib\/([a-z]+)$/.exec(a.path);
        if (lib && existsSync(join(kit.src, 'lib', `${lib[1]}.ts`)))
          return { path: join(kit.src, 'lib', `${lib[1]}.ts`) };
        if (view && FRAME_IMPORTS.includes(a.path)) return { path: a.path, external: true };
        if (!a.path.startsWith('.'))
          return {
            errors: [
              {
                text: view
                  ? `A view may import only react, formulast, formulast/ui, and its own files, not "${a.path}"`
                  : `A formula may import only "formulast", "formulast/lib/*", and its own files, not "${a.path}"`,
              },
            ],
          };
        const r = await b.resolve(a.path, {
          resolveDir: a.resolveDir,
          kind: a.kind,
          pluginData: true,
        });
        if (r.errors.length) return { errors: r.errors };
        const from = inside(a.importer, f.root) ? home(a.importer) : home(join(f.dir, 'x'));
        const shared = join(f.root, from.category, '_shared');
        if (!inside(r.path, from.dir) && !inside(r.path, shared)) {
          const to = inside(r.path, f.root) ? home(r.path) : undefined;
          if (view || !to || to.slug === '_shared' || r.path !== join(to.dir, 'formula.ts'))
            return {
              errors: [
                {
                  text: `"${a.path}" is outside this formula and ../_shared${view ? '' : '. To use another formula, import its formula.ts'}`,
                },
              ],
            };
          if (from.slug === '_shared')
            return {
              errors: [{ text: `"${a.path}": import other formulas from a formula's own folder` }],
            };
          if (to.dir === f.dir)
            return {
              errors: [
                { text: `"${a.path}" leads back to ${f.id}; formulas can't compose in a circle` },
              ],
            };
          composed.add(r.path);
          if (composed.size > LIMITS.composed)
            return {
              errors: [{ text: `A formula may compose at most ${LIMITS.composed} others` }],
            };
        }
        if (!/\.(tsx?|json|txt)$/.test(r.path))
          return { errors: [{ text: `"${a.path}": import only .ts, .tsx, .json, or .txt files` }] };
        if (!view && r.path.endsWith('.tsx'))
          return { errors: [{ text: `"${a.path}": keep view code out of formula.ts` }] };
        return { path: r.path };
      });
    },
  };
}

export interface Compiled {
  found: Found;
  spec: Specs;
  program: string;
  /** The program followed by its declared checks, when it has any. */
  checked?: string;
  /** The same formula as a standalone widget module. */
  widget: string;
  /** CommonJS body for its frame, when it has a custom view. */
  code?: string;
  frame: string;
  custom: boolean;
}

const isTest = (p: string) => /\.test\.tsx?$/.test(p);

/** Bundles one formula and reads its definition inside the sandbox. */
export async function compileFormula(f: Found, kit: Kit, exec: Executor): Promise<Compiled> {
  const all = files(f.dir).filter((p) => !isTest(p));
  const size = (ps: string[]) => ps.reduce((n, p) => n + statSync(p).size, 0);
  const data = all.filter((p) => /\.(json|txt)$/.test(p));
  const code = all.filter((p) => /\.tsx?$/.test(p));
  const odd = all.filter((p) => !data.includes(p) && !code.includes(p) && !p.endsWith('.md'));
  if (odd.length) throw new Error(`Unexpected file ${relative(f.dir, odd[0])}`);
  if (size(code) > SIZE.sourceBytes) throw new Error(`Source is over ${SIZE.sourceBytes} bytes`);
  if (size(data) > SIZE.dataBytes) throw new Error(`Data is over ${SIZE.dataBytes} bytes`);

  const entry = JSON.stringify(join(f.dir, 'formula.ts'));
  const guest = JSON.stringify(join(kit.src, 'build/guest.ts'));
  let setup = '';
  const wrap = async (name: string) => {
    const out = await bundle({
      stdin: {
        contents: `import f from ${entry}; import { ${name} } from ${guest}; ${setup}export default ${name}(f);`,
        resolveDir: f.dir,
      },
      format: 'iife',
      globalName: '__m',
      loader: { '.txt': 'text' },
      plugins: [fence(f, kit, false)],
      metafile: true,
      minify: false,
      minifyWhitespace: true,
      minifySyntax: true,
    });
    return {
      body: `var __formula = (function () {\n${out.outputFiles[0].text}return __m.default;\n})();`,
      inputs: Object.keys(out.metafile!.inputs)
        .map((p) => resolve(p))
        .filter((p) => p.startsWith(f.root + sep) && p.endsWith('.ts')),
    };
  };

  let main = await wrap('guest');
  const bad = main.inputs.flatMap((p) =>
    sourceProblems(readFileSync(p, 'utf8')).map((m) => `${relative(f.root, p)}: ${m}`),
  );
  if (bad.length) throw new Error(bad.join('\n'));
  const sized = (body: string) => {
    const program = `${body}\n__formula;`;
    if (program.length > SIZE.programChars)
      throw new Error(
        `The bundled formula is ${program.length} characters; the limit is ${SIZE.programChars}`,
      );
    return program;
  };
  let program = sized(main.body);
  const described = await wrap('describeGuest');
  const spec = (await exec.run(`${described.body}\n__formula;`, [], {
    ticks: 200,
    memoryBytes: 16 * 1024 * 1024,
  })) as Specs;
  if (!spec?.inputs || !spec.outputs)
    throw new Error('formula.ts must `export default defineFormula({...})`');

  // Only formulas with zone fields carry the list of zones. One that already carries it
  // and writes calendar files gets the same setup, so those files describe their zone.
  const zoned = program.includes('BEGIN:VCALENDAR') && program.includes('Unknown time zone');
  if (zoned || JSON.stringify([spec.inputs, spec.outputs]).includes('"kind":"zone"')) {
    const zones = JSON.stringify(join(kit.src, 'lib/zones.ts'));
    setup = `import { installZones } from ${zones}; installZones(); `;
    main = await wrap('guest');
    program = sized(main.body);
  }
  const checked = spec.checks?.length ? sized((await wrap('checked')).body) : undefined;

  // A malformed definition is left for the checks to explain.
  if (Array.isArray(spec.examples) && JSON.stringify(spec.inputs).includes('"follows"'))
    try {
      spec.inputs = await trusted(spec, async (v) => {
        const r = await runFormula(exec, program, v);
        return r.ok ? r.outputs : null;
      });
    } catch {}

  const widget = widgetSource(spec, (await wrap('exported')).body);
  if (widget.length > SIZE.programChars)
    throw new Error(
      `The exported widget is ${widget.length} characters; the limit is ${SIZE.programChars}`,
    );

  const viewFile = join(f.dir, 'view.tsx');
  const custom = existsSync(viewFile);
  const made = { found: f, spec, program, widget, custom, ...(checked ? { checked } : {}) };
  if (!custom) return { ...made, frame: kit.shared };
  const view = (
    await bundle({
      stdin: {
        contents: `import View from ${JSON.stringify(viewFile)}; import { formulaWidget } from 'formulast/ui'; export default formulaWidget(${JSON.stringify(shownOf(spec))}, View);`,
        resolveDir: f.dir,
      },
      format: 'esm',
      external: FRAME_IMPORTS,
      loader: { '.txt': 'text' },
      plugins: [fence(f, kit, true)],
    })
  ).outputFiles[0].text;
  const frameCode = await kit.compile(view);
  return { ...made, code: frameCode, frame: formulaFrame(f.id, frameCode, kit.frame).hash };
}
