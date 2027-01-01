import { checkOutputs, prepareInputs, widgetOf } from '@aprovan/docs/widget-def';
import type { Executor } from '@aprovan/rules-sandbox/host';
import {
  chartsOf,
  countOf,
  initialInputs,
  pointerOf,
  prepare,
  problem,
  withDefaults,
} from '../core/evaluate';
import {
  applies,
  type Conditions,
  changed,
  changesOf,
  computedReads,
  dependsOn,
  followed,
  type Grid,
  isBlock,
  isRequired,
  isScalar,
  isSometimes,
  known,
  LIMITS,
  maxColumns,
  maxItems,
  maxText,
  meets,
  type Row,
  readsOf,
  resolve,
  type Spec,
  setsOf,
  type Value,
  type Values,
} from '../core/fields';
import { siParts } from '../core/format';
import type { AnyChart, Chart, DragHandle, RefLine, Specs } from '../core/formula';
import { cycles, treeLayout } from '../lib/layout';
import { installZones } from '../lib/zones';
import { FILE_TYPES } from '../runtime/files';
import { RUN_LIMITS, type RunResult, runFormula } from '../runtime/run';
import type { Compiled } from './compile';
import { exampleInputs } from './export';

/** Examples must finish in half the budget a run gets. */
export const CHECK_TICKS = 100;
export const MIN_EXAMPLES = 2;

installZones();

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
const CHANGES = [
  'label',
  'help',
  'unit',
  'min',
  'max',
  'step',
  'decimals',
  'default',
  'currency',
  'syntax',
  'format',
  'convert',
];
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
  'moreCharts',
  'steps',
  'layout',
  'inputs',
  'outputs',
  'examples',
  'refusals',
  'checks',
  'probes',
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
  const longest = s.syntax !== undefined || s.kind === 'json' ? LIMITS.bulk : LIMITS.textMax;
  if (s.maxLength !== undefined && s.maxLength > longest) bad(`maxLength is at most ${longest}`);
  if (s.syntax !== undefined) {
    if (!Object.hasOwn(FILE_TYPES, s.syntax))
      bad(`syntax is one of ${Object.keys(FILE_TYPES).join(', ')}`);
    if (nested) bad('use f.text inside lists and tables');
  }
  if (s.currency !== undefined && (s.format !== 'money' || !/^[A-Z]{3}$/.test(s.currency)))
    bad('currency is a three-letter code such as EUR, on f.money');
  if (s.format === 'seed' && (!input || nested)) bad('f.seed is for top-level inputs');
  if (s.format === 'duration' && s.unit !== undefined && !['s', 'min', 'h', 'd'].includes(s.unit))
    bad('a duration unit is s, min, h, or d');
  if (s.hidden && (input || nested)) bad('f.hidden is for top-level outputs');
  if (s.off !== undefined) bad('unknown property off');
  if (s.si !== undefined) {
    if (input) bad('si applies to outputs only');
    else if (!s.unit || !siParts(s.unit))
      bad(`si needs an SI unit such as W, Ω, or m, not ${s.unit}`);
  }
  if (s.convert !== undefined) {
    if (!input) bad('convert applies to inputs only');
    else if (s.kind === 'choice' || s.kind === 'boolean') {
      if (typeof s.convert !== 'boolean' || nested)
        bad('convert on a top-level choice or boolean is true or false');
    } else if (s.convert !== false && s.convert !== 'difference')
      bad("convert is false or 'difference'");
  }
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
    } else if (s.kind === 'grid') {
      if (s.of) out.push(...fieldProblems(`${name}`, s.of, input, 'item'));
      if (maxColumns(s) > LIMITS.gridColumnsMax || maxColumns(s) < 1)
        bad(`maxColumns is 1 to ${LIMITS.gridColumnsMax}`);
      if ((s.minColumns ?? 0) > maxColumns(s)) bad('minColumns is above maxColumns');
      if (!input && s.minColumns !== undefined) bad('minColumns applies to inputs only');
    } else if (s.kind === 'json') {
      if (s.shape !== undefined && s.shape !== 'object' && s.shape !== 'array')
        bad('shape is object or array');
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
    if (!input || nested === 'item') bad('only inputs and their table columns take `when`');
    else if (isRequired(s) && (s.kind === 'grid' || s.kind === 'json'))
      bad(`a ${s.kind} input with \`when\` needs a default`);
    const w = shapeProblem(s.when);
    if (w) bad(w);
  }
  if (s.follows !== undefined) {
    const list = Array.isArray(s.follows);
    if (!Object.keys(s.follows ?? {}).length)
      return [...out, `${input ? 'input' : 'output'} ${name}: \`follows\` names no input`];
    if (list)
      for (const [i, r] of (s.follows as any[]).entries()) {
        const w = isRecord(r) ? shapeProblem(r.when) : 'each rule is an object';
        if (w) bad(`rule ${i + 1}: ${w}`);
      }
    if (out.length && list) return out;
    for (const [k, v, c] of changesOf(s)) {
      const at = list ? `rule ${Number(v) + 1}` : `when ${k} is ${v}`;
      for (const p of Object.keys(c))
        if (!CHANGES.includes(p)) bad(`${at}: \`follows\` can't change ${p}`);
      if (c.default !== undefined && s.default === undefined)
        bad(`${at}: give the field a default of its own too`);
      if (
        c.format !== undefined &&
        (s.kind !== 'number' ||
          !['plain', 'money', 'percent'].includes(c.format) ||
          !['plain', 'money', 'percent'].includes(s.format ?? 'plain'))
      )
        bad(`${at}: format switches a number between plain, money, and percent`);
      if (c.convert !== undefined) {
        const n = [c.convert].flat();
        if (s.kind !== 'number' || (!input && c.convert !== 'difference'))
          bad(`${at}: convert applies to number inputs, or as 'difference' to number outputs`);
        else if (
          c.convert !== false &&
          c.convert !== 'difference' &&
          !(
            (typeof c.convert === 'number' || (Array.isArray(c.convert) && n.length === 2)) &&
            n.every(Number.isFinite) &&
            n[0] !== 0
          )
        )
          bad(`${at}: convert is false, 'difference', a factor, or [factor, offset]`);
      }
      const { follows: _f, ...rest } = changed(s, c);
      for (const m of fieldProblems(name, rest, input, nested)) out.push(`${m} (${at})`);
    }
  }
  return out;
}

