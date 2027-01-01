import { check, defineFormula, f, sum } from 'formulast';
import { name, named, num, pct } from '../_shared/common';
import { cdf, quantileZ } from './normal';

const span = (unit: string) => ({ unit });
const follows = { scale: { hours: span('h'), weeks: span('weeks') } };
const time = (label: string) => f.number({ label, unit: 'days', min: 0, max: 1e6, follows });
const out = (label: string) => f.number({ label, unit: 'days', decimals: 1, follows });

export default defineFormula({
  title: 'PERT estimate',
  summary:
    'Combines optimistic, likely, and pessimistic estimates into an expected duration and the odds of meeting a deadline.',
  about:
    'List the tasks that run one after another, such as those on the critical path. Each task’s expected duration weights the most likely estimate four times as heavily as either extreme, and its spread is a sixth of the range. The triangular option weights all three equally. Durations and variances add up along the chain, and the total is treated as normally distributed. That approximation is rough for a single task or a skewed one. Tasks are assumed independent, and parallel paths that could become critical are ignored, so the odds tend to be optimistic.',
  tags: [
    'pert',
    'three-point estimate',
    'expected duration',
    'schedule risk',
    'estimation',
    'project controls',
    'will we meet the deadline',
  ],
  equation:
    'PERT: te = (a + 4m + b) ÷ 6, σ = (b − a) ÷ 6\ntriangular: te = (a + m + b) ÷ 3, σ² = (a² + m² + b² − am − ab − mb) ÷ 18\nT = Σ te, σT = √Σ σ²\nz = (deadline − T) ÷ σT, chance = Φ(z)',
  sources: [
    {
      title:
        'Malcolm, Roseboom, Clark, and Fazar, Application of a Technique for Research and Development Program Evaluation, Operations Research 7(5), 1959',
      url: 'https://doi.org/10.1287/opre.7.5.646',
    },
  ],
  inputs: {
    tasks: f.table({
      label: 'Tasks in sequence',
      min: 1,
      max: 100,
      columns: {
        task: name('Task', { default: '' }),
        best: time('Optimistic'),
        likely: time('Most likely'),
        worst: time('Pessimistic'),
      },
    }),
    deadline: f.optional(time('Deadline')),
    confidence: f.percent({
      label: 'Confidence for a commitment',
      min: 50,
      max: 99.9,
      default: 90,
    }),
    scale: f.choice({
      label: 'Time unit',
      options: { days: 'Days', hours: 'Hours', weeks: 'Weeks' },
      default: 'days',
      advanced: true,
    }),
    model: f.choice({
      label: 'Weighting',
      options: { pert: 'PERT (beta)', triangular: 'Triangular' },
      default: 'pert',
      advanced: true,
    }),
  },
  outputs: {
    expected: out('Expected duration'),
    chance: f.optional(pct('Chance of meeting the deadline')),
    commit: out('Duration at the chosen confidence'),
    sd: f.number({ label: 'Standard deviation', unit: 'days', decimals: 2, follows }),
    z: f.optional(num('z-score of the deadline', 2)),
    likelyTotal: out('Sum of most likely estimates'),
    bestTotal: out('If everything goes best'),
    worstTotal: out('If everything goes worst'),
    breakdown: f.table({
      label: 'By task',
      columns: {
        task: f.text({ label: 'Task' }),
        mean: out('Expected'),
        spread: f.number({ label: 'Std. deviation', unit: 'days', decimals: 2, follows }),
        share: pct('Share of variance', 0),
      },
    }),
  },
  compute: ({ tasks, deadline, confidence, model }) => {
    const rows = tasks.map(({ task, best: a, likely: m, worst: b }, i) => {
      const label = named(task, i, 'Task');
      check(
        a <= m && m <= b,
        `${label}: the most likely estimate must lie between the optimistic and pessimistic ones.`,
        'tasks',
      );
      const mean = model === 'pert' ? (a + 4 * m + b) / 6 : (a + m + b) / 3;
      const v =
        model === 'pert' ? ((b - a) / 6) ** 2 : ((b - a) ** 2 + (m - a) ** 2 + (b - m) ** 2) / 36;
      return { task: label, mean, v };
    });
    const expected = sum(rows.map((r) => r.mean));
    const total = sum(rows.map((r) => r.v));
    const sd = Math.sqrt(total);
    const z = deadline !== null && sd > 0 ? (deadline - expected) / sd : null;
    let chance: number | null = null;
    if (deadline !== null) chance = z !== null ? cdf(z) * 100 : deadline >= expected ? 100 : 0;
    return {
      expected,
      chance,
      commit: expected + (sd > 0 ? quantileZ(confidence / 100) * sd : 0),
      sd,
      z,
      likelyTotal: sum(tasks.map((t) => t.likely)),
      bestTotal: sum(tasks.map((t) => t.best)),
      worstTotal: sum(tasks.map((t) => t.worst)),
      breakdown: rows.map((r) => ({
        task: r.task,
        mean: r.mean,
        spread: Math.sqrt(r.v),
        share: total > 0 ? (r.v / total) * 100 : 0,
      })),
    };
  },
  examples: [
    {
      title: 'Building shell in 30 days',
      inputs: {
        tasks: [
          { task: 'Excavation', best: 4, likely: 5, worst: 8 },
          { task: 'Foundations', best: 6, likely: 8, worst: 14 },
          { task: 'Framing', best: 10, likely: 12, worst: 20 },
        ],
        deadline: 30,
      },
      outputs: { expected: 27, sd: 2.236068, z: 1.341641, chance: 91.014375, commit: 29.865636 },
      tolerance: 1e-5,
    },
    {
      title: 'Four-task critical path in weeks',
      inputs: {
        scale: 'weeks',
        tasks: [
          { task: 'A', best: 2, likely: 4, worst: 6 },
          { task: 'D', best: 4, likely: 6, worst: 14 },
          { task: 'F', best: 3, likely: 5, worst: 7 },
          { task: 'G', best: 1, likely: 2, worst: 3 },
        ],
        deadline: 20,
        confidence: 95,
      },
      outputs: { expected: 18, sd: 1.943651, chance: 84.825817, commit: 21.197021 },
      tolerance: 1e-5,
    },
    {
      title: 'One task, triangular weighting',
      inputs: {
        scale: 'hours',
        model: 'triangular',
        tasks: [{ task: 'Data migration', best: 4, likely: 6, worst: 14 }],
        deadline: 10,
        confidence: 80,
      },
      outputs: { expected: 8, sd: 2.160247, chance: 82.273026, commit: 9.81811 },
      tolerance: 1e-5,
    },
    {
      title: 'No uncertainty',
      inputs: { tasks: [{ best: 5, likely: 5, worst: 5 }], deadline: 4 },
      outputs: { expected: 5, sd: 0, chance: 0, z: null, commit: 5 },
    },
  ],
  refusals: [
    { inputs: { tasks: [{ best: 5, likely: 3, worst: 8 }] }, message: 'must lie between' },
  ],
});
