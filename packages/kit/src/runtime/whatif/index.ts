// What-if analysis: one formula run many times to compare, sweep, seek, or batch.
import type { Executor } from '@aprovan/rules-sandbox/host';
import { prepare, problem, resolved, settled, withDefaults } from '../../core/evaluate';
import {
  applies,
  computedReads,
  dependsOn,
  isScalar,
  LIMITS,
  resolve,
  type Scalar,
  type Spec,
  type Value,
  type Values,
} from '../../core/fields';
import { fitting } from '../query';
import type { RunFailure, RunResult } from '../run';
import { overlay } from './follow';
import { measures, unlike } from './measure';
import { invalid, type Meter, meter, Spent, Stop } from './meter';
import {
  awaits,
  followable,
  guessFor,
  inputScale,
  inUse,
  judged,
  rangeFor,
  type Scale,
  type Subject,
  scaleOf,
  snap,
  targets,
  tidy,
} from './scale';
import { type Point, type Sought, seek } from './seek';

export * from './follow';
export * from './measure';
export * from './scale';
export { apart, type Point, type SeekStatus, type Sought } from './seek';

export type WhatIf =
  | {
      type: 'compare';
      scenarios: { name?: string; arguments: Partial<Values> }[];
      outputs?: string[];
    }
  | { type: 'sweep'; vary: Axis[]; outputs?: string[] }
  | {
      type: 'seek';
      input: string;
      output?: string;
      target: number | string;
      from?: number | string;
      to?: number | string;
      tolerance?: number;
    }
  | { type: 'batch'; rows: Partial<Values>[]; outputs?: string[] };

/** One input to vary: a range, or a list of values. */
export interface Axis {
  input: string;
  from?: number | string;
  to?: number | string;
  /** How many values, both ends included. */
  steps?: number;
  /** The distance between values: days for dates, seconds for times. */
  step?: number;
  values?: (Scalar | null)[];
}

export type Cell =
  { outputs: Values; error?: undefined } | { error: string; field?: string; outputs?: undefined };

/** Why a request ended before its last run. */
export interface Stopped {
  after: number;
  of: number;
  reason: 'work' | 'size';
  message: string;
}

export type Compared = Cell & {
  name: string;
  /** The inputs that differ between scenarios. */
  inputs: Values;
  /** This scenario minus the first, for each number, date (days), and time (seconds). */
  change?: Record<string, number>;
  /** The same change as a percentage of the first scenario's value. */
  percent?: Record<string, number>;
  /** Outputs that differ from the first scenario's. */
  changed?: string[];
  /** Outputs left without a change because the two scenarios measure them differently. */
  unlike?: string[];
};

export type WhatIfResult =
  | { type: 'compare'; differs: string[]; scenarios: Compared[]; stopped?: Stopped }
  | {
      type: 'sweep';
      vary: { input: string; values: (Scalar | null)[] }[];
      rows: (Cell & { inputs: Values })[];
      stopped?: Stopped;
    }
  | Sought
  | { type: 'batch'; rows: Cell[]; succeeded: number; failed: number; stopped?: Stopped };

export type WhatIfOutcome =
  | {
      ok: true;
      result: WhatIfResult;
      runs: number;
      work: number;
      /** The full inputs of each scenario or row, in order, or of the run a seek settled on. */
      used: Values[];
      /** For each of those runs, the outputs that fields depend on. */
      reads: Values[];
      /** Outputs whose measure differs between the runs. */
      mixed: string[];
    }
  | { ok: false; error: string; field?: string; kind: RunFailure };

const KEYS: Record<WhatIf['type'], string[]> = {
  compare: ['scenarios', 'outputs'],
  sweep: ['vary', 'outputs'],
  seek: ['input', 'output', 'target', 'from', 'to', 'tolerance'],
  batch: ['rows', 'outputs'],
};
const AXIS_KEYS = ['input', 'from', 'to', 'steps', 'step', 'values'];

const isRecord = (v: unknown): v is Record<string, any> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clip = (v: unknown) => String(v).slice(0, 60);

function only(o: Record<string, unknown>, keys: string[], what: string) {
  for (const k of Object.keys(o))
    if (o[k] !== undefined && !keys.includes(k))
      invalid(`${what} takes no "${clip(k)}". Use: ${keys.join(', ')}.`);
}

