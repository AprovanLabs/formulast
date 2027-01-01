// The optional `what_if` argument of call_tool.
import type { Executor } from '@aprovan/rules-sandbox/host';
import { dependsOn, LIMITS, resolved, type Spec, type Values, withDefaults } from 'formulast';
import type { Loaded } from 'formulast/runtime';
import { type Cell, type WhatIfOutcome, type WhatIfResult, whatIf } from 'formulast/whatif';
import { BUDGET } from './config';
import { brief } from './validate';

const obj = (properties: object, required: string[], description?: string) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
  ...(description ? { description } : {}),
});
const name = (description: string) => ({ type: 'string', maxLength: 80, description });
const place = (description: string) => ({ type: ['number', 'string'], maxLength: 40, description });

export const WHAT_IF_HELP = `Add what_if to run it many times in one call (at most ${LIMITS.repeatRuns} runs): compare scenarios, sweep one or two inputs, seek the input that gives a target output, or run a batch of rows.`;

export const WHAT_IF_SCHEMA = obj(
  {
    type: {
      type: 'string',
      enum: ['compare', 'sweep', 'seek', 'batch'],
      description:
        'compare takes scenarios; sweep takes vary; seek takes input, target, and optionally output, from, to, tolerance; batch takes rows. `arguments` holds the inputs every run shares.',
    },
    scenarios: {
      type: 'array',
      minItems: 2,
      maxItems: LIMITS.repeatScenarios,
      items: obj(
        {
          name: { type: 'string', maxLength: LIMITS.repeatName },
          arguments: { type: 'object', description: 'Inputs that replace the shared ones.' },
        },
        ['arguments'],
      ),
      description: 'compare: sets of inputs. Each later one reports its change from the first.',
    },
    vary: {
      type: 'array',
      minItems: 1,
      maxItems: 2,
      items: obj(
        {
          input: name('The input to vary.'),
          from: place('First value. Defaults to a range around the current value.'),
          to: place('Last value.'),
          steps: {
            type: 'integer',
            minimum: 2,
            maximum: LIMITS.repeatRuns,
            description: 'How many values, ends included. Default 11, or 5 each for two inputs.',
          },
          step: {
            type: 'number',
            exclusiveMinimum: 0,
            description:
              'Distance between values, in place of steps. Days for dates, seconds for times.',
          },
          values: {
            type: 'array',
            minItems: 1,
            maxItems: LIMITS.repeatRuns,
            items: { type: ['number', 'string', 'boolean', 'null'] },
            description: 'Exact values to try. Choices and booleans default to all of theirs.',
          },
        },
        ['input'],
      ),
      description: 'sweep: one input, or two for every combination.',
    },
    input: name('seek: the number, date, or time input to adjust.'),
    output: name('seek: the output to aim at. Defaults to the leading number.'),
    target: place('seek: the wanted value of the output.'),
    from: place(
      'seek: lowest input to try. Either end may be left out. The search starts from the current value.',
    ),
    to: place('seek: highest input to try.'),
    tolerance: {
      type: 'number',
      minimum: 0,
      description:
        'seek: how far from the target still counts. Days for dates, seconds for times. Must be above 0 when input and output are both continuous numbers.',
    },
    rows: {
      type: 'array',
      minItems: 1,
      maxItems: LIMITS.repeatRuns,
      items: { type: 'object' },
      description: 'batch: one object of inputs per run, laid over the shared arguments.',
    },
    outputs: {
      type: 'array',
      minItems: 1,
      maxItems: LIMITS.outputs,
      items: { type: 'string', maxLength: 80 },
      description:
        'compare, sweep, batch: only these outputs. A sweep defaults to the leading one; the others return all.',
    },
  },
  ['type'],
  'Optional. Runs the formula many times and returns the analysis in `data`.',
);

let active = 0;

/** Runs one analysis, unless too many are already under way. */
export async function analyse(
  exec: Executor,
  f: Loaded,
  args: Values,
  request: unknown,
): Promise<WhatIfOutcome> {
  if (active >= BUDGET.whatIfs)
    return { ok: false, kind: 'busy', error: 'Too many what-if requests at once. Try again.' };
  active++;
  try {
    const w = await whatIf(exec, f, args, request);
    if (!w.ok) return w;
    const r = w.result;
    if (r.type === 'seek') r.message = brief(r.message);
    else
      for (const c of r.type === 'compare' ? r.scenarios : r.rows)
        if (c.error !== undefined) c.error = brief(c.error);
    return w;
  } finally {
    active--;
  }
}

type Units = Record<string, string>;

/**
 * The units of an analysis. Units every run shares are returned; those that differ
 * between runs are written onto each run as `units`.
 */
export function unitsFor(
  f: Loaded,
  args: Values,
  r: WhatIfResult,
  used: Values[],
  unitsOf: (outputs: Record<string, Spec>) => Units,
  reads: Values[] = [],
): Units {
  const at = (inputs: Values, outputs?: Values) =>
    unitsOf(resolved(f, withDefaults(f.inputs, inputs, outputs), outputs).outputs);
  if (r.type === 'seek') {
    const end = r.status === 'found' ? { ...args, [r.input]: r.value! } : (used[0] ?? args);
    return at(end, r.outputs ?? reads[0]);
  }
  if (!Object.values(f.outputs).some((s) => dependsOn(s).length)) return at(args);
  const rows: (Cell & { units?: Units })[] = r.type === 'compare' ? r.scenarios : r.rows;
  const each = rows.map((c, i) =>
    c.outputs ? at(used[i] ?? args, { ...c.outputs, ...reads[i] }) : undefined,
  );
  const live = each.filter((u) => !!u);
  if (!live.length) return at(args);
  const common: Units = {};
  const varying = new Set<string>();
  for (const k of new Set(live.flatMap((u) => Object.keys(u)))) {
    if (live.every((u) => u[k] === live[0][k])) common[k] = live[0][k];
    else varying.add(k);
  }
  if (varying.size)
    rows.forEach((c, i) => {
      const u = each[i];
      if (!u) return;
      const own = Object.fromEntries(
        Object.entries(u).filter(
          ([k]) => varying.has(k) && Object.hasOwn(c.outputs!, k.split('.')[0]),
        ),
      );
      if (Object.keys(own).length) c.units = own;
    });
  return common;
}
