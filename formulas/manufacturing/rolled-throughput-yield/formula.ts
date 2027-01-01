import { check, defineFormula, f } from 'formulast';
import { pct, up } from '../_shared/fields';

export default defineFormula({
  title: 'Rolled throughput yield',
  summary:
    'Combines the first pass yield of each process step into the chance a unit gets through clean.',
  about:
    'Final yield can look healthy while a hidden factory of rework keeps it that way. First pass yield counts only units that clear a step right the first time, with no rework, repair, or scrap. Rolled throughput yield multiplies those step yields together and estimates the share of units that pass every step untouched. The normalized yield is the geometric mean per step. Enter counts or known percentages. The number of starts assumes failed units are scrapped; where they are reworked, fewer starts are needed.',
  tags: [
    'rolled throughput yield',
    'rty',
    'first pass yield',
    'fpy',
    'first time yield',
    'hidden factory',
    'six sigma',
    'normalized yield',
  ],
  equation:
    'FPY = (units in − units scrapped or reworked) ÷ units in\nRTY = FPY₁ × FPY₂ × … × FPYₙ\nnormalized yield = RTY^(1/n)',
  inputs: {
    entry: f.choice({
      label: 'Enter',
      default: 'counts',
      options: { counts: 'Unit counts', yields: 'Step yields' },
    }),
    steps: f.table({
      label: 'Steps',
      max: 100,
      default: [],
      when: { entry: 'counts' },
      columns: {
        step: f.text({ label: 'Step', maxLength: 60 }),
        units: f.integer({ label: 'Units in', min: 1, max: 1e10 }),
        failed: f.integer({ label: 'Failed first pass', min: 0, max: 1e10 }),
      },
    }),
    yields: f.table({
      label: 'Steps',
      max: 100,
      default: [],
      when: { entry: 'yields' },
      columns: {
        step: f.text({ label: 'Step', maxLength: 60 }),
        fpy: f.percent({ label: 'First pass yield', min: 0, max: 100 }),
      },
    }),
    wanted: f.optional(
      f.integer({
        label: 'Good units wanted',
        min: 1,
        max: 1e10,
        help: 'Optional. Adds how many units to start.',
      }),
    ),
  },
  outputs: {
    rty: pct('Rolled throughput yield', 2),
    normalized: pct('Normalized yield per step', 2),
    loss: pct('Units failing at least once', 2),
    worst: f.text({ label: 'Weakest step' }),
    starts: f.optional(f.integer({ label: 'Units to start' })),
    table: f.table({
      label: 'By step',
      columns: {
        step: f.text({ label: 'Step' }),
        fpy: pct('First pass yield', 2),
        cumulative: pct('Cumulative yield', 2),
      },
    }),
  },
  compute: ({ entry, steps, yields, wanted }) => {
    let list: { step: string; y: number }[];
    if (entry === 'counts') {
      check(steps.length > 0, 'Add at least one step.', 'steps');
      check(
        steps.every((s) => s.failed <= s.units),
        'A step has more failures than units in.',
        'steps',
      );
      list = steps.map((s) => ({ step: s.step, y: (s.units - s.failed) / s.units }));
    } else {
      check(yields.length > 0, 'Add at least one step.', 'yields');
      list = yields.map((s) => ({ step: s.step, y: s.fpy / 100 }));
    }
    let run = 1;
    const table = list.map((s) => {
      run *= s.y;
      return { step: s.step, fpy: 100 * s.y, cumulative: 100 * run };
    });
    const worst = list.reduce((a, b) => (b.y < a.y ? b : a));
    return {
      rty: 100 * run,
      normalized: 100 * run ** (1 / list.length),
      loss: 100 * (1 - run),
      worst: worst.step,
      starts: wanted === null || run === 0 ? null : up(wanted / run),
      table,
    };
  },
  examples: [
    {
      title: 'Three-step assembly',
      inputs: {
        steps: [
          { step: 'Machining', units: 1000, failed: 50 },
          { step: 'Coating', units: 950, failed: 19 },
          { step: 'Assembly', units: 931, failed: 40 },
        ],
        wanted: 1000,
      },
      outputs: { rty: 89.1, normalized: 96.2260299, starts: 1123, worst: 'Machining' },
    },
    {
      title: 'From known yields',
      inputs: {
        entry: 'yields',
        yields: [
          { step: 'Print', fpy: 98 },
          { step: 'Place', fpy: 95 },
          { step: 'Reflow', fpy: 99 },
          { step: 'Test', fpy: 97 },
        ],
      },
      outputs: { rty: 89.40393, normalized: 97.23870188, worst: 'Place' },
    },
  ],
  refusals: [
    { inputs: { steps: [{ step: 'A', units: 10, failed: 11 }] }, message: 'more failures' },
  ],
});