function list(v: unknown, what: string, min: number, max: number): any[] {
  if (!Array.isArray(v)) return invalid(`${what} must be a list.`);
  if (v.length < min) invalid(`${what} needs at least ${min}.`);
  if (v.length > max) invalid(`${what} takes at most ${max}; got ${v.length}.`);
  return v;
}

function named(specs: Record<string, Spec>, k: unknown, what: 'input' | 'output'): string {
  if (typeof k === 'string' && Object.hasOwn(specs, k)) return k;
  return invalid(
    `${k === undefined ? `Name an ${what}` : `Unknown ${what} "${clip(k)}"`}. ${what === 'input' ? 'Inputs' : 'Outputs'} are: ${Object.keys(specs).join(', ')}.`,
  );
}

type Lay = (over: Partial<Values>) => Values;

/** The outputs that conditions and `follows` read. */
function readOutputs(f: Subject): string[] {
  const out = new Set(computedReads(f.inputs));
  for (const k of Object.keys(f.outputs))
    for (const d of dependsOn(f.outputs[k])) if (!Object.hasOwn(f.inputs, d)) out.add(d);
  return [...out];
}

/** Remembers one run's inputs and the outputs its fields depend on. */
function keep({ f, used, reads, wanted }: Job, inputs: Values, r?: RunResult): Values {
  const outs = r?.ok ? r.outputs : undefined;
  let full = outs && computedReads(f.inputs).length ? settled(f.inputs, inputs, outs) : {};
  if (!Object.keys(full).length) full = withDefaults(f.inputs, fitting(f.inputs, inputs), outs);
  used.push(full);
  reads.push(outs ? Object.fromEntries(wanted.map((k) => [k, outs[k] ?? null])) : {});
  return full;
}

/** Runs `inputs`, remembering them and what each output was measured in. */
async function runKept(job: Job, inputs: Values) {
  const { f, m, measure, seen, mixed } = job;
  const r = await m.run(inputs);
  const full = keep(job, inputs, r);
  if (r.ok) {
    const specs = resolved(f, full, r.outputs).outputs;
    for (const k of Object.keys(specs)) {
      if (!scaleOf(specs[k]) || r.outputs[k] === null || r.outputs[k] === undefined) continue;
      const is = measure(k, specs[k], full, r.outputs);
      if (!seen.has(k)) seen.set(k, is);
      else if (unlike(seen.get(k)!, is)) mixed.add(k);
    }
  }
  return r;
}

const cellOf = (r: RunResult, pick?: string[]): Cell => {
  if (!r.ok) return r.field ? { error: r.error, field: r.field } : { error: r.error };
  if (!pick) return { outputs: r.outputs };
  return { outputs: Object.fromEntries(pick.map((k) => [k, r.outputs[k] ?? null])) };
};

/** Runs each set of inputs in turn, stopping cleanly when the budget runs out. */
async function each<T, R>(
  m: Meter,
  items: T[],
  one: (item: T, i: number) => Promise<R>,
): Promise<{ rows: R[]; stopped?: Stopped }> {
  const rows: R[] = [];
  for (const [i, item] of items.entries()) {
    try {
      const row = await one(item, i);
      m.keep(row);
      rows.push(row);
    } catch (e) {
      if (!(e instanceof Spent)) throw e;
      const why =
        e.reason === 'size'
          ? 'the results grew too large. Ask for fewer outputs or fewer runs'
          : 'this request reached its work limit. Ask for fewer runs';
      return {
        rows,
        stopped: {
          after: i,
          of: items.length,
          reason: e.reason,
          message: `Stopped after ${i} of ${items.length} runs because ${why}.`,
        },
      };
    }
  }
  return { rows };
}

interface Job {
  f: Subject;
  m: Meter;
  base: Values;
  lay: Lay;
  used: Values[];
  reads: Values[];
  wanted: string[];
  measure: ReturnType<typeof measures>;
  seen: Map<string, string>;
  mixed: Set<string>;
  pick?: string[];
}

