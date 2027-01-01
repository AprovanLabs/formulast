import { defineFormula, f } from 'formulast';
import { up } from '../_shared/systems';

export default defineFormula({
  title: 'Connection pool size',
  summary:
    'Sizes a database connection pool for a query rate and totals connections across instances.',
  about:
    'By Little’s law, the connections busy at any moment equal the query rate times how long each query holds a connection. Size each instance’s pool above that so bursts do not queue. A bigger pool does not make the database faster: the HikariCP guidance suggests keeping active connections near twice the database’s physical cores plus its effective spindle count. Count every instance, including those added during a rolling deploy, against the server’s connection limit.',
  tags: [
    'connection pool',
    'hikaricp',
    'pgbouncer',
    'max connections',
    'database',
    'postgres',
    'little’s law',
    'system design',
    'how many database connections',
  ],
  equation:
    'busy per instance = (rate ÷ instances) × hold time\npool = ceil(busy ÷ target utilization)\ntotal = pool × instances\ndatabase guide = 2 × cores + spindles',
  sources: [
    {
      title: 'HikariCP, About Pool Sizing',
      url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing',
    },
  ],
  inputs: {
    rate: f.number({
      label: 'Peak query rate, all instances',
      unit: 'queries/s',
      min: 0.001,
      max: 1e9,
    }),
    hold: f.number({
      label: 'Time each query holds a connection',
      unit: 'ms',
      min: 0.01,
      max: 1e7,
      help: 'For transactions, the whole time the connection is checked out.',
    }),
    instances: f.integer({ label: 'Application instances', min: 1, max: 100000, default: 4 }),
    utilization: f.percent({ label: 'Target pool utilization', min: 5, max: 100, default: 70 }),
    minimum: f.integer({
      label: 'Smallest pool per instance',
      min: 1,
      max: 10000,
      default: 2,
      advanced: true,
    }),
    limit: f.integer({
      label: 'Database connection limit',
      min: 1,
      max: 1e7,
      default: 100,
      help: 'Leave out connections reserved for administration and other services.',
    }),
    cores: f.integer({ label: 'Physical cores on the database', min: 1, max: 10000, default: 4 }),
    spindles: f.integer({
      label: 'Effective spindle count',
      min: 0,
      max: 1000,
      default: 1,
      advanced: true,
      help: '0 when the working set is fully cached.',
    }),
  },
  outputs: {
    pool: f.integer({ label: 'Pool size per instance' }),
    total: f.integer({ label: 'Total connections' }),
    verdict: f.text({ label: 'Against the connection limit' }),
    busy: f.number({ label: 'Busy connections per instance' }),
    busyTotal: f.number({ label: 'Busy connections in total' }),
    throughput: f.number({ label: 'Most the pools can carry', unit: 'queries/s' }),
    maxInstances: f.integer({ label: 'Instances the limit allows' }),
    guide: f.integer({ label: 'Suggested active database connections' }),
    advice: f.text({ label: 'Against that suggestion' }),
  },
  compute: (i) => {
    const t = i.hold / 1000;
    const busyTotal = i.rate * t;
    const busy = busyTotal / i.instances;
    const pool = Math.max(i.minimum, up(busy / (i.utilization / 100)));
    const total = pool * i.instances;
    const guide = 2 * i.cores + i.spindles;
    return {
      pool,
      total,
      verdict:
        total <= i.limit
          ? `Fits, with ${i.limit - total} spare`
          : `Over by ${total - i.limit}. Use a shared pooler or fewer instances.`,
      busy,
      busyTotal,
      throughput: total / t,
      maxInstances: Math.floor(i.limit / pool),
      guide,
      advice:
        busyTotal > guide
          ? 'More connections are busy than the database is likely to serve well.'
          : 'Busy connections stay within the suggestion.',
    };
  },
  examples: [
    {
      title: 'Web service on six instances',
      inputs: { rate: 1200, hold: 15, instances: 6, cores: 8, spindles: 1, limit: 200 },
      outputs: { busy: 3, pool: 5, total: 30, busyTotal: 18, maxInstances: 40, guide: 17 },
    },
    {
      title: 'Too many instances for the limit',
      inputs: { rate: 2000, hold: 50, instances: 20, utilization: 50, limit: 100 },
      outputs: { busy: 5, pool: 10, total: 200, maxInstances: 10, throughput: 4000 },
    },
    {
      title: 'Light traffic uses the minimum',
      inputs: { rate: 10, hold: 5, instances: 2, cores: 4, spindles: 1 },
      outputs: { pool: 2, total: 4, guide: 9, verdict: 'Fits, with 96 spare' },
    },
  ],
});
