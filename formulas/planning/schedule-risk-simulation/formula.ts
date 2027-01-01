import { check, dayNumber, defineFormula, f } from 'formulast';
import { dateAt } from 'formulast/lib/clock';
import { daysOffInput, network, weekInput, workCalendar } from '../_shared/w2-schedules-network';
import { type Estimate, longest, simulate } from './simulate';

const MOST = 40;
/** Task draws one run may spend. */
const WORK = 30000;
const LEVELS = [10, 20, 50, 80, 90, 95];

const est = (label: string) => f.number({ label, min: 0, max: 500 });
const days = (label: string, help?: string) =>
  f.number({ label, unit: 'days', decimals: 1, ...(help ? { help } : {}) });
const task = (
  name: string,
  optimistic: number,
  likely: number,
  pessimistic: number,
  after = '',
) => ({
  task: name,
  optimistic,
  likely,
  pessimistic,
  after,
});

const launch = [
  task('Requirements', 3, 5, 10),
  task('Design', 4, 6, 12, 'Requirements'),
  task('Backend', 10, 15, 30, 'Requirements'),
  task('Frontend', 8, 12, 20, 'Design'),
  task('Data migration', 6, 14, 35, 'Requirements'),
  task('Integration', 3, 5, 9, 'Backend, Frontend, Data migration'),
  task('User testing', 4, 5, 10, 'Integration'),
  task('Training material', 3, 5, 8, 'Design'),
];