async function compare(job: Job, q: any) {
  const { f, m, lay, pick, measure } = job;
  const given = list(q.scenarios, 'scenarios', 2, LIMITS.repeatScenarios).map((s, i) => {
    if (!isRecord(s)) return invalid(`Scenario ${i + 1} must be an object with arguments.`);
    only(s, ['name', 'arguments'], 'A scenario');
    if (s.name !== undefined && (typeof s.name !== 'string' || s.name.length > LIMITS.repeatName))
      invalid(`A scenario's name must be text of at most ${LIMITS.repeatName} characters.`);
    const over = s.arguments ?? {};
    if (!isRecord(over)) invalid(`Scenario ${i + 1}: arguments must be an object.`);
    const inputs = lay(over);
    const ready = prepare(f.inputs, inputs);
    return {
      name: (s.name as string | undefined)?.trim() || `Scenario ${i + 1}`,
      inputs,
      full: ready.ok ? ready.inputs : withDefaults(f.inputs, fitting(f.inputs, inputs)),
    };
  });
  const apart = () =>
    Object.keys(f.inputs).filter((k) => given.some((g) => !same(g.full[k], given[0].full[k])));
  const shown = (differs: string[], i: number) =>
    Object.fromEntries(differs.map((k) => [k, given[i].full[k]]));
  const early = apart();
  let first: Values | undefined;
  let firstSpecs: Record<string, Spec> = {};
  const { rows, stopped } = await each(m, given, async (g, i): Promise<Compared> => {
    const r = await runKept(job, g.inputs);
    if (r.ok && computedReads(f.inputs).length) g.full = job.used[i];
    const cell = cellOf(r, pick);
    const row: Compared = { name: g.name, inputs: shown(early, i), ...cell };
    if (!cell.outputs || !r.ok) return row;
    const specs = resolved(f, g.full, r.outputs).outputs;
    if (i === 0) {
      first = r.outputs;
      firstSpecs = specs;
      return row;
    }
    if (!first) return row;
    const change: Record<string, number> = {};
    const percent: Record<string, number> = {};
    const changed: string[] = [];
    const apart: string[] = [];
    for (const k of Object.keys(cell.outputs)) {
      const [a, b] = [first[k], cell.outputs[k]];
      if (!same(a, b)) changed.push(k);
      const sc = scaleOf(specs[k]);
      if (!sc) continue;
      const [x, y] = [sc.at(a), sc.at(b)];
      if (x === null || y === null || !Number.isFinite(y - x)) continue;
      if (
        unlike(
          measure(k, specs[k], g.full, r.outputs),
          measure(k, firstSpecs[k], given[0].full, first),
        )
      ) {
        apart.push(k);
        continue;
      }
      change[k] = y - x + 0;
      if (specs[k].kind === 'number' && x !== 0 && Number.isFinite(((y - x) / Math.abs(x)) * 100))
        percent[k] = ((y - x) / Math.abs(x)) * 100 + 0;
    }
    return { ...row, change, percent, changed, ...(apart.length ? { unlike: apart } : {}) };
  });
  // Which inputs apply can depend on outputs, so settle the differences after running.
  const differs = apart();
  rows.forEach((row, i) => {
    row.inputs = shown(differs, i);
  });
  return { type: 'compare' as const, differs, scenarios: rows, ...(stopped ? { stopped } : {}) };
}

async function batch(job: Job, q: any) {
  const { m, lay, pick } = job;
  const given = list(q.rows, 'rows', 1, LIMITS.repeatRuns);
  const { rows, stopped } = await each(m, given, async (over) => {
    if (isRecord(over)) return cellOf(await runKept(job, lay(over)), pick);
    job.used.push({});
    job.reads.push({});
    return { error: 'Each row must be an object of inputs.' } as Cell;
  });
  const succeeded = rows.filter((r) => r.outputs).length;
  return {
    type: 'batch' as const,
    rows,
    succeeded,
    failed: rows.length - succeeded,
    ...(stopped ? { stopped } : {}),
  };
}

/** A position on a field's line, checked against its bounds. */
function position(s: Spec, sc: Scale, v: unknown, what: string, k?: string, bounded = true) {
  const p =
    v === null || v === undefined
      ? 'needs a value'
      : problem(bounded ? s : { ...s, integer: false }, v, bounded);
  if (p) invalid(`${s.label} (${what}) ${p}.`, k);
  return sc.at(v as Value)!;
}

function variable(f: Subject, base: Values, k: unknown, outputs?: Values) {
  const name = named(f.inputs, k, 'input');
  if (!isScalar(f.inputs[name]))
    invalid(`${f.inputs[name].label} (${name}) can't be varied. Use a batch of rows for it.`, name);
  if (!inUse(f, name, base, outputs))
    invalid(`${f.inputs[name].label} (${name}) doesn't apply with these inputs.`, name);
  return name;
}