const isRecord = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const TESTS = ['above', 'atLeast', 'below', 'atMost', 'not'];

function shapeProblem(w: unknown): string | null {
  const sets = Array.isArray(w) ? w : [w];
  if (!sets.length || sets.some((x) => !isRecord(x) || !Object.keys(x).length))
    return '`when` names no input';
  for (const set of sets)
    for (const [k, t] of Object.entries(set))
      if (isRecord(t) && (!Object.keys(t).length || Object.keys(t).some((o) => !TESTS.includes(o))))
        return `${k}: a test takes ${TESTS.join(', ')}`;
  return null;
}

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
  const fits = (f: Spec, v: unknown) =>
    v === null ? !!f.optional || isSometimes(f) : !problem(f, v, false);

  const test = (at: string, w: Conditions | undefined, outputs: boolean) => {
    for (const set of setsOf(w))
      for (const [k, want] of Object.entries(set)) {
        const c = input(k) ?? (outputs ? output(k) : undefined);
        if (!c || !isScalar(c)) {
          out.push(
            `${at}: \`when\` needs a single-value input${outputs ? ' or output' : ''}, not ${k}`,
          );
          continue;
        }
        const values = isRecord(want)
          ? (want as any).not === undefined
            ? []
            : [(want as any).not].flat()
          : [want].flat();
        for (const v of values)
          if (!fits(c, v)) out.push(`${at}: ${k} can't be ${JSON.stringify(v)}`);
        if (isRecord(want))
          for (const o of TESTS.slice(0, 4)) {
            const v = (want as any)[o];
            if (v === undefined) continue;
            if (!CLOCKS.includes(c.kind))
              out.push(`${at}: ${o} needs a number, date, or time, not ${k}`);
            else if (problem(c, v, false))
              out.push(`${at}: ${k} ${o} ${JSON.stringify(v)} ${problem(c, v, false)}`);
          }
      }
  };
  const late = (w: Conditions | undefined) => readsOf(w).some((k) => !input(k) && output(k));

  const walk = (at: string, f: Spec, isInput: boolean) => {
    test(at, f.when, true);
    if (late(f.when) && isRequired(f))
      out.push(`${at}: an input that depends on an output needs a default or f.optional`);
    if (Array.isArray(f.follows)) {
      for (const [i, r] of f.follows.entries()) {
        test(`${at} rule ${i + 1}`, r.when, !isInput);
        if (isInput && late(r.when)) out.push(`${at}: an input can't follow an output`);
      }
    } else
      for (const [k, v] of changesOf(f)) {
        const c = input(k) ?? (isInput ? undefined : output(k));
        const ok = c && cases(c);
        if (!ok) out.push(`${at}: \`follows\` needs a choice or boolean input, not ${k}`);
        else if (!ok.includes(v)) out.push(`${at}: ${k} has no value ${v}`);
      }
    if (f.of) walk(at, f.of, isInput);
    for (const [c, col] of Object.entries(f.columns ?? {})) walk(`${at}.${c}`, col, isInput);
  };
  for (const [k, f] of Object.entries(s.inputs)) {
    walk(`input ${k}`, f, true);
    const seen = new Set<string>();
    const loops = (d: string): boolean => {
      if (d === k) return true;
      if (seen.has(d) || !input(d)) return false;
      seen.add(d);
      return dependsOn(input(d)!).some(loops);
    };
    if (dependsOn(f).some(loops)) out.push(`input ${k} depends on itself`);
  }
  for (const [k, f] of Object.entries(s.outputs)) walk(`output ${k}`, f, false);

  const single = (k: unknown) =>
    typeof k === 'string' && !!output(k) && !isBlock(output(k)!) && !output(k)!.hidden;
  const h = s.headline;
  if (typeof h === 'string') {
    if (!['text', 'choice'].includes(output(h)?.kind ?? ''))
      out.push(`headline ${h} must be a text or choice output that names another output`);
  } else if (h !== undefined && h !== false) {
    if (!isRecord(h) || Object.keys(h).length !== 1)
      out.push('headline takes one output name, a map over one field, or false');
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
      const fitsCount = (n: unknown) =>
        Number.isInteger(n) && (n as number) >= 1 && (n as number) < inputs.length;
      if (isRecord(count) && Object.keys(count).length === 1) {
        const [k, map] = Object.entries(count)[0];
        const ok = input(k) && cases(input(k)!);
        if (!ok || !isRecord(map))
          out.push(`solve.count needs a choice or boolean input, not ${k}`);
        else {
          for (const v of ok)
            if (map[v] !== 0 && !fitsCount(map[v]))
              out.push(`solve.count for ${k} ${v} must be from 0 to below the number of inputs`);
          for (const v of Object.keys(map))
            if (!ok.includes(v)) out.push(`solve.count: ${k} has no value ${v}`);
        }
      } else if (!fitsCount(count))
        out.push('solve.count must be at least 1 and below the number of inputs');
    }
  }
  for (const c of chartsOf(s))
    if (c.when !== undefined) {
      const w = shapeProblem(c.when);
      if (w) out.push(`chart: ${w}`);
      else test('chart', c.when, true);
    }
  if (s.layout !== undefined && s.layout !== 'canvas') out.push("layout is 'canvas'");
  if (s.steps !== undefined) {
    if (!Array.isArray(s.steps) || s.steps.length < 2 || s.steps.length > LIMITS.steps)
      out.push(`give 2 to ${LIMITS.steps} steps`);
    else {
      const used = new Set<string>();
      for (const [i, st] of s.steps.entries()) {
        const at = `step ${i + 1}`;
        if (!isRecord(st)) {
          out.push(`${at} must be an object`);
          continue;
        }
        for (const k of Object.keys(st))
          if (!['title', 'help', 'inputs', 'outputs'].includes(k)) out.push(`${at} has no ${k}`);
        const t = textProblem(`${at} title`, st.title, 2, 40);
        if (t) out.push(t);
        if (st.help !== undefined && (typeof st.help !== 'string' || st.help.length > 240))
          out.push(`${at}: keep help to 240 characters`);
        if (!Array.isArray(st.inputs) || !st.inputs.length) out.push(`${at} needs inputs`);
        else
          for (const k of st.inputs) {
            if (!input(k)) out.push(`${at}: no input ${k}`);
            else if (used.has(k)) out.push(`${at}: ${k} is in two steps`);
            used.add(k);
          }
        if (st.outputs !== undefined && !Array.isArray(st.outputs))
          out.push(`${at}: outputs is a list`);
        else
          for (const k of st.outputs ?? [])
            if (!single(k)) out.push(`${at}: ${k} is not a single-value output`);
      }
    }
  }
  return out;
}