export default defineFormula({
  title: 'Schedule risk simulation',
  summary:
    'Simulates a task network with uncertain durations to find P50 and P80 finish dates and the chance of meeting a deadline.',
  about:
    'Give each task an optimistic, most likely, and pessimistic length in working days and name the tasks it waits for. Each trial draws a length for every task and finds the longest path through the whole network, so parallel branches that can each run late are accounted for. P80 is the date by which 80% of trials finish. The criticality index is the share of trials in which a task lies on the critical path, and sensitivity is the correlation between its length and the project length. Durations are drawn independently, which tends to understate risk when one cause delays many tasks. Large networks run fewer trials to stay within a fixed amount of work.',
  tags: [
    'monte carlo schedule',
    'schedule risk analysis',
    'p80',
    'p50',
    'criticality index',
    'pert beta',
    'merge bias',
    'chance of meeting deadline',
    'how likely is on time delivery',
  ],
  equation:
    'PERT-beta: α = 1 + 4(m − a)/(b − a), β = 1 + 4(b − m)/(b − a), mean = (a + 4m + b)/6\nTriangular: mean = (a + m + b)/3\nProject length = longest path in each trial\nCriticality index = trials on the critical path / trials',
  sources: [
    {
      title: 'Van Slyke, Monte Carlo Methods and the PERT Problem, Operations Research 11 (1963)',
      url: 'https://doi.org/10.1287/opre.11.5.839',
    },
    {
      title:
        'Malcolm et al., Application of a Technique for Research and Development Program Evaluation (1959)',
      url: 'https://doi.org/10.1287/opre.7.5.646',
    },
    {
      title:
        'Williams, Criticality in Stochastic Networks, J. Operational Research Society 43 (1992)',
      url: 'https://doi.org/10.1057/jors.1992.50',
    },
  ],
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      help: 'Lengths in working days. Under After, list the tasks that must finish first, separated by commas.',
      min: 1,
      max: MOST,
      columns: {
        task: f.text({ label: 'Task', maxLength: 40 }),
        optimistic: est('Best'),
        likely: est('Likely'),
        pessimistic: est('Worst'),
        after: f.text({ label: 'After', maxLength: 300, default: '' }),
      },
    }),
    start: f.date({ label: 'Project start' }),
    deadline: f.optional(f.date({ label: 'Deadline' })),
    distribution: f.choice({
      label: 'Distribution',
      options: { pert: 'PERT-beta', triangular: 'Triangular' },
      default: 'pert',
      help: 'PERT-beta gathers around the likely value. Triangular gives the extremes more weight.',
    }),
    seed: f.seed(),
    week: weekInput('monFri', true),
    holidays: daysOffInput(),
    trials: f.integer({ label: 'Trials', min: 200, max: 5000, default: 1500, advanced: true }),
  },
  outputs: {
    p80: f.date({ label: 'P80 finish' }),
    p50: f.date({ label: 'P50 finish' }),
    chance: f.optional(f.percent({ label: 'Chance of meeting deadline', decimals: 1 })),
    p90: f.date({ label: 'P90 finish' }),
    average: days('Mean duration'),
    spread: days('Standard deviation'),
    planned: days(
      'Plan at likely lengths',
      'Project length when every task takes its most likely length.',
    ),
    runs: f.integer({ label: 'Trials run' }),
    risks: f.table({
      label: 'Tasks by risk',
      columns: {
        task: f.text({ label: 'Task' }),
        criticality: f.percent({ label: 'Criticality', decimals: 1 }),
        sensitivity: f.number({ label: 'Sensitivity', decimals: 2 }),
        mean: f.number({ label: 'Mean days', decimals: 1 }),
        finish: f.date({ label: 'Mean finish' }),
      },
    }),
    confidence: f.table({
      label: 'Confidence levels',
      columns: {
        level: f.percent({ label: 'Confidence', decimals: 0 }),
        finish: f.date({ label: 'Finish by' }),
        length: f.number({ label: 'Working days', decimals: 1 }),
      },
    }),
    curve: f.hidden(
      f.table({
        label: 'Chance of finishing by date',
        columns: {
          date: f.date({ label: 'Finish date' }),
          chance: f.percent({ label: 'Chance of finishing by then', decimals: 1 }),
        },
      }),
    ),
  },
  chart: {
    type: 'line',
    title: 'Chance of finishing by each date',
    table: 'curve',
    x: 'date',
    y: ['chance'],
    lines: [
      { y: 80, label: 'P80' },
      { x: 'deadline', label: 'Deadline' },
    ],
  },
  compute: ({ tasks, start, deadline, distribution, seed, week, holidays, trials }) => {
    const net = network(
      tasks.map((t) => t.task),
      tasks.map((t) => t.after),
      'tasks',
    );
    const pert = distribution === 'pert';
    const place = new Array<number>(tasks.length);
    net.order.forEach((i, k) => {
      place[i] = k;
    });
    const list: Estimate[] = net.order.map((i) => {
      const t = tasks[i];
      check(
        t.optimistic <= t.likely && t.likely <= t.pessimistic,
        `"${net.names[i]}" needs its lengths in order: best ≤ likely ≤ worst.`,
        'tasks',
      );
      return {
        lo: t.optimistic,
        mode: t.likely,
        hi: t.pessimistic,
        before: net.before[i].map((p) => place[p]),
      };
    });
    check(
      longest(
        list,
        list.map((t) => t.hi),
      ) <= 2500,
      'Keep the worst case under 2,500 working days.',
      'tasks',
    );
    const cal = workCalendar(start, week, holidays, 'start');
    let allowed = 0;
    if (deadline !== null) {
      const gap = dayNumber(deadline) - dayNumber(start);
      check(gap >= 0, 'The deadline must be on or after the project start.', 'deadline');
      check(gap <= 7300, 'Pick a deadline within 20 years of the start.', 'deadline');
      allowed = cal.through(deadline);
    }

    const links = list.reduce((t, e) => t + e.before.length, 0);
    const cost = list.length + links / 4 + 2;
    const runs = Math.min(trials, Math.max(200, Math.floor(WORK / cost)));
    const sim = simulate(list, pert, runs, seed);
    const T = sim.totals;
    const at = (level: number) => T[Math.max(0, Math.ceil((level * runs) / 100) - 1)];
    /** The working-day index on which a trial ends. */
    const slot = (t: number) => Math.max(0, Math.ceil(t - 1e-9) - 1);
    /** Share of trials done by the end of working day `k` (0 is the first). */
    const by = (k: number) => {
      let [a, b] = [0, runs];
      while (a < b) {
        const m = (a + b) >> 1;
        if (slot(T[m]) <= k) a = m + 1;
        else b = m;
      }
      return (100 * a) / runs;
    };

    const first = slot(T[0]);
    const last = slot(T[runs - 1]);
    const step = Math.max(1, Math.ceil((last - first) / 60));
    const curve: { date: string; chance: number }[] = [];
    let prev = -1;
    const point = (k: number) => {
      const d = cal.day(k);
      // Hold the line flat across days off.
      if (step === 1 && prev >= 0 && d - cal.day(prev) > 1)
        curve.push({ date: dateAt(d - 1, 'start'), chance: by(prev) });
      curve.push({ date: dateAt(d, 'start'), chance: by(k) });
      prev = k;
    };
    if (first > 0) point(first - 1);
    for (let k = first; k < last; k += step) point(k);
    point(last);
    if (curve.length < 3) point(last + 1);

    const planned = longest(
      list,
      list.map((t) => t.mode),
    );
    return {
      p80: cal.finish(at(80)),
      p50: cal.finish(at(50)),
      chance: deadline === null ? null : by(allowed - 1),
      p90: cal.finish(at(90)),
      average: sim.mean,
      spread: sim.sd,
      planned,
      runs,
      risks: net.order
        .map((i, k) => ({
          task: net.names[i],
          criticality: sim.stats[k].criticality,
          sensitivity: sim.stats[k].correlation,
          mean: sim.stats[k].mean,
          finish: cal.finish(sim.stats[k].finish),
        }))
        .sort((a, b) => b.criticality - a.criticality || b.sensitivity - a.sensitivity),
      confidence: LEVELS.map((level) => ({
        level,
        finish: cal.finish(at(level)),
        length: at(level),
      })),
      curve,
    };
  },
  checks: {
    'Percentiles rise': (o) =>
      o.confidence.every(
        (c, i) =>
          !i || (c.length >= o.confidence[i - 1].length && c.finish >= o.confidence[i - 1].finish),
      ),
    'Outcomes lie between best and worst': (o, i) => {
      const net = network(
        i.tasks.map((t) => t.task),
        i.tasks.map((t) => t.after),
        'tasks',
      );
      const place = new Map(net.order.map((t, k) => [t, k]));
      const list = net.order.map((t) => ({
        lo: i.tasks[t].optimistic,
        mode: i.tasks[t].likely,
        hi: i.tasks[t].pessimistic,
        before: net.before[t].map((p) => place.get(p)!),
      }));
      const lo = longest(
        list,
        list.map((t) => t.lo),
      );
      const hi = longest(
        list,
        list.map((t) => t.hi),
      );
      return o.confidence.every((c) => c.length >= lo - 1e-6 && c.length <= hi + 1e-6);
    },
    'Criticality covers a whole path': (o) =>
      o.risks.every((r) => r.criticality >= 0 && r.criticality <= 100) &&
      o.risks.reduce((t, r) => t + r.criticality, 0) >= 100 - 1e-6,
    'The curve only rises': (o) =>
      o.curve.every(
        (c, i) => !i || (c.chance >= o.curve[i - 1].chance && c.date > o.curve[i - 1].date),
      ) && o.curve[o.curve.length - 1].chance === 100,
  },
  probes: [
    {
      trials: 5000,
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(`T${i}`, 1, 3, 50, i > 4 ? [1, 2, 3, 4].map((j) => `T${i - j}`).join(',') : ''),
      ),
    },
    {
      trials: 5000,
      distribution: 'triangular',
      tasks: Array.from({ length: MOST }, (_, i) => task(`T${i}`, 0, 0, 60)),
    },
    { trials: 5000, tasks: launch },
    { trials: 5000, tasks: [task('A', 0, 500, 500), task('B', 0, 0, 500, 'A')] },
  ],
  examples: [
    {
      title: 'Product launch',
      inputs: { tasks: launch, start: '2027-03-01', deadline: '2027-04-23' },
      outputs: { planned: 33, average: 37.57, chance: 76.4 },
      tolerance: 4,
    },
    {
      title: 'Two parallel tasks, triangular',
      inputs: {
        tasks: [task('Hardware', 0, 5, 10), task('Software', 0, 5, 10)],
        start: '2027-03-01',
        week: 'every',
        deadline: '2027-03-06',
        distribution: 'triangular',
        trials: 5000,
      },
      outputs: { chance: 46.24, p50: '2027-03-07', p80: '2027-03-08' },
      tolerance: 3,
    },
    {
      title: 'Fixed durations',
      inputs: {
        tasks: [
          task('Design', 4, 4, 4),
          task('Build', 6, 6, 6, 'Design'),
          task('Docs', 3, 3, 3, 'Design'),
        ],
        start: '2027-03-01',
        deadline: '2027-03-12',
      },
      outputs: {
        p50: '2027-03-12',
        p80: '2027-03-12',
        p90: '2027-03-12',
        chance: 100,
        average: 10,
        spread: 0,
        planned: 10,
        risks: [
          { task: 'Design', criticality: 100, finish: '2027-03-04' },
          { task: 'Build', criticality: 100, finish: '2027-03-12' },
          { task: 'Docs', criticality: 0, finish: '2027-03-09' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { tasks: [task('A', 5, 3, 8)], start: '2027-03-01' }, message: 'in order' },
    {
      inputs: { tasks: [task('A', 1, 2, 3, 'B'), task('B', 1, 2, 3, 'A')], start: '2027-03-01' },
      message: 'loop',
    },
  ],
});