/** One field wide enough for every state an input takes across the other axis of a sweep. */
function across(states: Spec[]): Spec {
  const s = states[0];
  if (s.kind !== 'number' || states.every((t) => t.min === s.min && t.max === s.max)) return s;
  const lo = states.map((t) => t.min ?? -Infinity);
  const hi = states.map((t) => t.max ?? Infinity);
  const [min, max] = [Math.min(...lo), Math.max(...hi)];
  return {
    ...s,
    min: Number.isFinite(min) ? min : undefined,
    max: Number.isFinite(max) ? max : undefined,
  };
}

function axisValues(
  f: Subject,
  base: Values,
  a: any,
  count: number,
  outputs?: Values,
  others: Spec[] = [],
): (Scalar | null)[] {
  const k = variable(f, base, a.input, outputs);
  const own = resolve(f.inputs[k], judged(f, base, outputs));
  const s = others.length ? across([own, ...others]) : own;
  if (a.values !== undefined) {
    if (['from', 'to', 'steps', 'step'].some((o) => a[o] !== undefined))
      invalid(`Give values or a range for ${k}, not both.`, k);
    return list(a.values, `values for ${k}`, 1, LIMITS.repeatRuns).map((v) => {
      const p = problem(s, v);
      if (p) invalid(`${s.label} ${p}.`, k);
      return v;
    });
  }
  const ranged = ['from', 'to', 'steps', 'step'].some((o) => a[o] !== undefined);
  if (s.kind === 'choice' || s.kind === 'boolean') {
    if (ranged) invalid(`${s.label} (${k}) has no range. List values for it.`, k);
    return s.kind === 'boolean' ? [false, true] : Object.keys(s.options!);
  }
  const sc = inputScale(s, base[k], a.from, a.to);
  if (!sc) return invalid(`List the values to try for ${s.label} (${k}).`, k);
  if (a.steps !== undefined && a.step !== undefined)
    invalid(`Give steps or step for ${k}, not both.`, k);
  if (
    a.steps !== undefined &&
    !(Number.isInteger(a.steps) && a.steps >= 2 && a.steps <= LIMITS.repeatRuns)
  )
    invalid(`steps for ${k} must be a whole number from 2 to ${LIMITS.repeatRuns}.`, k);
  if (a.step !== undefined) {
    if (!(typeof a.step === 'number' && Number.isFinite(a.step) && a.step > 0))
      invalid(`step for ${k} must be a number above 0.`, k);
    if (sc.grain === 1 && !Number.isInteger(a.step))
      invalid(`step for ${k} must be a whole number.`, k);
  }
  const n: number = a.steps ?? count;
  let from = a.from === undefined ? undefined : position(s, sc, a.from, 'from', k);
  let to = a.to === undefined ? undefined : position(s, sc, a.to, 'to', k);
  if (from === undefined || to === undefined) {
    const r = rangeFor(f, k, own, base[k], n);
    if (from === undefined && to === undefined) {
      [from, to] = [r.from, r.to];
      if (a.step === undefined && a.steps === undefined) a = { ...a, step: r.step };
    } else if (from === undefined) from = Math.max(sc.lo, snap(sc, tidy(to! - (r.to - r.from))));
    else to = Math.min(sc.hi, snap(sc, tidy(from + (r.to - r.from))));
  }
  const [lo, hi] = [from!, to!];
  if (lo === hi) invalid(`from and to for ${k} must differ.`, k);
  const dir = hi > lo ? 1 : -1;
  const width = Math.abs(hi - lo);
  const out: number[] = [];
  if (a.step !== undefined) {
    const gaps = Math.floor(width / a.step + 1e-9);
    if (gaps + 1 > LIMITS.repeatRuns)
      invalid(`That step gives more than ${LIMITS.repeatRuns} values for ${k}.`, k);
    for (let i = 0; i <= gaps; i++) out.push(i === 0 ? lo : tidy(lo + dir * i * a.step, 14));
  } else {
    const gaps = sc.grain ? Math.min(n - 1, Math.max(1, Math.floor(width / sc.grain))) : n - 1;
    for (let i = 0; i <= gaps; i++) {
      const x = i === 0 ? lo : i === gaps ? hi : snap(sc, tidy(lo + (dir * width * i) / gaps));
      if (!out.includes(x)) out.push(x);
    }
  }
  return out.map((x, i) =>
    i === 0 && a.from !== undefined
      ? a.from
      : x === hi && a.to !== undefined
        ? a.to
        : sc.value(Math.min(sc.hi, Math.max(sc.lo, x))),
  );
}

