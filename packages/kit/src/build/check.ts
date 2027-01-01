import { checkOutputs, prepareInputs, widgetOf } from '@aprovan/docs/widget-def';
import type { Executor } from '@aprovan/rules-sandbox/host';
import { initialInputs, pointerOf, prepare, problem, withDefaults } from '../core/evaluate';
import {
  applies,
  changesOf,
  dependsOn,
  isRequired,
  isScalar,
  LIMITS,
  resolve,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import type { Specs } from '../core/formula';
import { RUN_LIMITS, type RunResult, runFormula } from '../runtime/run';
import type { Compiled } from './compile';
import { exampleInputs } from './export';

/** Examples must finish in half the budget a run gets. */
export const CHECK_TICKS = 100;
export const MIN_EXAMPLES = 2;

const NAME = /^[a-z][A-Za-z0-9]{0,39}$/;
const RESERVED = new Set([
  'of',
  'id',
  'class',
  'key',
  'ref',
  'children',
  'constructor',
  'prototype',
]);
const CHANGES = ['label', 'help', 'unit', 'min', 'max', 'step', 'decimals', 'default'];
const META = [
  'title',
  'summary',
  'about',
  'tags',
  'equation',
  'sources',
  'caution',
  'chart',
  'headline',
  'solve',
  'inputs',
  'outputs',
  'examples',
  'refusals',
];

/** Where `got` differs from `want`, or null. */
export function mismatch(want: unknown, got: unknown, tolerance?: number, at = ''): string | null {
  const say = () =>
    `${at || 'value'}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`;
  if (typeof want === 'number' && typeof got === 'number') {
    const tol = tolerance ?? Math.max(1e-9, Math.abs(want) * 1e-6);
    return Math.abs(want - got) <= tol ? null : say();
  }
  if (Array.isArray(want) && Array.isArray(got)) {
    if (want.length !== got.length)
      return `${at}: expected ${want.length} items, got ${got.length}`;
    for (let i = 0; i < want.length; i++) {
      const m = mismatch(want[i], got[i], tolerance, `${at}[${i}]`);
      if (m) return m;
    }
    return null;
  }
  if (want && got && typeof want === 'object' && typeof got === 'object' && !Array.isArray(want)) {
    for (const k of Object.keys(want)) {
      const m = mismatch((want as any)[k], (got as any)[k], tolerance, at ? `${at}.${k}` : k);
      if (m) return m;
    }
    return null;
  }
  return want === got ? null : say();
}

function textProblem(what: string, v: unknown, min: number, max: number) {
  if (typeof v !== 'string' || v.trim() !== v || v.length < min)
    return `${what} needs at least ${min} characters`;
  if (v.length > max) return `${what} is ${v.length} characters; keep it to ${max}`;
  return null;
}

function fieldProblems(
  name: string,
  s: Spec,
  input: boolean,
  nested: false | 'item' | 'column' = false,
): string[] {
  const out: string[] = [];
  const bad = (m: string) => out.push(`${input ? 'input' : 'output'} ${name}: ${m}`);
  if (!NAME.test(name)) bad('use a camelCase name');
  if (RESERVED.has(name)) bad('this name is reserved');
  const t = textProblem('label', s.label, 1, 48);
  if (t) bad(t);
  if (s.help !== undefined && s.help.length > 200) bad('keep help to 200 characters');
  if (s.unit !== undefined && (s.unit.length > 16 || !s.unit.trim()))
    bad('unit must be 1 to 16 characters');
  if (s.unit === '%' || s.unit === '$') bad('use f.percent or f.money');
  if (
    s.decimals !== undefined &&
    !(Number.isInteger(s.decimals) && s.decimals >= 0 && s.decimals <= 12)
  )
    bad('decimals must be 0 to 12');
  if (s.min !== undefined && s.max !== undefined && s.min > s.max) bad('min is above max');
  if (s.kind === 'number' && input && (s.min === undefined || s.max === undefined))
    bad('give number inputs a min and a max');
  if (!input && s.kind === 'number' && (s.min !== undefined || s.max !== undefined))
    bad('min and max apply to inputs only');
  if (s.maxLength !== undefined && s.maxLength > LIMITS.textMax)
    bad(`maxLength is at most ${LIMITS.textMax}`);
  if (s.kind === 'choice') {
    const n = Object.keys(s.options ?? {}).length;
    if (n < 2 || n > LIMITS.options) bad(`give 2 to ${LIMITS.options} options`);
  }
  if (!isScalar(s)) {
    if (nested) bad('lists and tables hold single values');
    if (s.max !== undefined && s.max > LIMITS.itemsMax) bad(`max is at most ${LIMITS.itemsMax}`);
    if (s.kind === 'list') {
      if (s.of!.optional) bad('list items cannot be optional');
      out.push(...fieldProblems(`${name}`, s.of!, input, 'item'));
    } else {
      const cols = Object.entries(s.columns!);
      if (!cols.length || cols.length > LIMITS.columns) bad(`give 1 to ${LIMITS.columns} columns`);
      for (const [k, c] of cols) out.push(...fieldProblems(k, c, input, 'column'));
    }
  }
  if (s.default !== undefined) {
    if (!input || nested === 'item') bad('only inputs and their table columns take a default');
    const p = problem(s, s.default);
    if (p) bad(`default ${p}`);
  }
  if (s.advanced && s.default === undefined && !s.optional)
    bad('an advanced input needs a default');
  if (s.when !== undefined) {
    if (!input || nested) bad('only top-level inputs take `when`');
    else if (isRequired(s)) bad('an input with `when` needs a default or f.optional');
    if (!Object.keys(s.when ?? {}).length) bad('`when` names no input');
  }
  if (s.follows !== undefined) {
    if (Object.keys(s.follows ?? {}).length !== 1) bad('`follows` takes exactly one input');
    for (const [k, v, c] of changesOf(s)) {
      const at = `when ${k} is ${v}`;
      for (const p of Object.keys(c))
        if (!CHANGES.includes(p)) bad(`${at}: \`follows\` can't change ${p}`);
      if (c.default !== undefined && s.default === undefined)
        bad(`${at}: give the field a default of its own too`);
      const { follows: _f, ...rest } = { ...s, ...c };
      for (const m of fieldProblems(name, rest, input, nested)) out.push(`${m} (${at})`);
    }
  }
  return out;
}

const isRecord = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Problems with how fields depend on one another. */
function linkProblems(s: Specs): string[] {
  const out: string[] = [];
  const input = (k: string) => (Object.hasOwn(s.inputs, k) ? s.inputs[k] : undefined);
  const output = (k: string) => (Object.hasOwn(s.outputs, k) ? s.outputs[k] : undefined);
  const cases = (f: Spec) =>
    f.kind === 'choice'
      ? Object.keys(f.options ?? {})
      : f.kind === 'boolean'
        ? ['true', 'false']
        : null;
  const fits = (f: Spec, v: unknown) => (v === null ? !!f.optional : !problem(f, v, false));

  const walk = (at: string, f: Spec) => {
    if (f.when)
      for (const [k, want] of Object.entries(f.when)) {
        const c = input(k);
        if (!c || !isScalar(c)) out.push(`${at}: \`when\` needs a single-value input, not ${k}`);
        else
          for (const v of [want].flat())
            if (!fits(c, v)) out.push(`${at}: ${k} can't be ${JSON.stringify(v)}`);
      }
    for (const [k, v] of changesOf(f)) {
      const c = input(k);
      const ok = c && cases(c);
      if (!ok) out.push(`${at}: \`follows\` needs a choice or boolean input, not ${k}`);
      else if (!ok.includes(v)) out.push(`${at}: ${k} has no value ${v}`);
    }
    if (f.of) walk(at, f.of);
    for (const [c, col] of Object.entries(f.columns ?? {})) walk(`${at}.${c}`, col);
  };
  for (const [k, f] of Object.entries(s.inputs)) {
    walk(`input ${k}`, f);
    const seen = new Set<string>();
    const loops = (d: string): boolean => {
      if (d === k) return true;
      if (seen.has(d) || !input(d)) return false;
      seen.add(d);
      return dependsOn(input(d)!).some(loops);
    };
    if (dependsOn(f).some(loops)) out.push(`input ${k} depends on itself`);
  }
  for (const [k, f] of Object.entries(s.outputs)) walk(`output ${k}`, f);

  const single = (k: unknown) => typeof k === 'string' && !!output(k) && isScalar(output(k)!);
  const h = s.headline;
  if (typeof h === 'string') {
    if (!['text', 'choice'].includes(output(h)?.kind ?? ''))
      out.push(`headline ${h} must be a text or choice output that names another output`);
  } else if (h !== undefined) {
    if (!isRecord(h) || Object.keys(h).length !== 1)
      out.push('headline takes one output name or a map over one field');
    else {
      const [k, map] = Object.entries(h)[0];
      const c = input(k) ?? output(k);
      if (!c || !isScalar(c)) out.push(`headline: no single-value field ${k}`);
      for (const [v, to] of Object.entries(isRecord(map) ? map : {})) {
        const ok = c && cases(c);
        if (ok && !ok.includes(v)) out.push(`headline: ${k} has no value ${v}`);
        if (!single(to)) out.push(`headline: ${to} is not a single-value output`);
      }
    }
  }
  if (s.solve !== undefined) {
    const { inputs, count } = s.solve ?? ({} as any);
    if (!Array.isArray(inputs) || new Set(inputs).size !== inputs.length)
      out.push('solve.inputs must list distinct inputs');
    else {
      for (const k of inputs)
        if (!input(k)?.optional) out.push(`solve input ${k} must be an optional input`);
      if (!Number.isInteger(count) || count < 1 || count >= inputs.length)
        out.push('solve.count must be at least 1 and below the number of inputs');
    }
  }
  return out;
}

/** Problems with a definition alone. */
export function specProblems(s: Specs): string[] {
  const out: string[] = [];
  const add = (m: string | null) => m && out.push(m);
  for (const k of Object.keys(s)) if (!META.includes(k)) out.push(`unknown property ${k}`);
  add(textProblem('title', s.title, 2, 60));
  add(textProblem('summary', s.summary, 20, 140));
  add(textProblem('about', s.about, 60, 900));
  if (typeof s.summary === 'string' && !/[.]$/.test(s.summary))
    out.push('end the summary with a period');
  if (typeof s.title === 'string' && /calculator$/i.test(s.title))
    out.push('leave "calculator" out of the title');
  if (/\bTODO\b/.test(`${s.summary} ${s.about}`) || s.tags?.includes?.('todo'))
    out.push('replace the template text');
  if (s.caution !== undefined) add(textProblem('caution', s.caution, 10, 240));
  if (s.equation !== undefined) add(textProblem('equation', s.equation, 3, 800));
  if (!Array.isArray(s.tags) || s.tags.length < 2 || s.tags.length > 10)
    out.push('give 2 to 10 tags');
  else
    for (const t of s.tags)
      if (typeof t !== 'string' || t !== t.toLowerCase().trim() || !t || t.length > 32)
        out.push(`tag "${t}" must be lowercase and at most 32 characters`);
  for (const src of s.sources ?? []) {
    add(textProblem('source title', src.title, 3, 160));
    if (src.url !== undefined && !/^https:\/\/\S+$/.test(src.url))
      out.push(`source url must be https: ${src.url}`);
  }
  const ins = Object.entries(s.inputs);
  const outs = Object.entries(s.outputs);
  if (!ins.length || ins.length > LIMITS.inputs) out.push(`give 1 to ${LIMITS.inputs} inputs`);
  if (!outs.length || outs.length > LIMITS.outputs) out.push(`give 1 to ${LIMITS.outputs} outputs`);
  for (const [k, f] of ins) out.push(...fieldProblems(k, f, true));
  for (const [k, f] of outs) {
    if (Object.hasOwn(s.inputs, k)) out.push(`${k} is both an input and an output`);
    out.push(...fieldProblems(k, f, false));
  }
  if (!out.length) out.push(...linkProblems(s));
  if (s.chart) {
    const { type, table, x, y, scale } = s.chart;
    if (scale !== undefined && scale !== 'fit' && scale !== 'log')
      out.push('chart scale is fit or log');
    else if (scale && type === 'bar') out.push('chart scale applies to line charts');
    const cols = s.outputs[table]?.columns;
    if (type !== 'line' && type !== 'bar') out.push('chart type is line or bar');
    if (!cols) out.push(`chart table ${table} is not a table output`);
    else {
      if (!cols[x]) out.push(`chart x ${x} is not a column`);
      if (!y?.length || y.length > 4) out.push('chart y takes 1 to 4 columns');
      for (const c of y ?? [])
        if (cols[c]?.kind !== 'number') out.push(`chart y ${c} is not a number column`);
    }
  }
  if (s.examples.length < MIN_EXAMPLES || s.examples.length > LIMITS.examples)
    out.push(`give ${MIN_EXAMPLES} to ${LIMITS.examples} examples`);
  const titles = new Set<string>();
  for (const e of s.examples) {
    add(textProblem('example title', e.title, 2, 48));
    if (titles.has(e.title)) out.push(`two examples are titled "${e.title}"`);
    titles.add(e.title);
    const keys = Object.keys(e.outputs ?? {});
    if (!keys.length) out.push(`example "${e.title}" expects no outputs`);
    for (const k of keys)
      if (!Object.hasOwn(s.outputs, k)) out.push(`example "${e.title}": no output ${k}`);
    if (e.tolerance !== undefined && !(e.tolerance >= 0))
      out.push(`example "${e.title}": bad tolerance`);
  }
  return out;
}

/** Unusual but allowed values for one input. */
function edges(s: Spec, now: Value): Value[] {
  const out: Value[] = s.optional ? [null] : [];
  switch (s.kind) {
    case 'number':
      out.push(s.min!, s.max!);
      if (s.min! < 0 && s.max! > 0) out.push(0);
      break;
    case 'boolean':
      out.push(!now);
      break;
    case 'choice':
      out.push(...Object.keys(s.options!).slice(0, 12));
      break;
    case 'date':
      out.push('1900-01-01', '2000-02-29', '2100-12-31');
      break;
    case 'text':
      out.push('', ' ', '0', 'abc 123 !?', 'é—ü');
      break;
    case 'list':
    case 'table': {
      const list = now as any[];
      if ((s.min ?? 0) === 0) out.push([]);
      else if (s.min! <= list.length) out.push(list.slice(0, s.min));
      const max = s.max ?? LIMITS.items;
      if (list.length) out.push(Array.from({ length: max }, (_, i) => list[i % list.length]));
      break;
    }
  }
  return out.filter((v) => JSON.stringify(v) !== JSON.stringify(now));
}

/** Every check a formula passes before it ships. */
export async function checkFormula(
  c: Compiled,
  exec: Executor,
): Promise<{ problems: string[]; initial?: RunResult }> {
  const s = c.spec;
  const probe: Executor = { ...exec, run: (p, a, l) => exec.run(p, [...a, true], l) };
  const problems = specProblems(s);
  if (problems.length) return { problems };

  const w = widgetOf(c.widget);
  if (!w.def || !w.computes) return { problems: [`exported widget: ${w.problem ?? 'unreadable'}`] };
  const exported = `${c.widget
    .slice(c.widget.indexOf('var __formula'))
    .replace(/export function compute/, 'function compute')}\ncompute;`;

  let initial: RunResult | undefined;
  for (const e of s.examples) {
    const at = `example "${e.title}"`;
    const r = await runFormula(probe, c.program, e.inputs, { ...RUN_LIMITS, ticks: CHECK_TICKS });
    if (!r.ok) {
      problems.push(
        `${at}: ${r.kind === 'limit' ? `over the budget for examples (${CHECK_TICKS} ticks) or too large` : r.error}`,
      );
      continue;
    }
    initial ??= r;
    const m = mismatch(e.outputs, r.outputs, e.tolerance);
    if (m) problems.push(`${at}: ${m}`);
    const pointer = pointerOf(s);
    if (pointer) {
      const to = r.outputs[pointer] as string;
      if (to === pointer || !Object.hasOwn(s.outputs, to) || !isScalar(s.outputs[to]))
        problems.push(`${at}: ${pointer} is "${to}", which names no single-value output`);
    }
    if (s.solve) {
      const given = s.solve.inputs.filter((k) => (e.inputs[k] ?? null) !== null).length;
      if (given !== s.solve.count)
        problems.push(`${at}: gives ${given} of the solve inputs, not ${s.solve.count}`);
    }
    const again = await runFormula(exec, c.program, e.inputs);
    if (JSON.stringify(again) !== JSON.stringify(r)) problems.push(`${at}: two runs differ`);
    try {
      const ready = prepareInputs(w.def, exampleInputs(s, e.inputs) as any);
      if (ready.problems.length) throw new Error(ready.problems[0]);
      const got = checkOutputs(w.def, await exec.run(exported, [ready.inputs], RUN_LIMITS));
      const d = mismatch(r.outputs, got, 0);
      if (d) problems.push(`${at}: exported widget differs at ${d}`);
    } catch (err) {
      problems.push(`${at}: exported widget failed: ${(err as Error).message}`);
    }
  }
  if (!initial) return { problems };

  for (const [i, x] of s.refusals.entries()) {
    const r = await runFormula(probe, c.program, x.inputs);
    if (r.ok) problems.push(`refusal ${i + 1} was accepted`);
    else if (r.kind !== 'invalid') problems.push(`refusal ${i + 1} failed: ${r.error}`);
    else if (x.message && !r.error.includes(x.message))
      problems.push(`refusal ${i + 1} said "${r.error}", expected "${x.message}"`);
  }

  const base = initialInputs(s);
  const probes: Values[] = [];
  for (const [k, f] of Object.entries(s.inputs)) {
    // A field that depends on others is also tried in each example that sets it up differently.
    const starts = [base];
    if (dependsOn(f).length) {
      const seen = new Set([JSON.stringify([applies(f, base), resolve(f, base)])]);
      for (const e of s.examples.slice(1)) {
        const other = withDefaults(s.inputs, e.inputs);
        const key = JSON.stringify([applies(f, other), resolve(f, other)]);
        if (!seen.has(key)) starts.push(other);
        seen.add(key);
      }
    }
    for (const from of starts) {
      if (!applies(f, from)) continue;
      for (const v of edges(resolve(f, from), from[k])) {
        const p = { ...from, [k]: v };
        for (const [d, g] of Object.entries(s.inputs)) {
          if (!g.follows?.[k]) continue;
          const next = resolve(g, p);
          if (
            next.default !== undefined &&
            (p[d] === resolve(g, from).default || problem(next, p[d]))
          )
            p[d] = next.default;
        }
        probes.push(p);
      }
    }
  }
  for (const end of ['min', 'max'] as const) {
    const all = { ...base };
    for (const [k, f] of Object.entries(s.inputs))
      if (f.kind === 'number') all[k] = resolve(f, base)[end]!;
    probes.push(all);
  }
  let found = 0;
  for (const p of probes.slice(0, 120)) {
    if (!prepare(s.inputs, p).ok) continue;
    const r = await runFormula(probe, c.program, p);
    if (!r.ok && r.kind !== 'invalid') {
      const changed = Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== base[k]));
      problems.push(
        `${r.error} (${r.kind}) with ${JSON.stringify(changed).slice(0, 200)}. Refuse such inputs or tighten the bounds.`,
      );
      if (++found >= 3) break;
    }
  }
  return { problems, initial };
}
