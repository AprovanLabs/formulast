// The optional `what_if` argument of call_tool.
import type { Executor } from '@aprovan/rules-sandbox/host';
import { LIMITS, type Values } from 'formulast';
import type { Loaded } from 'formulast/runtime';
import { type WhatIfOutcome, whatIf } from 'formulast/whatif';
import { BUDGET } from './config';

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
      'seek: lowest input to try. Without a range the search widens from the current value.',
    ),
    to: place('seek: highest input to try.'),
    tolerance: {
      type: 'number',
      minimum: 0,
      description: 'seek: how far from the target still counts. Days for dates, seconds for times.',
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
    return await whatIf(exec, f, args, request);
  } finally {
    active--;
  }
}