function ready(f: Subject, base: Values, free: string[]): Values {
  // An input about to be varied may be left out of the shared inputs.
  const probe = { ...base };
  const guess = withDefaults(f.inputs, fitting(f.inputs, base));
  for (const k of free)
    if ((probe[k] ?? null) === null && guess[k] === null && !f.inputs[k].optional) {
      const s = resolve(f.inputs[k], judged(f, guess));
      const sc = inputScale(s);
      probe[k] = sc
        ? sc.value(snap(sc, guessFor(f, k, s)))
        : s.kind === 'choice'
          ? Object.keys(s.options!)[0]
          : s.kind === 'boolean'
            ? false
            : s.kind === 'zone'
              ? 'UTC'
              : '';
    }
  const r = prepare(f.inputs, probe);
  return r.ok ? r.inputs : invalid(r.error, r.field);
}

/** The outputs of one run, to choose a default from. */
async function sample(m: Meter, tries: Values[]): Promise<Values> {
  for (const t of tries.slice(0, 3)) {
    try {
      const r = await m.run(t);
      if (r.ok) return r.outputs;
    } catch (e) {
      if (e instanceof Spent) break;
      throw e;
    }
  }
  return {};
}

/** Whether input `k` depends on input `c`, directly, through others, or through an output. */
function leans(f: Subject, k: string, c: string, seen = new Set<string>()): boolean {
  if (awaits(f, k) && !awaits(f, c)) return true;
  return dependsOn(f.inputs[k]).some((d) => {
    if (d === c) return true;
    if (seen.has(d) || !Object.hasOwn(f.inputs, d)) return false;
    seen.add(d);
    return leans(f, d, c, seen);
  });
}

async function sweep(job: Job, q: any) {
  const { f, m, base, lay, pick } = job;
  const axes = list(q.vary, 'vary', 1, 2);
  for (const a of axes) {
    if (!isRecord(a)) invalid('Each entry of vary must be an object with an input.');
    only(a, AXIS_KEYS, 'An entry of vary');
    named(f.inputs, a.input, 'input');
  }
  if (axes.length === 2 && axes[0].input === axes[1].input)
    invalid('Vary two different inputs.', axes[0].input);
  const full = ready(
    f,
    base,
    axes.map((a) => a.input),
  );
  const count = axes.length === 1 ? 11 : 5;
  const [k0, k1] = axes.map((a) => a.input as string);
  const outs = axes.some((a) => awaits(f, a.input)) ? await sample(m, [full]) : undefined;
  const vary: { input: string; values: (Scalar | null)[] }[] = [];
  if (k1 !== undefined && (leans(f, k0, k1) || leans(f, k1, k0))) {
    // Settle the input the other depends on first, so the other is judged where it applies.
    const lead = leans(f, k1, k0) ? 0 : 1;
    const [c, d] = [axes[lead], axes[1 - lead]];
    const cv = axisValues(f, full, c, count, outs);
    type State = { inputs: Values; outs?: Values };
    const state = (v: Scalar | null, o = outs): State => ({
      inputs: withDefaults(f.inputs, { ...full, ...lay({ [c.input]: v }) }, o),
      outs: o,
    });
    const on = (t: State) => applies(f.inputs[d.input], judged(f, t.inputs, t.outs));
    let home: State = { inputs: full, outs };
    let states: State[] = [];
    if (awaits(f, d.input)) {
      // Look in a few places along the other axis for where this input applies.
      if (!on(home))
        for (const v of new Set([
          cv[0],
          cv[cv.length - 1],
          cv[cv.length >> 1],
          ...cv.slice(1, 4),
        ])) {
          const t = state(v, await sample(m, [lay({ [c.input]: v })]));
          if (on(t)) {
            home = t;
            break;
          }
        }
    } else {
      states = cv.map((v) => state(v)).filter(on);
      if (!on(home) && states.length) home = states[0];
    }
    const specs = states.map((t) => resolve(f.inputs[d.input], judged(f, t.inputs, t.outs)));
    const dv = axisValues(f, home.inputs, d, count, home.outs, specs);
    vary[lead] = { input: c.input, values: cv };
    vary[1 - lead] = { input: d.input, values: dv };
  } else
    for (const a of axes)
      vary.push({ input: a.input, values: axisValues(f, full, a, count, outs) });
  const total = vary.reduce((t, a) => t * a.values.length, 1);
  if (total > LIMITS.repeatRuns)
    invalid(
      `That sweep takes ${total} runs; the most is ${LIMITS.repeatRuns}. Use fewer steps or list fewer values.`,
    );
  let sets: Values[] = [{}];
  for (const a of vary) sets = sets.flatMap((s) => a.values.map((v) => ({ ...s, [a.input]: v })));
  let follow = pick;
  if (!follow) {
    // Look at the sweep's own run nearest the current inputs, which costs nothing extra.
    const off = (s: Values) =>
      vary.reduce((t, a) => {
        const [u, v] = [s[a.input], full[a.input]];
        return (
          t +
          (u === v
            ? 0
            : typeof u === 'number' && typeof v === 'number'
              ? Math.abs(u - v) / (Math.abs(v) || 1)
              : 1)
        );
      }, 0);
    const near = sets.reduce((p, s) => (off(s) < off(p) ? s : p));
    const seen = await sample(m, [near, sets[0], sets[sets.length - 1]].map(lay));
    follow = [
      targets(f, full, seen)[0] ??
        followable(f, full, seen).find((k) => seen[k] !== null) ??
        targets(f, full)[0] ??
        followable(f, full, seen)[0] ??
        Object.keys(f.outputs)[0],
    ];
  }
  const { rows, stopped } = await each(m, sets, async (inputs) => ({
    inputs,
    ...cellOf(await runKept(job, lay(inputs)), follow),
  }));
  return { type: 'sweep' as const, vary, rows, ...(stopped ? { stopped } : {}) };
}

