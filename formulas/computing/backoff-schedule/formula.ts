import { defineFormula, f } from 'formulast';
import { showDuration } from '../_shared/units';

export default defineFormula({
  title: 'Exponential backoff',
  summary: 'Lists the wait before each retry and the total time a client spends retrying.',
  about:
    'Clients that retry failed calls wait longer after each failure so a struggling service can recover. The wait grows by a fixed multiplier up to a cap. Jitter randomizes each wait so that many clients do not retry in step: full jitter picks anywhere from zero to the computed wait, and equal jitter keeps half of it fixed. Because jitter is random, the schedule shows the range each wait falls in and the expected total.',
  tags: [
    'backoff',
    'retry',
    'exponential backoff',
    'jitter',
    'rate limiting',
    'resilience',
    'api',
    'retries',
    'how long to wait before retry',
  ],
  equation:
    'wait(k) = min(cap, base × multiplier^(k − 1))\nfull jitter: uniform(0, wait)\nequal jitter: wait ÷ 2 + uniform(0, wait ÷ 2)',
  sources: [
    {
      title: 'Brooker, Exponential Backoff and Jitter (AWS Architecture Blog, 2015)',
      url: 'https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/',
    },
  ],
  inputs: {
    retries: f.integer({ label: 'Number of retries', min: 1, max: 100 }),
    base: f.number({
      label: 'Initial wait',
      unit: 's',
      min: 0.001,
      max: 86400,
      step: 0.1,
      default: 1,
    }),
    multiplier: f.number({
      label: 'Multiplier',
      unit: '×',
      min: 1,
      max: 10,
      step: 0.5,
      default: 2,
    }),
    cap: f.number({ label: 'Maximum wait', unit: 's', min: 0.001, max: 604800, default: 60 }),
    jitter: f.choice({
      label: 'Jitter',
      default: 'full',
      options: { none: 'None', full: 'Full jitter', equal: 'Equal jitter' },
    }),
  },
  outputs: {
    total: f.text({ label: 'Longest total wait' }),
    maxTotal: f.number({ label: 'Longest total in seconds', unit: 's' }),
    expectedTotal: f.number({ label: 'Expected total', unit: 's' }),
    minTotal: f.number({ label: 'Shortest total', unit: 's' }),
    cappedAt: f.optional(f.integer({ label: 'Retry that reaches the cap' })),
    schedule: f.table({
      label: 'Retry schedule',
      columns: {
        attempt: f.integer({ label: 'Retry' }),
        shortest: f.number({ label: 'Shortest wait', unit: 's' }),
        longest: f.number({ label: 'Longest wait', unit: 's' }),
        elapsed: f.number({ label: 'Cumulative longest', unit: 's' }),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'attempt',
    y: ['longest', 'shortest'],
    title: 'Wait before each retry',
  },
  compute: ({ retries, base, multiplier, cap, jitter }) => {
    const low = jitter === 'full' ? 0 : jitter === 'equal' ? 0.5 : 1;
    const schedule = [];
    let wait = base;
    let total = 0;
    let cappedAt: number | null = null;
    for (let k = 1; k <= retries; k++) {
      if (wait >= cap && cappedAt === null) cappedAt = k;
      const d = Math.min(cap, wait);
      total += d;
      schedule.push({ attempt: k, shortest: d * low, longest: d, elapsed: total });
      wait = Math.min(cap, wait * multiplier);
    }
    return {
      total: showDuration(total),
      maxTotal: total,
      expectedTotal: (total * (1 + low)) / 2,
      minTotal: total * low,
      cappedAt,
      schedule,
    };
  },
  examples: [
    {
      title: 'Eight retries with full jitter',
      inputs: { retries: 8, base: 0.5, cap: 20 },
      outputs: {
        maxTotal: 71.5,
        expectedTotal: 35.75,
        minTotal: 0,
        cappedAt: 7,
        total: '1 min 12 s',
        schedule: [
          { attempt: 1, shortest: 0, longest: 0.5, elapsed: 0.5 },
          { attempt: 2, shortest: 0, longest: 1, elapsed: 1.5 },
          { attempt: 3, shortest: 0, longest: 2, elapsed: 3.5 },
          { attempt: 4, shortest: 0, longest: 4, elapsed: 7.5 },
          { attempt: 5, shortest: 0, longest: 8, elapsed: 15.5 },
          { attempt: 6, shortest: 0, longest: 16, elapsed: 31.5 },
          { attempt: 7, shortest: 0, longest: 20, elapsed: 51.5 },
          { attempt: 8, shortest: 0, longest: 20, elapsed: 71.5 },
        ],
      },
    },
    {
      title: 'No jitter',
      inputs: { retries: 5, base: 1, jitter: 'none' },
      outputs: {
        maxTotal: 31,
        expectedTotal: 31,
        cappedAt: null,
        schedule: [
          { attempt: 1, shortest: 1, longest: 1, elapsed: 1 },
          { attempt: 2, shortest: 2, longest: 2, elapsed: 3 },
          { attempt: 3, shortest: 4, longest: 4, elapsed: 7 },
          { attempt: 4, shortest: 8, longest: 8, elapsed: 15 },
          { attempt: 5, shortest: 16, longest: 16, elapsed: 31 },
        ],
      },
    },
    {
      title: 'Gentler growth, equal jitter',
      inputs: { retries: 6, base: 2, multiplier: 1.5, cap: 10, jitter: 'equal' },
      outputs: { maxTotal: 36.25, expectedTotal: 27.1875, minTotal: 18.125, cappedAt: 5 },
    },
  ],
});
