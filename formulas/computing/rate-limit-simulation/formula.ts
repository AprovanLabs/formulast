import { check, defineFormula, f, readTime, refuse, round, sum } from 'formulast';
import { random } from 'formulast/lib/random';
import { ALGORITHMS, type Algorithm, limiter, peak } from './limits';

const MOST = 5000;
const LOGGED = 1000;
const DAY = 86400;
const LONGEST = 7 * DAY;
const ALL = Object.keys(ALGORITHMS) as Algorithm[];

/**
 * Reads timestamps in seconds or as clock times. Each clock time falls on the day that puts it
 * nearest the one before, so a drop of more than 12 hours passes midnight.
 */
function readTimes(text: string): number[] {
  const out: number[] = [];
  let clock: boolean | null = null;
  for (const raw of text.split(/[\s,;]+/)) {
    if (!raw) continue;
    check(out.length < MOST, `Give at most ${MOST} timestamps.`, 'times');
    const isClock = raw.includes(':');
    const t = isClock ? readTime(raw) : /^(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : null;
    if (t === null)
      refuse(
        `"${raw.slice(0, 20)}" isn't a timestamp. Use seconds such as 12.5 or clock times such as 09:30:15.`,
        'times',
      );
    check(
      clock === null || clock === isClock,
      'Use either seconds or clock times, not both.',
      'times',
    );
    clock = isClock;
    check(t <= 1e10, 'Timestamps must be below 10,000,000,000 seconds.', 'times');
    const before = out[out.length - 1];
    out.push(isClock && before !== undefined ? t + DAY * Math.round((before - t) / DAY) : t);
  }
  check(out.length, 'Give at least one timestamp.', 'times');
  out.sort((a, b) => a - b);
  const shift = out[0] < 0 ? DAY * Math.ceil(-out[0] / DAY) : 0;
  return shift ? out.map((t) => t + shift) : out;
}

/** A round interval that cuts `span` into at most 30 pieces. */
function interval(span: number) {
  for (let mag = 0.001; ; mag *= 10)
    for (const m of [1, 2, 5]) if (span / (m * mag) <= 30) return m * mag;
}

const SHORT: Record<Algorithm, string> = {
  bucket: 'Token bucket',
  fixed: 'Fixed window',
  log: 'Sliding log',
  counter: 'Sliding counter',
};

export default defineFormula({
  title: 'Rate limit simulation',
  summary: 'Shows which requests a token bucket or window limiter admits and rejects.',
  about:
    'Try a limit against steady traffic, bursts, or your own timestamps, and compare four algorithms on the same requests. The token bucket starts full and refills continuously at the limit per period. The fixed window counts requests in windows aligned to multiples of the period from time zero. The sliding log counts admitted requests in the last period, excluding one exactly a period old. The sliding counter estimates that from the current window plus a weighted share of the previous one, and admits when the estimate plus one is within the limit. Rejected requests use no allowance and aren’t retried. Random arrivals follow a Poisson process. Even arrivals sit at the middle of equal slots. Every comparison uses the bucket capacity you set. Each allowance point shows the lowest since the one before.',
  tags: [
    'rate limiting',
    'token bucket',
    'sliding window',
    'fixed window',
    'throttling',
    'api',
    '429 too many requests',
    'how many requests get dropped',
    'what rate limit should i set',
  ],
  equation:
    'bucket: tokens = min(capacity, tokens + Δt × limit ÷ period); admit if tokens ≥ 1\nfixed: admit if count in floor(t ÷ period) < limit\nlog: admit if admitted in (t − period, t] < limit\ncounter: estimate = previous × (1 − elapsed ÷ period) + current; admit if estimate + 1 ≤ limit',
  sources: [
    {
      title: 'RFC 2697, A Single Rate Three Color Marker (token bucket)',
      url: 'https://www.rfc-editor.org/rfc/rfc2697',
    },
    {
      title: 'Cloudflare, How we built rate limiting capable of scaling to millions of domains',
      url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/',
    },
  ],
  inputs: {
    limit: f.integer({ label: 'Requests allowed', min: 1, max: 100000 }),
    period: f.duration({
      label: 'Per period',
      unit: 's',
      min: 0.1,
      max: 86400,
      default: 60,
    }),
    algorithm: f.choice({ label: 'Algorithm', options: ALGORITHMS, default: 'bucket' }),
    burst: f.optional(
      f.integer({
        label: 'Token bucket capacity',
        min: 1,
        max: 100000,
        help: 'The largest burst the token bucket lets through at once, also used in the comparison. Blank uses the number of requests allowed.',
      }),
    ),
    traffic: f.choice({
      label: 'Traffic',
      options: { generated: 'Generated from phases', custom: 'My own timestamps' },
      default: 'generated',
    }),
    phases: f.table({
      label: 'Traffic phases',
      min: 1,
      max: 12,
      when: { traffic: 'generated' },
      help: 'Phases may overlap, so a burst can sit on top of background traffic.',
      columns: {
        start: f.number({ label: 'Starts at', unit: 's', min: 0, max: LONGEST, default: 0 }),
        length: f.number({ label: 'Lasts', unit: 's', min: 0.1, max: LONGEST }),
        rate: f.number({ label: 'Rate', unit: 'req/s', min: 0.001, max: 10000 }),
      },
    }),
    arrivals: f.choice({
      label: 'Arrivals',
      options: { even: 'Evenly spaced', random: 'Random (Poisson)' },
      default: 'even',
      when: { traffic: 'generated' },
    }),
    seed: f.seed({ when: { traffic: 'generated', arrivals: 'random' } }),
    times: f.bulk({
      label: 'Timestamps',
      maxLength: 50000,
      when: { traffic: 'custom' },
      help: 'Seconds or clock times such as 09:30:15, separated by spaces, commas, or new lines. List clock times in order: a drop of more than 12 hours, as from 23:59 to 00:01, means the next day.',
    }),
  },
  outputs: {
    share: f.percent({ label: 'Share admitted', decimals: 1 }),
    admitted: f.integer({ label: 'Admitted' }),
    rejected: f.integer({ label: 'Rejected' }),
    offered: f.integer({ label: 'Requests sent' }),
    busiest: f.integer({
      label: 'Most admitted within one period',
      help: 'The highest count in any stretch as long as the period. It can exceed the limit.',
    }),
    firstDrop: f.optional(f.number({ label: 'First rejection at', unit: 's', decimals: 2 })),
    longestWait: f.optional(
      f.duration({
        label: 'Longest retry wait',
        help: 'The longest a rejected request would have to wait for one request to be admitted.',
      }),
    ),
    intervals: f.table({
      label: 'Requests per interval',
      columns: {
        from: f.text({ label: 'Seconds' }),
        passed: f.integer({ label: 'Admitted' }),
        dropped: f.integer({ label: 'Rejected' }),
      },
    }),
    allowance: f.hidden(
      f.table({
        label: 'Allowance left',
        max: 300,
        columns: {
          at: f.number({ label: 'Time', unit: 's', decimals: 2 }),
          left: f.number({ label: 'Lowest left', decimals: 1 }),
        },
      }),
    ),
    compare: f.table({
      label: 'Algorithms compared',
      columns: {
        method: f.text({ label: 'Algorithm' }),
        passed: f.integer({ label: 'Admitted' }),
        dropped: f.integer({ label: 'Rejected' }),
        busiest: f.integer({ label: 'Most in one period' }),
      },
    }),
    requests: f.table({
      label: 'Each request',
      help: 'The first 1,000 requests.',
      max: LOGGED,
      columns: {
        n: f.integer({ label: '#' }),
        at: f.number({ label: 'Time', unit: 's', decimals: 3 }),
        ok: f.boolean({ label: 'Admitted' }),
        left: f.number({ label: 'Left after', decimals: 2 }),
        retry: f.optional(f.number({ label: 'Retry after', unit: 's', decimals: 3 })),
      },
    }),
  },
  chart: [
    {
      type: 'bar',
      table: 'intervals',
      title: 'Admitted and rejected over time',
      x: 'from',
      y: ['passed', 'dropped'],
      stacked: true,
    },
    {
      type: 'line',
      table: 'allowance',
      title: 'Lowest allowance left',
      x: 'at',
      y: ['left'],
    },
    {
      type: 'bar',
      table: 'compare',
      title: 'Same traffic, every algorithm',
      x: 'method',
      y: ['passed', 'dropped'],
      stacked: true,
      open: true,
    },
  ],
  compute: (i) => {
    let times: number[];
    let [from, to] = [0, 0];
    if (i.traffic === 'custom') {
      times = readTimes(i.times);
      from = times[0];
      to = times[times.length - 1];
      check(to - from <= LONGEST, 'Keep the timestamps within seven days of each other.', 'times');
    } else {
      const expected = sum(i.phases.map((p) => p.length * p.rate));
      check(
        expected <= MOST,
        `These phases send about ${Math.round(expected)} requests. Keep it to ${MOST} by shortening them or lowering the rate.`,
        'phases',
      );
      times = [];
      const r = random(i.seed);
      for (const p of i.phases) {
        const end = p.start + p.length;
        to = Math.max(to, end);
        if (i.arrivals === 'random') {
          for (
            let t = p.start + r.exponential(1 / p.rate);
            t < end;
            t += r.exponential(1 / p.rate)
          ) {
            check(
              times.length < MOST,
              `This draw passed ${MOST} requests. Lower the rate.`,
              'phases',
            );
            times.push(t);
          }
        } else {
          const n = Math.round(p.length * p.rate);
          for (let k = 0; k < n; k++) times.push(p.start + ((k + 0.5) * p.length) / n);
        }
      }
      check(
        times.length,
        'These phases send no requests. Lengthen them or raise the rate.',
        'phases',
      );
      times.sort((a, b) => a - b);
    }

    const policy = { limit: i.limit, period: i.period, burst: i.burst ?? i.limit };
    const span = to > from ? to - from : i.period;
    const width = interval(span);
    const base = Math.floor(from / width + 1e-9);
    const bins = Math.max(1, Math.ceil((from + span) / width - 1e-9) - base);
    const intervals = Array.from({ length: bins }, (_, k) => ({
      from: String(round((base + k) * width, 3)),
      passed: 0,
      dropped: 0,
    }));

    const lim = limiter(i.algorithm, policy);
    const per = bins <= 12 ? 5 : bins <= 30 ? 2 : 1;
    const SAMPLES = bins * per;
    const start = base * width;
    const allowance = [{ at: round(start, 4), left: round(lim.left(start), 3) }];
    let s = 1;
    // Allowance falls only when a request is decided, so these hold every low between samples.
    let low = Infinity;
    const sample = (until: number) => {
      while (s <= SAMPLES && (base + s / per) * width <= until) {
        const at = (base + s / per) * width;
        allowance.push({ at: round(at, 4), left: round(Math.min(low, lim.left(at)), 3) });
        low = Infinity;
        s++;
      }
    };

    const passed: number[] = [];
    const requests = [];
    let firstDrop: number | null = null;
    let longestWait: number | null = null;
    for (let k = 0; k < times.length; k++) {
      const t = times[k];
      // The last point stays open for requests that fall exactly on it.
      if (s < SAMPLES) sample(Math.min(t - 1e-12, (base + (SAMPLES - 0.5) / per) * width));
      const ok = lim.offer(t);
      const left = lim.left(t);
      low = Math.min(low, left);
      const bin = intervals[Math.min(bins - 1, Math.max(0, Math.floor(t / width + 1e-9) - base))];
      let retry: number | null = null;
      if (ok) {
        passed.push(t);
        bin.passed++;
      } else {
        bin.dropped++;
        retry = lim.wait(t);
        firstDrop ??= t;
        longestWait = Math.max(longestWait ?? 0, retry);
      }
      if (k < LOGGED)
        requests.push({
          n: k + 1,
          at: round(t, 4),
          ok,
          left: round(left, 3),
          retry: retry === null ? null : round(retry, 4),
        });
    }
    sample(Infinity);

    const busiest = peak(passed, i.period);
    const compare = ALL.map((a) => {
      let got = passed;
      if (a !== i.algorithm) {
        const other = limiter(a, policy);
        got = times.filter((t) => other.offer(t));
      }
      return {
        method: SHORT[a],
        passed: got.length,
        dropped: times.length - got.length,
        busiest: a === i.algorithm ? busiest : peak(got, i.period),
      };
    });

    return {
      share: (passed.length / times.length) * 100,
      admitted: passed.length,
      rejected: times.length - passed.length,
      offered: times.length,
      busiest,
      firstDrop,
      longestWait,
      intervals,
      allowance,
      compare,
      requests,
    };
  },
  checks: {
    'Every request is admitted or rejected': (o) =>
      o.admitted + o.rejected === o.offered &&
      sum(o.intervals.map((b) => b.passed)) === o.admitted &&
      sum(o.intervals.map((b) => b.dropped)) === o.rejected,
    'The sliding log never exceeds the limit': (o, i) => o.compare[2].busiest <= i.limit,
    'A fixed window admits at most twice the limit': (o, i) => o.compare[1].busiest <= 2 * i.limit,
    'The bucket admits no more than it holds and refills': (o, i) =>
      o.compare[0].busiest <= (i.burst ?? i.limit) + i.limit,
  },
  probes: [
    { phases: [{ start: 0, length: 500, rate: 10 }], limit: 5000, period: 600 },
    {
      phases: [{ start: 0, length: 400, rate: 10 }],
      arrivals: 'random',
      limit: 1000,
      period: 100,
      algorithm: 'counter',
    },
    {
      traffic: 'custom',
      times: Array.from({ length: 2500 }, (_, k) => String(1700000000 + k)).join(' '),
    },
  ],
  examples: [
    {
      title: 'API with two traffic spikes',
      inputs: {
        limit: 60,
        period: 60,
        burst: 40,
        phases: [
          { start: 0, length: 180, rate: 0.5 },
          { start: 50, length: 10, rate: 8 },
          { start: 140, length: 10, rate: 6 },
        ],
      },
      outputs: {
        offered: 230,
        admitted: 178,
        rejected: 52,
        busiest: 74,
        compare: [
          { passed: 178 },
          { passed: 150, busiest: 76 },
          { passed: 150, busiest: 60 },
          { passed: 149, busiest: 60 },
        ],
      },
    },
    {
      title: 'Burst across a fixed window edge',
      inputs: {
        limit: 4,
        period: 10,
        algorithm: 'fixed',
        traffic: 'custom',
        times: '8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 25',
      },
      outputs: {
        admitted: 9,
        busiest: 8,
        firstDrop: 12,
        longestWait: 8,
        compare: [{ passed: 6 }, { passed: 9 }, { passed: 5 }, { passed: 5 }],
      },
    },
    {
      title: 'Sliding counter over two minutes',
      inputs: {
        limit: 5,
        period: 60,
        algorithm: 'counter',
        traffic: 'custom',
        times: '0 1 2 3 4 50 55 60 70 75 80 90 100 110 119',
      },
      outputs: { admitted: 9, busiest: 5 },
    },
    {
      title: 'Sliding log on steady overload',
      inputs: {
        limit: 60,
        period: 60,
        algorithm: 'log',
        phases: [{ start: 0, length: 30, rate: 4 }],
      },
      outputs: { admitted: 60, rejected: 60, firstDrop: 15.125, longestWait: 45 },
    },
    {
      title: 'Random arrivals',
      inputs: {
        limit: 100,
        period: 60,
        arrivals: 'random',
        seed: 7,
        phases: [{ start: 0, length: 300, rate: 2 }],
      },
      outputs: {},
    },
  ],
  refusals: [
    {
      inputs: { limit: 10, phases: [{ start: 0, length: 1000, rate: 100 }] },
      message: 'Keep it to 5000',
    },
    { inputs: { limit: 10, traffic: 'custom', times: '1, soon' }, message: 'timestamp' },
  ],
});
