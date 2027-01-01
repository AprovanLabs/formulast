import { defineFormula, f, sum } from 'formulast';
import { FNR, type Rule, ruleChoice } from '../_shared/common';

const RULES: Record<Rule, (d: number, l: number) => number> = {
  doyle: (d, l) => ((d - 4) ** 2 * l) / 16,
  scribner: (d, l) => ((0.79 * d * d - 2 * d - 4) * l) / 16,
  international: (d, l) =>
    0.04976191 * l * d * d +
    0.006220239 * l * l * d -
    0.1854762 * l * d +
    0.0002591767 * l ** 3 -
    0.01159226 * l * l +
    0.04222222 * l,
};

export default defineFormula({
  title: 'Log scale',
  summary:
    'Estimates the board feet in sawlogs by the Doyle, Scribner, and International ¼-inch rules.',
  about:
    'A log rule predicts how many board feet of lumber a log will yield. Measure the diameter inside the bark at the small end, averaging two readings at right angles, and leave trim allowance out of the length. Doyle undercounts small logs and overcounts large ones. Scribner is computed here with the Bruce and Schumacher formula, which smooths the published tables and fits best for logs up to 16 ft long and 28 in across. The International rule, computed with Grosenbaugh’s formula, allows for taper and is usually closest to what a mill saws. Published tables round these figures. Compare prices only under the same rule.',
  tags: [
    'log scale',
    'board feet',
    'doyle',
    'scribner',
    'international log rule',
    'sawlog',
    'timber',
    'how many board feet in a log',
  ],
  equation:
    'Doyle = (D − 4)² × L ÷ 16\nScribner = (0.79D² − 2D − 4) × L ÷ 16\nInternational = 0.04976191LD² + 0.006220239L²D − 0.1854762LD + 0.0002591767L³ − 0.01159226L² + 0.04222222L\nD in inches, L in feet',
  sources: [
    FNR,
    {
      title:
        'Grosenbaugh, L. R. (1952). Short cuts for cruisers and scalers. Southern Forest Experiment Station, Occasional Paper 126',
    },
  ],
  inputs: {
    rule: ruleChoice(),
    logs: f.table({
      label: 'Logs',
      min: 1,
      max: 200,
      columns: {
        diameter: f.number({ label: 'Small-end diameter', unit: 'in', min: 6, max: 80 }),
        length: f.number({ label: 'Length', unit: 'ft', min: 4, max: 20 }),
        count: f.integer({ label: 'Count', min: 1, max: 10000, default: 1 }),
        defect: f.percent({ label: 'Defect', min: 0, max: 100, default: 0 }),
      },
    }),
    price: f.optional(
      f.money({
        label: 'Price per 1,000 board feet',
        min: 0,
        max: 100000,
        help: 'Optional, under the chosen rule.',
      }),
    ),
  },
  outputs: {
    boardFeet: f.number({ label: 'Total volume', unit: 'bd ft', decimals: 0 }),
    value: f.optional(f.money({ label: 'Value' })),
    count: f.integer({ label: 'Number of logs' }),
    doyle: f.number({ label: 'Doyle total', unit: 'bd ft', decimals: 0 }),
    scribner: f.number({ label: 'Scribner total', unit: 'bd ft', decimals: 0 }),
    international: f.number({ label: 'International ¼-inch total', unit: 'bd ft', decimals: 0 }),
    tally: f.table({
      label: 'By log',
      columns: {
        log: f.text({ label: 'Log' }),
        doyle: f.number({ label: 'Doyle', unit: 'bd ft', decimals: 0 }),
        scribner: f.number({ label: 'Scribner', unit: 'bd ft', decimals: 0 }),
        international: f.number({ label: 'International', unit: 'bd ft', decimals: 0 }),
      },
    }),
  },
  compute: ({ rule, logs, price }) => {
    const tally = logs.map((g) => {
      const k = g.count * (1 - g.defect / 100);
      return {
        log: `${g.count > 1 ? `${g.count} × ` : ''}${g.diameter} in × ${g.length} ft`,
        doyle: RULES.doyle(g.diameter, g.length) * k,
        scribner: RULES.scribner(g.diameter, g.length) * k,
        international: RULES.international(g.diameter, g.length) * k,
      };
    });
    const totals = {
      doyle: sum(tally.map((t) => t.doyle)),
      scribner: sum(tally.map((t) => t.scribner)),
      international: sum(tally.map((t) => t.international)),
    };
    return {
      boardFeet: totals[rule],
      value: price === null ? null : (totals[rule] * price) / 1000,
      count: sum(logs.map((g) => g.count)),
      ...totals,
      tally,
    };
  },
  examples: [
    {
      title: 'Small load of hardwood logs',
      inputs: {
        logs: [
          { diameter: 16, length: 12, count: 4 },
          { diameter: 20, length: 10, count: 2 },
          { diameter: 12, length: 16, count: 3, defect: 10 },
        ],
        price: 600,
      },
      outputs: {
        doyle: 924.8,
        scribner: 1070.272,
        international: 1133.004302,
        boardFeet: 924.8,
        count: 9,
        value: 554.88,
      },
    },
    {
      title: 'One 16 inch by 16 ft log',
      inputs: { rule: 'international', logs: [{ diameter: 16, length: 16 }] },
      outputs: { doyle: 144, international: 180 },
      tolerance: 2.5,
    },
    {
      title: 'Small log under Scribner',
      inputs: { rule: 'scribner', logs: [{ diameter: 10, length: 12 }] },
      outputs: {
        doyle: 27,
        scribner: 41.25,
        international: 45.6995307,
        boardFeet: 41.25,
        count: 1,
      },
    },
  ],
});
