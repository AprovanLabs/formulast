import { addDays, check, defineFormula, f, mean, seeded } from 'formulast';
import { num, pct } from '../_shared/common';

const TRIALS = 4000;
const DRAWS = 40000;
const FEWEST = 200;
const HORIZON = 200;

const span = (label: string) => f.integer({ label, unit: 'periods' });

const HISTORY = [6, 9, 4, 7, 11, 5, 8, 7, 3, 10, 6, 8];

export default defineFormula({
  title: 'Release forecast',
  summary:
    'Forecasts when a backlog will be done, or how much fits before a date, by resampling a team’s past throughput.',
  about:
    'Enter how many items the team finished in each recent week or sprint, including periods with none. Each simulated future draws those periods at random with replacement. A forecast at 85% confidence is the point by which 85% of simulations had finished, or the number of items that 85% of them delivered. The method assumes the future looks like the sample: a similar team, similar item sizes, and independent periods. It runs up to 4,000 simulations, fewer for long horizons. The rare simulation that runs far past the expected time counts as unfinished, and no forecast is given when more than 5% do. The same seed always gives the same answer. Ten or more periods of history give steadier results.',
  tags: [
    'monte carlo forecast',
    'throughput',
    'when will it be done',
    'how many items',
    'kanban',
    'agile',
    'flow metrics',
    'estimation',
  ],
  equation:
    'time at confidence c = smallest t with P(finish ≤ t) ≥ c\nitems at confidence c = largest n with P(delivered ≥ n) ≥ c',
  sources: [
    {
      title:
        'Daniel S. Vacanti, When Will It Be Done? Lean-Agile Forecasting to Answer Your Customers’ Most Important Question (2020)',
    },
  ],
  chart: { type: 'bar', table: 'spread', x: 'outcome', y: ['share'], title: 'Simulated outcomes' },
  headline: { goal: { howMany: 'items85' } },
  inputs: {
    history: f.list({
      label: 'Past throughput',
      help: 'Items finished in each period, oldest first.',
      of: f.number({ label: 'Items', min: 0, max: 10000 }),
      min: 3,
      max: 200,
    }),
    goal: f.choice({
      label: 'Forecast',
      options: { when: 'When will it be done?', howMany: 'How many items will be done?' },
      default: 'when',
    }),
    remaining: f.optional(
      f.number({ label: 'Items remaining', min: 1, max: 100000, when: { goal: 'when' } }),
    ),
    periods: f.integer({
      label: 'Periods available',
      min: 1,
      max: HORIZON,
      default: 10,
      when: { goal: 'howMany' },
    }),
    growth: f.percent({
      label: 'Expected scope growth',
      help: 'Extra items you expect to be added or split out along the way.',
      min: 0,
      max: 300,
      default: 0,
      when: { goal: 'when' },
    }),
    start: f.optional(f.date({ label: 'Start date', when: { goal: 'when' } })),
    length: f.integer({
      label: 'Calendar days per period',
      unit: 'days',
      min: 1,
      max: 60,
      default: 7,
      when: { goal: 'when' },
    }),
    seed: f.integer({ label: 'Seed', min: 0, max: 1e9, default: 1, advanced: true }),
  },
  outputs: {
    time85: f.optional(span('Time at 85% confidence')),
    items85: f.optional(num('Items at 85% confidence', 0)),
    time50: f.optional(span('Time at 50% confidence')),
    time95: f.optional(span('Time at 95% confidence')),
    items50: f.optional(num('Items at 50% confidence', 0)),
    items95: f.optional(num('Items at 95% confidence', 0)),
    date50: f.optional(f.date({ label: 'Done by, 50% confidence' })),
    date85: f.optional(f.date({ label: 'Done by, 85% confidence' })),
    date95: f.optional(f.date({ label: 'Done by, 95% confidence' })),
    scope: f.optional(num('Items to finish', 0)),
    average: num('Average throughput per period', 1),
    trials: f.integer({ label: 'Simulations run' }),
    spread: f.table({
      label: 'Distribution',
      columns: {
        outcome: f.text({
          label: 'Periods taken',
          follows: { goal: { howMany: { label: 'Items delivered' } } },
        }),
        share: pct('Share of simulations'),
        confidence: pct('Confidence'),
      },
    }),
  },
  compute: ({ history, goal, remaining, periods, growth, start, length, seed }) => {
    const average = mean(history);
    check(average > 0, 'At least one period needs some finished items.', 'history');
    const when = goal === 'when';
    check(!when || remaining !== null, 'Enter the number of items remaining.', 'remaining');
    const scope = (remaining ?? 0) * (1 + growth / 100);
    const expected = when ? scope / average : periods;
    check(
      expected <= HORIZON,
      `At this pace the work takes about ${Math.round(expected)} periods. Use longer periods or a smaller scope to stay within ${HORIZON}.`,
      'remaining',
    );
    const trials = Math.min(TRIALS, Math.max(FEWEST, Math.floor(DRAWS / Math.max(1, expected))));
    const limit = Math.ceil(expected * 3) + 10;
    const rand = seeded(seed);
    const n = history.length;
    const results = new Float64Array(trials);
    const index = (c: number) => Math.ceil(c * trials - 1e-9) - 1;
    // Unfinished trials sort last, so they can't move a quantile while they stay beyond it.
    const slack = trials - 1 - index(0.95);
    let unfinished = 0;
    for (let i = 0; i < trials; i++) {
      let done = 0;
      if (when) {
        let t = 0;
        while (done < scope - 1e-9 && t < limit) {
          done += history[Math.floor(rand() * n)];
          t++;
        }
        if (done < scope - 1e-9) {
          unfinished++;
          check(
            unfinished <= slack,
            'Throughput is too erratic to forecast this far. Use longer periods.',
            'history',
          );
          t = limit + 1;
        }
        results[i] = t;
      } else {
        for (let t = 0; t < periods; t++) done += history[Math.floor(rand() * n)];
        results[i] = done;
      }
    }
    results.sort();
    // Time: the c-quantile from below. Items: the value at least c of runs reached.
    const timeAt = (c: number) => results[index(c)];
    const itemsAt = (c: number) => results[trials - 1 - index(c)];
    const lo = Math.floor(results[0]);
    const finished = trials - unfinished;
    const hi = results[finished - 1];
    const width = Math.max(1, Math.ceil((Math.floor(hi) - lo + 1) / 30));
    const counts = new Array<number>(Math.floor((hi - lo) / width) + 1).fill(0);
    for (let i = 0; i < finished; i++) counts[Math.floor((results[i] - lo) / width)]++;
    let before = 0;
    const spread = counts.map((k, b) => {
      const from = lo + b * width;
      const conf = when ? before + k : trials - before;
      before += k;
      return {
        outcome: width === 1 ? String(from) : `${from} to ${from + width}`,
        share: (k / trials) * 100,
        confidence: (conf / trials) * 100,
      };
    });
    if (unfinished > 0)
      spread.push({
        outcome: `Over ${limit}`,
        share: (unfinished / trials) * 100,
        confidence: 100,
      });
    const t = (c: number) => (when ? timeAt(c) : null);
    const it = (c: number) => (when ? null : itemsAt(c));
    const d = (c: number) => (when && start ? addDays(start, timeAt(c) * length) : null);
    return {
      time85: t(0.85),
      items85: it(0.85),
      time50: t(0.5),
      time95: t(0.95),
      items50: it(0.5),
      items95: it(0.95),
      date50: d(0.5),
      date85: d(0.85),
      date95: d(0.95),
      scope: when ? scope : null,
      average,
      trials,
      spread,
    };
  },
  examples: [
    {
      title: '80 items at about 7 a week',
      inputs: { history: HISTORY, remaining: 80 },
      outputs: { time50: 12, time85: 13, time95: 14, average: 7 },
      tolerance: 1,
    },
    {
      title: 'Items in the next 10 weeks',
      inputs: { history: HISTORY, goal: 'howMany', periods: 10 },
      outputs: { items50: 70, items85: 63, items95: 58 },
      tolerance: 2,
    },
    {
      title: 'Sparse throughput',
      inputs: { history: [0, 2, 1, 3, 0, 2, 2, 1], remaining: 10, growth: 20 },
      outputs: { scope: 12, time50: 9, time85: 11, time95: 13 },
      tolerance: 1,
    },
    {
      title: 'Mostly empty periods',
      inputs: { history: [0, 0, 3, 0, 0, 0, 0, 4], remaining: 5 },
      outputs: { time50: 7, time85: 13, time95: 18 },
      tolerance: 1,
    },
    {
      title: 'Perfectly steady sprints',
      inputs: { history: [5, 5, 5, 5], remaining: 42, start: '2027-01-04', length: 14 },
      outputs: { time85: 9, date85: '2027-05-10', spread: [{ outcome: '9', share: 100 }] },
    },
  ],
  refusals: [
    { inputs: { history: [0, 0, 0], remaining: 10 }, message: 'At least one period' },
    { inputs: { history: [1, 1, 1], remaining: 5000 }, message: 'longer periods' },
    {
      inputs: { history: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 100], remaining: 5 },
      message: 'too erratic',
    },
  ],
});