async function search(job: Job, q: any, trace?: Point[]) {
  const { f, m, base, lay, measure } = job;
  const input = named(f.inputs, q.input, 'input');
  const full = ready(f, base, [input]);
  const late = awaits(f, input) ? await sample(m, [full]) : undefined;
  variable(f, full, input, late);
  const inSpec = resolve(f.inputs[input], judged(f, full, late));
  const xs = inputScale(inSpec, full[input], q.from, q.to);
  if (!xs)
    return invalid(
      `Goal seek needs a number, date, or time to adjust, and ${inSpec.label} (${input}) is neither. Sweep it to try its values.`,
      input,
    );
  let seen = late;
  if (q.output === undefined) seen ??= await sample(m, [full]);
  const output =
    q.output === undefined
      ? (targets(f, full, seen)[0] ??
        targets(f, full)[0] ??
        invalid('This formula has no number to aim at.'))
      : named(f.outputs, q.output, 'output');
  const shifts = !!f.outputs[output].follows;
  if (shifts && dependsOn(f.outputs[output]).some((d) => job.wanted.includes(d)))
    seen ??= await sample(m, [full]);
  const outSpec = resolved(f, full, seen).outputs[output];
  const ys = scaleOf(outSpec);
  if (!ys)
    return invalid(
      `Goal seek aims at a number, date, or time, and ${outSpec.label} (${output}) is neither.`,
    );
  const target = position(outSpec, ys, q.target, 'target', undefined, false);
  const from = q.from === undefined ? undefined : position(inSpec, xs, q.from, 'from', input);
  const to = q.to === undefined ? undefined : position(inSpec, xs, q.to, 'to', input);
  if ((from ?? xs.lo) >= (to ?? xs.hi)) invalid('from must be less than to.', input);
  if (
    q.tolerance !== undefined &&
    !(typeof q.tolerance === 'number' && Number.isFinite(q.tolerance) && q.tolerance >= 0)
  )
    invalid('tolerance must be a number of 0 or more.');
  if (q.tolerance === 0 && !xs.grain && !ys.grain && !outSpec.integer)
    invalid(
      `tolerance must be above 0 for ${outSpec.label} (${output}), which can take any value. Leave it out for about one part in ten million, or give a small amount such as ${tidy(Math.abs(target) * 1e-6, 1) || 0.001}.`,
    );
  const size = guessFor(f, input, inSpec);
  const start = xs.at(full[input]) ?? snap(xs, size);
  const inputsAt = (x: number) =>
    lay({ [input]: x === start && full[input] !== null ? full[input] : xs.value(x) });
  // The target is in the measure of the starting run. Runs measured otherwise can't meet it.
  let want =
    shifts && (!seen || Object.keys(seen).length)
      ? measure(output, outSpec, full, seen ?? {})
      : undefined;
  const runs = new Map<number, RunResult>();
  const run = async (x: number): Promise<RunResult> => {
    const inputs = inputsAt(x);
    const r = await m.run(inputs);
    runs.set(x, r);
    if (!shifts || !r.ok) return r;
    const now = withDefaults(f.inputs, inputs, r.outputs);
    const is = measure(output, resolved(f, now, r.outputs).outputs[output], now, r.outputs);
    want ??= is;
    return unlike(want, is)
      ? {
          ok: false,
          kind: 'invalid',
          error: `${outSpec.label} (${output}) is measured differently there.`,
        }
      : r;
  };
  const found = await seek({
    input,
    output,
    inSpec,
    outSpec,
    xs,
    ys,
    start,
    size,
    target,
    targetValue: q.target,
    from,
    to,
    tolerance: q.tolerance,
    trace,
    run,
  });
  const end = found.value ?? found.closest?.value ?? found.jump?.before.value;
  const x = end === undefined ? start : xs.at(end)!;
  keep(job, inputsAt(x), runs.get(x) ?? (seen ? { ok: true, outputs: seen } : undefined));
  return found;
}