const CLOCKS = ['number', 'date', 'time', 'datetime'];
const AXES = ['x', 'y', 'scale', 'xScale', 'xRange', 'yRange', 'lines', 'handles'];
const CHART_KEYS: Record<AnyChart['type'], string[]> = {
  line: [...AXES, 'group', 'curve', 'points'],
  area: ['x', 'y', 'xScale', 'xRange', 'yRange', 'lines', 'handles', 'curve', 'stacked'],
  bar: ['x', 'y', 'scale', 'lines', 'stacked'],
  scatter: [...AXES, 'group', 'label', 'size', 'trend'],
  band: [...AXES, 'bands', 'curve', 'points'],
  timeline: ['label', 'start', 'end', 'lane', 'group', 'lines'],
  calendar: ['date', 'label', 'value', 'group'],
  heatmap: ['x', 'y', 'value', 'center', 'range'],
  waterfall: ['x', 'y', 'total'],
  flow: ['from', 'to', 'value'],
  network: ['from', 'to', 'value', 'group'],
  treemap: ['label', 'value', 'group'],
  layout: [
    'x',
    'y',
    'width',
    'height',
    'label',
    'group',
    'panel',
    'cut',
    'bounds',
    'drag',
    'resize',
    'step',
  ],
  box: ['x', 'low', 'q1', 'median', 'q3', 'high', 'outliers', 'scale', 'lines'],
  venn: ['sets', 'value'],
  tree: ['label', 'parent', 'value', 'edge', 'group', 'chosen'],
};
const GRIDDED = ['line', 'area', 'bar', 'scatter', 'heatmap', 'flow', 'network'];

