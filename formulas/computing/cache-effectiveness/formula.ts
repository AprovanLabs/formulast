import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Cache effectiveness',
  summary: 'Works out average latency and backend load for a cache at a given hit rate.',
  about:
    'A cache answers some requests quickly and passes the rest to a slower backend. In a look-aside cache every request checks the cache first, so a miss costs the lookup plus the backend time. In a processor cache the same sum is called average memory access time. Small gains at high hit rates matter a lot for the backend: going from 90% to 95% halves its load. The figures are averages and say nothing about tail latency, which stays near the miss time.',
  tags: [
    'cache hit ratio',
    'hit rate',
    'amat',
    'average memory access time',
    'miss penalty',
    'cdn',
    'redis',
    'system design',
    'average latency with a cache',
  ],
  equation:
    'look-aside: average = cache + (1 − h) × backend\ndirect: average = h × cache + (1 − h) × backend\nbackend load = requests × (1 − h)',
  sources: [
    {
      title: 'Hennessy and Patterson, Computer Architecture: A Quantitative Approach, appendix B',
    },
  ],
  inputs: {
    hitRate: f.percent({ label: 'Hit rate', min: 0, max: 100 }),
    cache: f.number({ label: 'Cache lookup time', unit: 'ms', min: 0.000001, max: 1e6, step: 0.1 }),
    backend: f.number({ label: 'Backend time', unit: 'ms', min: 0.000001, max: 1e7 }),
    requests: f.number({ label: 'Request rate', unit: 'req/s', min: 0, max: 1e12, default: 1000 }),
    pattern: f.choice({
      label: 'On a miss',
      default: 'aside',
      options: {
        aside: 'Cache is checked first (look-aside)',
        direct: 'Request goes straight to the backend',
      },
    }),
    capacity: f.optional(
      f.number({
        label: 'Backend capacity',
        unit: 'req/s',
        min: 0.001,
        max: 1e12,
        help: 'Optional. Used to find the lowest hit rate that keeps the backend within capacity.',
      }),
    ),
  },
  outputs: {
    average: f.number({ label: 'Average latency', unit: 'ms' }),
    miss: f.number({ label: 'Latency of a miss', unit: 'ms' }),
    speedup: f.number({ label: 'Speedup over no cache', unit: '×', decimals: 2 }),
    backendLoad: f.number({ label: 'Backend load', unit: 'req/s' }),
    served: f.number({ label: 'Served from cache', unit: 'req/s' }),
    inFlight: f.number({ label: 'Backend requests in flight' }),
    utilization: f.optional(f.percent({ label: 'Backend utilization', decimals: 1 })),
    needed: f.optional(f.percent({ label: 'Lowest hit rate for this backend', decimals: 2 })),
    comparison: f.table({
      label: 'At other hit rates',
      columns: {
        rate: f.percent({ label: 'Hit rate' }),
        latency: f.number({ label: 'Average latency', unit: 'ms' }),
        load: f.number({ label: 'Backend load', unit: 'req/s' }),
      },
    }),
  },
  compute: ({ hitRate, cache, backend, requests, pattern, capacity }) => {
    check(cache < backend, 'The cache lookup should be faster than the backend.', 'cache');
    const miss = pattern === 'aside' ? cache + backend : backend;
    const avg = (h: number) => h * cache + (1 - h) * miss;
    const h = hitRate / 100;
    const average = avg(h);
    const backendLoad = requests * (1 - h);
    return {
      average,
      miss,
      speedup: backend / average,
      backendLoad,
      served: requests * h,
      inFlight: (backendLoad * backend) / 1000,
      utilization: capacity === null ? null : (backendLoad / capacity) * 100,
      needed: capacity === null ? null : requests > capacity ? (1 - capacity / requests) * 100 : 0,
      comparison: [50, 80, 90, 95, 99].map((rate) => ({
        rate,
        latency: avg(rate / 100),
        load: requests * (1 - rate / 100),
      })),
    };
  },
  examples: [
    {
      title: 'Application cache at 90%',
      inputs: { hitRate: 90, cache: 1, backend: 50, requests: 5000, capacity: 1000 },
      outputs: {
        average: 6,
        miss: 51,
        backendLoad: 500,
        inFlight: 25,
        utilization: 50,
        needed: 80,
      },
    },
    {
      title: 'Straight to the backend on a miss',
      inputs: { hitRate: 80, cache: 5, backend: 200, requests: 2000, pattern: 'direct' },
      outputs: { average: 44, miss: 200, backendLoad: 400, inFlight: 80 },
    },
    {
      title: 'Every request hits',
      inputs: { hitRate: 100, cache: 2, backend: 100 },
      outputs: { average: 2, speedup: 50, backendLoad: 0 },
    },
  ],
  refusals: [
    { inputs: { hitRate: 90, cache: 10, backend: 5 }, message: 'faster than the backend' },
  ],
});
