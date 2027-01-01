import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBytecodeCache, createSandbox } from '@aprovan/rules-sandbox';
import type { Outcome } from '../core/formula';
import { SHARED_FRAME } from '../runtime/bridge';
import { type Built, type BuiltCatalog, FILES } from '../runtime/built';
import {
  type Catalog,
  createSearch,
  type Entry,
  entryOf,
  type Loaded,
  toolName,
} from '../runtime/catalog';
import { CATEGORIES } from '../runtime/categories';
import { previewOf } from '../runtime/curation';
import { runFormula } from '../runtime/run';
import { checkFormula } from './check';
import { buildKit, type Compiled, compileFormula, discover, type Found } from './compile';

export const openSandbox = () =>
  createSandbox({ bytecodeCache: createBytecodeCache({ maxBytes: 8 * 1024 * 1024 }) });

export interface Report {
  compiled: (Compiled & { initial: Outcome })[];
  problems: { at: string; problems: string[] }[];
}

/** Compiles and checks formulas, a few at a time. */
export async function buildFormulas(
  root: string,
  kitSrc: string,
  { only, check = true }: { only?: (f: Found) => boolean; check?: boolean } = {},
) {
  const { found, problems: layout } = discover(root);
  const kit = await buildKit(kitSrc);
  const exec = await openSandbox();
  const report: Report = {
    compiled: [],
    problems: layout.length ? [{ at: 'formulas', problems: layout }] : [],
  };
  const order = (f: Found) => CATEGORIES.findIndex((c) => c.id === f.category);
  const todo = found.filter(only ?? (() => true)).sort((a, b) => order(a) - order(b));
  const done: (Report['compiled'][number] | undefined)[] = [];
  let next = 0;
  const work = async () => {
    while (next < todo.length) {
      const i = next++;
      const f = todo[i];
      const at = `formulas/${f.category}/${f.id}`;
      try {
        const c = await compileFormula(f, kit, exec);
        let initial: Outcome | undefined;
        if (check) {
          const r = await checkFormula(c, exec);
          if (r.problems.length) {
            report.problems.push({ at, problems: r.problems });
            continue;
          }
          initial = r.initial as Outcome;
        } else
          initial = (await runFormula(
            exec,
            c.program,
            c.spec.examples[0]?.inputs ?? {},
          )) as Outcome;
        done[i] = { ...c, initial };
      } catch (e) {
        report.problems.push({ at, problems: [(e as Error).message] });
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  report.compiled = done.filter((x) => !!x);
  report.problems.sort((a, b) => (a.at < b.at ? -1 : 1));
  return { kit, ...report };
}

export const describeProblems = (r: Report) =>
  r.problems
    .map((p) => `${p.at}\n${p.problems.map((m) => `  - ${m.replace(/\n/g, '\n    ')}`).join('\n')}`)
    .join('\n\n');

/** Writes the files the server reads. */
export function writeCatalog(out: string, built: Awaited<ReturnType<typeof buildFormulas>>) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, FILES.each), { recursive: true });
  const entries: Entry[] = built.compiled.map((c) => {
    const e = entryOf(c.found.id, c.found.category, c.spec);
    const preview = previewOf(c.spec, c.initial);
    return preview ? { ...e, preview } : e;
  });
  const search = createSearch(entries);
  const hash = createHash('sha256');
  for (const c of built.compiled) {
    const { id, category } = c.found;
    const { probes: _p, ...spec } = c.spec;
    const loaded: Loaded = {
      ...spec,
      id,
      category,
      tool: toolName(category, id),
      program: c.program,
      frame: c.frame,
      initial: c.initial,
      related: search.related(id).map((e) => e.id),
    };
    const one: Built = { loaded, code: c.code, widget: c.widget };
    const json = JSON.stringify(one);
    hash.update(json);
    writeFileSync(join(out, FILES.each, `${id}.json`), json);
  }
  const catalog: Catalog = { version: hash.digest('hex').slice(0, 12), formulas: entries };
  const index: BuiltCatalog = {
    ...catalog,
    frames: Object.fromEntries(
      built.compiled.map((c) => [c.frame, c.custom ? c.found.id : SHARED_FRAME]),
    ),
  };
  writeFileSync(join(out, FILES.index), JSON.stringify(index));
  writeFileSync(join(out, FILES.kit), JSON.stringify(built.kit.frame));
  return catalog;
}