const isRange = (r: unknown) =>
  Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[0] < r[1];

/** Problems with the rows an example gives a chart. */
function drawnProblem(c: AnyChart, rows: Row[]): string | null {
  if (c.type === 'flow') {
    const links = rows
      .filter((r) => Number(r[c.value!]) > 0)
      .map((r) => ({ from: String(r[c.from!]), to: String(r[c.to!]) }));
    const back = cycles(links);
    if (back.length) {
      const l = links[back[0]];
      return `${l.from} → ${l.to} closes a loop; use a network chart for loops`;
    }
  }
  if (c.type === 'tree') {
    const at = new Map<unknown, number>();
    for (const [i, r] of rows.entries()) {
      if (at.has(r[c.label])) return `two nodes are named ${r[c.label]}`;
      at.set(r[c.label], i);
    }
    const up = rows.map((r) => r[c.parent]);
    const lost = up.find((p) => p !== null && p !== '' && !at.has(p));
    if (lost !== undefined) return `no node is named ${lost}`;
    const parents = up.map((p) => (p === null || p === '' ? -1 : at.get(p)!));
    if (parents.some((p, i) => p === i) || treeLayout(parents).length < rows.length)
      return 'parents form a loop';
  }
  return null;
}

/** Problems with a declared chart. */
function chartProblems(c: AnyChart, s: Specs): string[] {
  const out: string[] = [];
  const bad = (m: string) => out.push(`chart ${m}`);
  if (!Object.hasOwn(CHART_KEYS, c.type))
    return [`chart type is one of ${Object.keys(CHART_KEYS).join(', ')}`];
  for (const k of Object.keys(c))
    if (!['type', 'table', 'title', 'when', 'open', ...CHART_KEYS[c.type]].includes(k))
      bad(`${c.type} has no ${k}`);
  if (c.open !== undefined && typeof c.open !== 'boolean') bad('open is true or false');
  const src = Object.hasOwn(s.outputs, c.table) ? s.outputs[c.table] : undefined;
  const named = (k: unknown, both = true): Spec | undefined =>
    typeof k !== 'string'
      ? undefined
      : Object.hasOwn(s.inputs, k)
        ? s.inputs[k]
        : both && Object.hasOwn(s.outputs, k)
          ? s.outputs[k]
          : undefined;
  const step = (v: unknown) => {
    if (v !== undefined && !(typeof v === 'number' && v > 0 && Number.isFinite(v)))
      bad('step must be a positive number');
  };
  if (c.type === 'heatmap') {
    if (c.center !== undefined && !Number.isFinite(c.center)) bad('center must be a number');
    if (c.range !== undefined && !isRange(c.range)) bad('range is [low, high]');
  }
  if (src?.kind === 'grid' && GRIDDED.includes(c.type)) {
    if (src.of && src.of.kind !== 'number' && !['line', 'area', 'bar', 'scatter'].includes(c.type))
      bad(`${c.table} must hold numbers`);
    const fixed = [
      'x',
      'y',
      'from',
      'to',
      'value',
      'group',
      'label',
      'size',
      'trend',
      'points',
      'handles',
    ];
    for (const k of fixed)
      if (k in c) bad(`over a grid takes no ${k}; its columns come from the data`);
    const g = c as Chart;
    if (g.scale !== undefined && (!['fit', 'log'].includes(g.scale) || g.type === 'bar'))
      bad('scale is fit or log, on line and scatter charts');
    if (g.xScale !== undefined && g.xScale !== 'log') bad('xScale is log');
    if (g.curve !== undefined && g.curve !== 'step') bad("curve is 'step'");
    if (g.stacked !== undefined && typeof g.stacked !== 'boolean') bad('stacked is true or false');
    if (g.lines !== undefined && (!Array.isArray(g.lines) || g.lines.length > LIMITS.lines))
      return [...out, `chart: give at most ${LIMITS.lines} lines`];
    if (g.xRange !== undefined && !isRange(g.xRange)) bad('xRange is [low, high]');
    if (g.yRange !== undefined && !isRange(g.yRange)) bad('yRange is [low, high]');
    for (const l of g.lines ?? [])
      if (typeof l?.y !== 'number') bad('lines over a grid take a fixed y');
    return out;
  }
  const cols = src?.columns;
  if (!cols) return [...out, `chart table ${c.table} is not a table output`];
  const col = (what: string, k: unknown, kinds?: string[], optional = false) => {
    if (k === undefined && optional) return undefined;
    const f = typeof k === 'string' && Object.hasOwn(cols, k) ? cols[k] : undefined;
    if (!f) bad(`${what} ${k} is not a column`);
    else if (kinds && !kinds.includes(f.kind))
      bad(`${what} ${k} is not a ${kinds.join(' or ')} column`);
    else return f;
    return undefined;
  };
  const lines = (given: RefLine[] | undefined, x: Spec | undefined, flat: boolean) => {
    if (given === undefined) return;
    if (!Array.isArray(given) || given.length > LIMITS.lines)
      return bad(`lines takes up to ${LIMITS.lines} lines`);
    for (const l of given) {
      const across = l?.y !== undefined;
      if (across === (l?.x !== undefined)) {
        bad('lines need either x or y');
        continue;
      }
      if (across && !flat) bad('lines here take only x');
      if (l.label !== undefined && (typeof l.label !== 'string' || l.label.length > 40))
        bad('line labels are at most 40 characters');
      const at = across ? l.y : l.x;
      const kind = across ? 'number' : x?.kind;
      if (!across && (!kind || !CLOCKS.includes(kind))) {
        bad('x lines need a number, date, or time along the bottom');
        continue;
      }
      if (typeof at === 'number') {
        if (kind !== 'number' || !Number.isFinite(at)) bad(`line ${at} must name a ${kind} field`);
        continue;
      }
      const f =
        typeof at === 'string'
          ? Object.hasOwn(s.outputs, at)
            ? s.outputs[at]
            : Object.hasOwn(s.inputs, at)
              ? s.inputs[at]
              : undefined
          : undefined;
      if (!f || f.kind !== kind) bad(`line ${at} is not a ${kind} input or output`);
    }
  };

  if (c.type === 'timeline') {
    col('label', c.label);
    const a = col('start', c.start, CLOCKS);
    const b = col('end', c.end, CLOCKS);
    if (a && b && a.kind !== b.kind) bad('start and end must be the same kind');
    col('lane', c.lane, undefined, true);
    col('group', c.group, undefined, true);
    lines(c.lines, a, false);
    return out;
  }
  if (c.type === 'calendar') {
    col('date', c.date, ['date', 'datetime']);
    col('label', c.label, undefined, true);
    col('value', c.value, ['number'], true);
    col('group', c.group, undefined, true);
    if (c.value !== undefined && c.group !== undefined) bad('calendar takes value or group');
    return out;
  }
  const N = ['number'];
  const B = ['boolean'];
  switch (c.type) {
    case 'heatmap':
      col('x', c.x);
      if (Array.isArray(c.y)) {
        if (!c.y.length) bad('y names no columns');
        for (const k of c.y) col('y', k, N);
        if (c.value !== undefined) bad('value goes with a single y');
      } else {
        col('y', c.y);
        col('value', c.value, N);
      }
      return out;
    case 'waterfall':
      col('x', c.x);
      col('y', c.y, N);
      col('total', c.total, B, true);
      return out;
    case 'flow':
    case 'network':
      col('from', c.from);
      col('to', c.to);
      col('value', c.value, N, c.type === 'network');
      if (c.type === 'network') col('group', c.group, undefined, true);
      return out;
    case 'treemap':
      col('label', c.label);
      col('value', c.value, N);
      col('group', c.group, undefined, true);
      return out;
    case 'layout': {
      for (const k of ['x', 'y', 'width', 'height'] as const) col(k, c[k], N);
      for (const k of ['label', 'group', 'panel'] as const) col(k, c[k], undefined, true);
      col('cut', c.cut, B, true);
      step(c.step);
      if (c.bounds !== undefined) {
        if (!Array.isArray(c.bounds) || c.bounds.length !== 2) bad('bounds is [width, height]');
        else
          for (const v of c.bounds)
            if (typeof v === 'number' ? !(v > 0) : named(v)?.kind !== 'number')
              bad(`bounds ${v} is not a positive number or a number field`);
      }
      if (c.drag !== undefined) {
        const t = named(c.drag, false)?.columns;
        if (!t) bad(`drag ${c.drag} is not a table input`);
        else
          for (const k of c.resize ? [c.x, c.y, c.width, c.height] : [c.x, c.y])
            if (t[k]?.kind !== 'number') bad(`drag needs a number column ${k} in ${c.drag}`);
      } else if (c.resize !== undefined) bad('resize needs drag');
      return out;
    }
    case 'box':
      col('x', c.x);
      for (const k of ['low', 'q1', 'median', 'q3', 'high'] as const) col(k, c[k], N);
      col('outliers', c.outliers, ['text'], true);
      if (c.scale !== undefined && c.scale !== 'fit' && c.scale !== 'log')
        bad('scale is fit or log');
      lines(c.lines, undefined, true);
      return out;
    case 'venn':
      if (!Array.isArray(c.sets) || c.sets.length < 2 || c.sets.length > 4)
        bad('sets takes 2 to 4 boolean columns');
      else for (const k of c.sets) col('set', k, B);
      col('value', c.value, N);
      return out;
    case 'tree':
      col('label', c.label);
      col('parent', c.parent);
      for (const k of ['value', 'edge', 'group'] as const) col(k, c[k], undefined, true);
      col('chosen', c.chosen, B, true);
      return out;
  }
  if (!('x' in c)) return [...out, `chart: ${c.type} over a table needs x and y`];
  const { type, scale } = c;
  if (c.curve !== undefined && c.curve !== 'step') bad("curve is 'step'");
  if (c.stacked !== undefined && typeof c.stacked !== 'boolean') bad('stacked is true or false');
  if (c.xRange !== undefined && !isRange(c.xRange)) bad('xRange is [low, high]');
  if (c.yRange !== undefined && !isRange(c.yRange)) bad('yRange is [low, high]');
  if (c.points !== undefined) {
    if (!Array.isArray(c.points) || !c.points.length || c.points.length > 2)
      bad('points takes 1 or 2 columns');
    else for (const k of c.points) col('points', k, N);
  }
  if (c.handles !== undefined) {
    if (!Array.isArray(c.handles) || !c.handles.length || c.handles.length > LIMITS.handles)
      bad(`handles takes 1 to ${LIMITS.handles} handles`);
    else
      for (const h of c.handles as DragHandle[]) {
        if (!isRecord(h) || (h.x === undefined && h.y === undefined)) {
          bad('a handle needs x or y');
          continue;
        }
        for (const k of Object.keys(h))
          if (!['x', 'y', 'rows', 'label', 'at', 'step'].includes(k)) bad(`handle has no ${k}`);
        step(h.step);
        if (h.label !== undefined && (typeof h.label !== 'string' || h.label.length > 40))
          bad('handle labels are at most 40 characters');
        const t = h.rows === undefined ? undefined : named(h.rows, false)?.columns;
        if (h.rows !== undefined && !t) {
          bad(`handle rows ${h.rows} is not a table input`);
          continue;
        }
        for (const k of [h.x, h.y]) {
          if (k === undefined) continue;
          const f = t ? (Object.hasOwn(t, k) ? t[k] : undefined) : named(k, false);
          if (f?.kind !== 'number')
            bad(`handle ${k} is not a number ${t ? `column of ${h.rows}` : 'input'}`);
        }
        if (h.at !== undefined && typeof h.at !== 'number') {
          if (t) col('handle at', h.at, N);
          else if (named(h.at)?.kind !== 'number') bad(`handle at ${h.at} is not a number field`);
        }
      }
  }
  if (scale !== undefined && scale !== 'fit' && scale !== 'log') bad('scale is fit or log');
  else if (scale && type === 'bar') bad('scale applies to line charts, not bars');
  const x = col(
    'x',
    c.x,
    type === 'scatter' || c.handles || c.xRange || (type === 'line' && c.group)
      ? ['number']
      : undefined,
  );
  if (c.xScale !== undefined && (c.xScale !== 'log' || (x && x.kind !== 'number')))
    bad('xScale is log, on a number x');
  const y = Array.isArray(c.y) ? c.y : [];
  const least = type === 'band' ? 0 : 1;
  if (!Array.isArray(c.y) || y.length < least || y.length > 4) bad(`y takes ${least} to 4 columns`);
  for (const k of y) if (cols[k]?.kind !== 'number') bad(`y ${k} is not a number column`);
  if (type === 'band') {
    if (!Array.isArray(c.bands) || !c.bands.length || c.bands.length > 3)
      bad('bands takes 1 to 3 [low, high] pairs');
    else
      for (const b of c.bands)
        if (!Array.isArray(b) || b.length !== 2) bad('bands takes [low, high] pairs');
        else for (const k of b) col('band', k, ['number']);
  }
  if (type === 'line' && col('group', c.group, undefined, true) && y.length !== 1)
    bad('a line chart with group takes one y column');
  if (type === 'scatter') {
    col('group', c.group, undefined, true);
    col('label', c.label, undefined, true);
    col('size', c.size, ['number'], true);
    col('trend', c.trend, ['number'], true);
  }
  lines(c.lines, type === 'bar' ? undefined : x, true);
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
  if (outs.length && outs.every(([, f]) => f.hidden) && !s.chart)
    out.push('leave at least one output visible');
  if (!out.length) out.push(...linkProblems(s));
  if (s.chart) out.push(...chartProblems(s.chart, s));
  if (s.moreCharts !== undefined) {
    if (!s.chart || !Array.isArray(s.moreCharts) || s.moreCharts.length >= LIMITS.charts)
      out.push(`give 1 to ${LIMITS.charts} charts`);
    else for (const c of s.moreCharts) out.push(...chartProblems(c, s));
  }
  const checks = s.checks ?? [];
  if (s.checks && (!checks.length || checks.length > LIMITS.checks))
    out.push(`give 1 to ${LIMITS.checks} checks`);
  for (const k of checks) add(textProblem('check name', k, 2, 80));
  if (s.probes && (!Array.isArray(s.probes) || s.probes.length > LIMITS.probes))
    out.push(`give at most ${LIMITS.probes} probes`);
  if (s.examples.length < MIN_EXAMPLES || s.examples.length > LIMITS.examples)
    out.push(`give ${MIN_EXAMPLES} to ${LIMITS.examples} examples`);
  const titles = new Set<string>();
  for (const e of s.examples) {
    add(textProblem('example title', e.title, 2, 48));
    if (titles.has(e.title)) out.push(`two examples are titled "${e.title}"`);
    titles.add(e.title);
    const keys = Object.keys(e.outputs ?? {});
    if (!keys.length && !checks.length) out.push(`example "${e.title}" expects no outputs`);
    for (const k of keys)
      if (!Object.hasOwn(s.outputs, k)) out.push(`example "${e.title}": no output ${k}`);
    if (e.tolerance !== undefined && !(e.tolerance >= 0))
      out.push(`example "${e.title}": bad tolerance`);
  }
  return out;
}

