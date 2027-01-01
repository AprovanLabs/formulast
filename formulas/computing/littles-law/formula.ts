import { defineFormula, f, formatNumber, refuse } from 'formulast';

const UNITS = {
  ms: ['ms', 0.001],
  s: ['s', 1],
  min: ['min', 60],
  h: ['h', 3600],
  d: ['days', 86400],
} as const;
type Unit = keyof typeof UNITS;

const byUnit = (show: (u: string) => string) => ({
  timeUnit: Object.fromEntries(Object.entries(UNITS).map(([k, [u]]) => [k, { unit: show(u) }])),
});
const perUnit = byUnit((u) => `per ${u === 'days' ? 'day' : u}`);
const inUnit = byUnit((u) => u);

export default defineFormula({
  title: 'Little’s law',
  summary: 'Relates the items in a system, their arrival rate, and the time each spends inside.',
  about:
    'In a stable system the average number of items present equals the arrival rate times the average time each one stays. Engineers use it to size thread pools and connection pools, and teams use it to see how work in progress stretches lead time. Fill in any two of the three quantities and leave the third blank. The law holds for long-run averages in any stable queue, whatever the arrival pattern, but not during a burst when work is piling up.',
  tags: [
    'queueing',
    'concurrency',
    'throughput',
    'latency',
    'wip',
    'lead time',
    'capacity planning',
    'connection pool',
    'how many requests are in flight',
  ],
  equation: 'L = λ × W\nL items in system, λ arrival rate, W time in system',
  sources: [
    {
      title: 'Little, A Proof for the Queuing Formula: L = λW (1961)',
      url: 'https://doi.org/10.1287/opre.9.3.383',
    },
  ],
  inputs: {
    timeUnit: f.choice<Unit>({
      label: 'Time unit',
      default: 's',
      options: { ms: 'Milliseconds', s: 'Seconds', min: 'Minutes', h: 'Hours', d: 'Days' },
    }),
    arrivalRate: f.optional(
      f.number({
        label: 'Arrival rate',
        unit: 'per s',
        follows: perUnit,
        min: 1e-9,
        max: 1e12,
      }),
    ),
    timeInSystem: f.optional(
      f.number({
        label: 'Average time in system',
        unit: 's',
        follows: inUnit,
        min: 1e-9,
        max: 1e12,
      }),
    ),
    inSystem: f.optional(f.number({ label: 'Average items in system', min: 1e-9, max: 1e15 })),
  },
  outputs: {
    answer: f.text({ label: 'Solved value' }),
    concurrency: f.number({ label: 'Items in system (L)' }),
    throughput: f.number({ label: 'Arrival rate (λ)', unit: 'per s', follows: perUnit }),
    latency: f.number({ label: 'Time in system (W)', unit: 's', follows: inUnit }),
    perSecond: f.number({ label: 'Arrival rate per second', unit: '/s' }),
  },
  solve: { inputs: ['arrivalRate', 'timeInSystem', 'inSystem'], count: 2 },
  compute: ({ arrivalRate, timeInSystem, inSystem, timeUnit }) => {
    const [u, secs] = UNITS[timeUnit];

    let [l, r, w] = [inSystem, arrivalRate, timeInSystem];
    let answer: string;
    const missing = [l, r, w].filter((v) => v === null).length;
    if (missing > 1) refuse('Fill in two of the three quantities.');
    if (missing === 0) refuse('Clear one of the three quantities so it can be solved.');
    if (l === null) {
      l = r! * w!;
      answer = `${formatNumber(l)} items in system`;
    } else if (r === null) {
      r = l / w!;
      answer = `${formatNumber(r)} per ${u === 'days' ? 'day' : u}`;
    } else {
      w = l / r;
      answer = `${formatNumber(w)} ${u} in system`;
    }
    return { answer, concurrency: l, throughput: r!, latency: w!, perSecond: r! / secs };
  },
  examples: [
    {
      title: 'Concurrent requests on an API',
      inputs: { arrivalRate: 1200, timeInSystem: 0.25 },
      outputs: { concurrency: 300, answer: '300 items in system' },
    },
    {
      title: 'Kanban lead time',
      inputs: { arrivalRate: 4, inSystem: 30, timeUnit: 'd' },
      outputs: { latency: 7.5, answer: '7.5 days in system' },
    },
    {
      title: 'Throughput of a worker pool',
      inputs: { inSystem: 50, timeInSystem: 200, timeUnit: 'ms' },
      outputs: { throughput: 0.25, perSecond: 250 },
    },
  ],
  refusals: [
    { inputs: { arrivalRate: 10 }, message: 'Fill in two' },
    { inputs: { arrivalRate: 10, timeInSystem: 2, inSystem: 20 }, message: 'Clear one' },
  ],
});
