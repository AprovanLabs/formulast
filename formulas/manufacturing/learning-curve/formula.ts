import { check, defineFormula, f } from 'formulast';
import { num } from '../_shared/fields';

export default defineFormula({
  title: 'Learning curve',
  summary:
    'Projects the hours and cost of later production units as experience makes each one faster.',
  about:
    'Repetitive work gets quicker at a predictable rate. On an 80% learning curve, effort falls to 80% of its earlier value each time the quantity built doubles. The unit model, associated with Crawford, applies that drop to the time of each individual unit. The cumulative average model, from Wright, applies it to the average of all units so far and therefore predicts faster gains for the same rate. Estimators use these curves to bid on follow-on lots. Long breaks in production, design changes, and automation can reset or flatten the curve.',
  tags: [
    'learning curve',
    'experience curve',
    'wright learning curve',
    'crawford curve',
    'progress curve',
    'cost estimating',
    'learning rate',
  ],
  equation:
    'b = log₂(learning rate)\nunit model: time of unit x = T₁ × xᵇ\ncumulative average model: average of first x units = T₁ × xᵇ',
  sources: [
    {
      title:
        'Wright, “Factors affecting the cost of airplanes,” Journal of the Aeronautical Sciences 3(4), 1936',
    },
    { title: 'NASA Cost Estimating Handbook, learning curve analysis' },
  ],
  chart: { type: 'line', table: 'curve', x: 'n', y: ['unit', 'average'], title: 'Hours per unit' },
  inputs: {
    first: f.number({ label: 'Hours for the first unit', unit: 'h', min: 0.001, max: 1e8 }),
    rate: f.percent({
      label: 'Learning rate',
      min: 50,
      max: 100,
      default: 85,
      help: 'Lower means faster learning. 100% means none.',
    }),
    last: f.integer({ label: 'Last unit number', min: 1, max: 20000 }),
    start: f.integer({ label: 'First unit number in the lot', min: 1, max: 20000, default: 1 }),
    model: f.choice({
      label: 'Model',
      default: 'unit',
      options: { unit: 'Unit (Crawford)', average: 'Cumulative average (Wright)' },
    }),
    wage: f.optional(
      f.money({
        label: 'Cost per hour',
        min: 0,
        max: 1e6,
        help: 'Optional. Adds the cost of the lot.',
      }),
    ),
  },
  outputs: {
    total: num('Hours for the lot', 'h', 1),
    cost: f.optional(f.money({ label: 'Cost of the lot' })),
    lotAverage: num('Average hours per unit in the lot', 'h'),
    unit: num('Hours for the last unit', 'h'),
    average: num('Cumulative average through the last unit', 'h'),
    saved: num('Hours saved against no learning', 'h', 1),
    exponent: num('Exponent b', undefined, 4),
    curve: f.table({
      label: 'Curve',
      columns: {
        n: f.integer({ label: 'Unit' }),
        unit: num('This unit', 'h'),
        average: num('Cumulative average', 'h'),
        cumulative: num('Cumulative total', 'h', 1),
      },
    }),
  },
  compute: ({ first, rate, last, start, model, wage }) => {
    check(start <= last, 'The lot can’t start after its last unit.', 'start');
    const b = Math.log2(rate / 100);
    const marks = new Set<number>();
    const steps = Math.min(last, 40);
    for (let k = 0; k <= steps; k++)
      marks.add(Math.max(1, Math.round(1 + ((last - 1) * k) / steps)));
    const curve: { n: number; unit: number; average: number; cumulative: number }[] = [];
    let cum = 0;
    let before = 0;
    let unit = first;
    for (let x = 1; x <= last; x++) {
      if (x === start) before = cum;
      const g = first * x ** b;
      if (model === 'unit') {
        unit = g;
        cum += g;
      } else {
        unit = g * x - cum;
        cum = g * x;
      }
      if (marks.has(x)) curve.push({ n: x, unit, average: cum / x, cumulative: cum });
    }
    const total = cum - before;
    const size = last - start + 1;
    return {
      total,
      cost: wage === null ? null : total * wage,
      lotAverage: total / size,
      unit,
      average: cum / last,
      saved: Math.max(0, first * size - total),
      exponent: b,
      curve,
    };
  },
  examples: [
    {
      title: 'First 50 units at 80%',
      inputs: { first: 100, rate: 80, last: 50, wage: 60 },
      outputs: {
        total: 2012.171376,
        unit: 28.38270761,
        average: 40.24342752,
        exponent: -0.3219280949,
        cost: 120730.2826,
      },
    },
    {
      title: 'Wright cumulative average',
      inputs: { first: 100, rate: 80, last: 8, model: 'average' },
      outputs: { total: 409.6, unit: 35.45733274, average: 51.2 },
    },
    {
      title: 'Follow-on lot',
      inputs: { first: 40, rate: 90, start: 101, last: 200 },
      outputs: {
        total: 1872.921642,
        unit: 17.8770689,
        average: 20.99281226,
        lotAverage: 18.72921642,
      },
    },
  ],
  refusals: [{ inputs: { first: 10, start: 20, last: 10 }, message: 'after' }],
});