/**
 * Runs one what-if request over shared inputs. The same request always gives the same
 * result. Never rejects. `trace` collects the points a goal seek tries. Shared inputs stay
 * as given unless `follow` is set, which lets them move as `overlay` describes.
 */
export async function whatIf(
  exec: Executor,
  f: Subject & { program: string },
  inputs: unknown,
  request: unknown,
  o: { signal?: AbortSignal; trace?: Point[]; follow?: boolean } = {},
): Promise<WhatIfOutcome> {
  try {
    if (!isRecord(inputs)) return invalid('Inputs must be an object.');
    for (const k of Object.keys(inputs)) named(f.inputs, k, 'input');
    if (!isRecord(request)) return invalid('what_if must be an object.');
    const type = request.type as WhatIf['type'];
    if (typeof type !== 'string' || !Object.hasOwn(KEYS, type))
      invalid(`type must be one of: ${Object.keys(KEYS).join(', ')}.`);
    only(request, ['type', ...KEYS[type]], `A ${type} request`);
    let pick: string[] | undefined;
    if (request.outputs !== undefined) {
      pick = list(request.outputs, 'outputs', 1, LIMITS.outputs).map((k) =>
        named(f.outputs, k, 'output'),
      );
      pick = [...new Set(pick)];
    }
    const m = meter(exec, f, o.signal);
    const base = inputs as Values;
    const lay: Lay = o.follow
      ? (over) => overlay(f, base, over)
      : (over) => ({ ...base, ...(over as Values) });
    const job: Job = {
      f,
      m,
      base,
      lay,
      used: [],
      reads: [],
      wanted: readOutputs(f),
      measure: measures(f),
      seen: new Map(),
      mixed: new Set(),
      pick,
    };
    const result: WhatIfResult =
      type === 'compare'
        ? await compare(job, request)
        : type === 'sweep'
          ? await sweep(job, request)
          : type === 'seek'
            ? await search(job, request, o.trace)
            : await batch(job, request);
    // A run whose result didn't fit is left out of both.
    if (result.type !== 'seek') {
      const kept = (result.type === 'compare' ? result.scenarios : result.rows).length;
      job.used.length = job.reads.length = Math.min(kept, job.used.length);
    }
    return {
      ok: true,
      result,
      runs: m.runs,
      work: m.work,
      used: job.used,
      reads: job.reads,
      mixed: [...job.mixed],
    };
  } catch (e) {
    if (e instanceof Stop)
      return { ok: false, kind: e.kind, error: e.message, ...(e.field ? { field: e.field } : {}) };
    return { ok: false, kind: 'internal', error: 'This analysis could not run.' };
  }
}