/** The same text stretched to `most` characters. */
function stretched(t: string, most: number): string {
  if (!t || t.length >= most) return t;
  const cut = t.indexOf('\n');
  const head = cut < 0 ? '' : t.slice(0, cut + 1);
  const body = `${t.slice(head.length).trimEnd()}\n`;
  const n = Math.floor((most - head.length) / body.length);
  return n > 1 ? head + body.repeat(n) : t;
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
    case 'time':
      out.push('00:00', '12:00', '23:59:59');
      break;
    case 'datetime':
      out.push('1900-01-01T00:00', '2000-02-29T23:59', '2027-03-14T02:30', '2100-12-31T12:00');
      break;
    case 'zone':
      out.push(
        'UTC',
        'Pacific/Kiritimati',
        'Pacific/Pago_Pago',
        'Asia/Kathmandu',
        'Australia/Lord_Howe',
      );
      break;
    case 'text':
      out.push('', ' ', '0', 'abc 123 !?', 'é—ü');
      if (s.syntax !== undefined && typeof now === 'string') {
        const most = maxText(s);
        out.push(stretched(now, most), 'a'.repeat(most), 'a b,1\n'.repeat(Math.floor(most / 6)));
      }
      break;
    case 'json':
      if (s.shape !== 'array') out.push({}, { a: 1, b: [null, 'x', { c: true }] });
      if (s.shape !== 'object') out.push([], [1, 2, 3], [{ a: 1 }, { a: 'x' }], [[1, [2]]]);
      if (!s.shape) out.push(0, 'abc', true, null);
      break;
    case 'grid': {
      const g = now as Grid;
      const [w, h] = [g.columns.length, g.rows.length];
      const sized = (rows: number, cols: number): Grid => ({
        columns: Array.from({ length: cols }, (_, j) => g.columns[j] ?? `C${j + 1}`),
        rows: Array.from({ length: rows }, (_, i) =>
          Array.from({ length: cols }, (_, j) => g.rows[i % h][j % w]),
        ),
        ...(g.labels
          ? { labels: Array.from({ length: rows }, (_, i) => g.labels![i] ?? `R${i + 1}`) }
          : {}),
      });
      const [lo, loW] = [s.min ?? 0, s.minColumns ?? 1];
      if (s.square) {
        if (w && h) {
          const k = Math.max(1, lo, loW);
          out.push(
            sized(k, k),
            sized(Math.min(maxItems(s), maxColumns(s)), Math.min(maxItems(s), maxColumns(s))),
          );
        }
      } else {
        out.push(sized(h && lo <= h ? lo : 0, w));
        if (w && h) {
          out.push(sized(h, loW));
          out.push(sized(Math.min(maxItems(s), Math.floor(LIMITS.gridCells / w)), w));
        }
      }
      break;
    }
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
    .slice(c.widget.indexOf('\nexport function compute'))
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
    if (c.checked) {
      const k = await runFormula(probe, c.checked, e.inputs);
      if (!k.ok) problems.push(`${at}: ${k.error}`);
    }
    const pointer = pointerOf(s);
    if (pointer) {
      const to = r.outputs[pointer] as string;
      if (
        to === pointer ||
        !Object.hasOwn(s.outputs, to) ||
        isBlock(s.outputs[to]) ||
        s.outputs[to].hidden
      )
        problems.push(`${at}: ${pointer} is "${to}", which names no single-value output`);
    }
    const ran = withDefaults(s.inputs, e.inputs, r.outputs);
    for (const ch of chartsOf(s)) {
      const rows = r.outputs[ch.table];
      if (!Array.isArray(rows) || !meets(ch.when, { ...ran, ...r.outputs })) continue;
      const m = drawnProblem(ch, rows as Row[]);
      if (m) problems.push(`${at}: ${ch.type} chart: ${m}`);
    }
    if (s.solve) {
      const given = s.solve.inputs.filter((k) => (e.inputs[k] ?? null) !== null).length;
      const count = countOf(s, ran);
      const idle = s.solve.inputs.every((k) => !applies(s.inputs[k], ran));
      if (count && !idle && given !== count)
        problems.push(`${at}: gives ${given} of the solve inputs, not ${count}`);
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
  const open = known(s.inputs);
  const on = (f: Spec, v: Values) => applies(f, { ...open, ...v });
  const runs = s.examples.map((e) => withDefaults(s.inputs, e.inputs));
  const sometimes = Object.keys(s.inputs).filter((k) => isSometimes(s.inputs[k]));
  /** Fills required inputs that a probe reveals, from an example that uses them. */
  const fill = (p: Values) => {
    for (const k of sometimes) {
      const f = s.inputs[k];
      if (!on(f, p)) continue;
      const empty = p[k] === null || (Array.isArray(p[k]) && !(p[k] as any[]).length);
      if (!empty) continue;
      const from = runs.find((r, i) => on(f, r) && s.examples[i].inputs[k] !== undefined);
      if (from) p[k] = from[k];
    }
    return p;
  };
  // Leaving a branch hands `compute` null for the inputs that branch required.
  for (const r of runs)
    for (const k of new Set(
      sometimes.flatMap((d) => (on(s.inputs[d], r) ? readsOf(s.inputs[d].when) : [])),
    ))
      for (const v of edges(resolve(s.inputs[k], r), r[k]).slice(0, 12)) {
        const p = { ...r, [k]: v };
        if (sometimes.some((d) => on(s.inputs[d], r) && !on(s.inputs[d], p))) probes.push(fill(p));
      }
  const late = computedReads(s.inputs).length > 0;
  for (const [k, f] of Object.entries(s.inputs)) {
    // A field that depends on others is also tried in each example that sets it up differently.
    const starts = [base];
    if (dependsOn(f).length) {
      const seen = new Set([JSON.stringify([on(f, base), resolve(f, base)])]);
      for (const other of runs.slice(1)) {
        const key = JSON.stringify([on(f, other), resolve(f, other)]);
        if (!seen.has(key)) starts.push(other);
        seen.add(key);
      }
    }
    for (const from of starts) {
      if (!on(f, from)) continue;
      for (const v of edges(resolve(f, late ? { ...open, ...from } : from), from[k])) {
        const p = { ...from, [k]: v };
        for (const [d, g] of Object.entries(s.inputs)) {
          if (!followed(g).includes(k)) continue;
          const next = resolve(g, p);
          if (
            next.default !== undefined &&
            (p[d] === resolve(g, from).default || problem(next, p[d]))
          )
            p[d] = next.default;
        }
        probes.push(sometimes.length ? fill(p) : p);
      }
    }
  }
  for (const end of ['min', 'max'] as const) {
    const all = { ...base };
    for (const [k, f] of Object.entries(s.inputs))
      if (f.kind === 'number') all[k] = resolve(f, base)[end]!;
    probes.push(sometimes.length ? fill(all) : all);
  }
  const own: Values[] = [];
  for (const [i, p] of (s.probes ?? []).entries()) {
    const all = { ...base, ...p } as Values;
    const ready = prepare(s.inputs, all);
    if (ready.ok) own.push(all);
    else problems.push(`probe ${i + 1}: ${ready.error}`);
  }
  let found = 0;
  for (const p of [...own, ...probes.slice(0, 120)]) {
    if (!prepare(s.inputs, p).ok) continue;
    const r = await runFormula(probe, c.checked ?? c.program, p);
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
