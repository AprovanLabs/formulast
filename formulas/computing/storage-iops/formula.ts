import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Storage IOPS',
  summary:
    'Converts among IOPS, throughput, block size, queue depth, and latency for a disk or volume.',
  about:
    'Throughput is the number of I/O operations per second times the size of each one. By Little’s law, IOPS also equals the number of requests outstanding divided by the time each takes. That relation holds only while latency stays constant; real devices slow down as the queue fills and hit ceilings on both IOPS and throughput. Enter those ceilings to see which one binds. Sizes and rates are binary, as most block storage is specified.',
  tags: [
    'iops',
    'throughput',
    'queue depth',
    'block size',
    'disk latency',
    'ssd',
    'ebs',
    'storage',
    'how to convert iops to mb/s',
  ],
  equation: 'throughput = IOPS × block size\nIOPS = queue depth ÷ latency',
  sources: [
    {
      title: 'Amazon EBS I/O characteristics and monitoring',
      url: 'https://docs.aws.amazon.com/ebs/latest/userguide/ebs-io-characteristics.html',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Start from',
      default: 'iops',
      options: {
        iops: 'IOPS',
        throughput: 'Throughput',
        queue: 'Queue depth and latency',
      },
    }),
    iops: f.optional(
      f.number({ label: 'IOPS', unit: 'IOPS', min: 0.01, max: 1e10, when: { from: 'iops' } }),
    ),
    throughput: f.optional(
      f.number({
        label: 'Throughput',
        unit: 'MiB/s',
        min: 0.001,
        max: 1e9,
        when: { from: 'throughput' },
      }),
    ),
    queue: f.optional(
      f.number({ label: 'Queue depth', min: 0.01, max: 1e7, when: { from: 'queue' } }),
    ),
    block: f.number({ label: 'Block size', unit: 'KiB', min: 0.5, max: 1048576, default: 16 }),
    latency: f.number({
      label: 'Average latency',
      unit: 'ms',
      min: 0.001,
      max: 1e5,
      step: 0.1,
      default: 1,
    }),
    maxIops: f.optional(
      f.number({ label: 'Device IOPS limit', unit: 'IOPS', min: 1, max: 1e10, advanced: true }),
    ),
    maxThroughput: f.optional(
      f.number({
        label: 'Device throughput limit',
        unit: 'MiB/s',
        min: 0.01,
        max: 1e9,
        advanced: true,
      }),
    ),
  },
  outputs: {
    rate: f.number({ label: 'Throughput', unit: 'MiB/s' }),
    ops: f.number({ label: 'IOPS', unit: 'IOPS' }),
    depth: f.number({ label: 'Average queue depth' }),
    megabytes: f.number({ label: 'Throughput in decimal units', unit: 'MB/s' }),
    megabits: f.number({ label: 'Throughput in bits', unit: 'Mbit/s' }),
    limitedBy: f.optional(f.text({ label: 'Limited by' })),
    crossover: f.optional(
      f.number({
        label: 'Block size where both limits meet',
        unit: 'KiB',
        help: 'Smaller blocks hit the IOPS limit first, larger ones the throughput limit.',
      }),
    ),
  },
  headline: { from: { throughput: 'ops', queue: 'ops' } },
  compute: (i) => {
    const kib = i.block;
    let ops: number;
    if (i.from === 'iops') {
      check(i.iops !== null, 'Enter the IOPS.', 'iops');
      ops = i.iops;
    } else if (i.from === 'throughput') {
      check(i.throughput !== null, 'Enter the throughput.', 'throughput');
      ops = (i.throughput * 1024) / kib;
    } else {
      check(i.queue !== null, 'Enter the queue depth.', 'queue');
      ops = i.queue / (i.latency / 1000);
    }
    let limitedBy: string | null = null;
    if (i.maxIops !== null || i.maxThroughput !== null) {
      const a = i.maxIops ?? Infinity;
      const b = i.maxThroughput === null ? Infinity : (i.maxThroughput * 1024) / kib;
      limitedBy = 'Neither limit';
      if (ops > Math.min(a, b)) {
        limitedBy = a <= b ? 'IOPS limit' : 'Throughput limit';
        ops = Math.min(a, b);
      }
    }
    const rate = (ops * kib) / 1024;
    const megabytes = (rate * 1048576) / 1e6;
    return {
      rate,
      ops,
      depth: (ops * i.latency) / 1000,
      megabytes,
      megabits: megabytes * 8,
      limitedBy,
      crossover:
        i.maxIops !== null && i.maxThroughput !== null
          ? (i.maxThroughput * 1024) / i.maxIops
          : null,
    };
  },
  examples: [
    {
      title: 'Database volume at 16 KiB',
      inputs: { iops: 8000, block: 16, latency: 0.5 },
      outputs: { rate: 125, depth: 4, megabytes: 131.072 },
    },
    {
      title: 'IOPS needed for 250 MiB/s',
      inputs: { from: 'throughput', throughput: 250, block: 256 },
      outputs: { ops: 1000, depth: 1 },
    },
    {
      title: 'SSD at queue depth 32',
      inputs: { from: 'queue', queue: 32, latency: 0.1, block: 4 },
      outputs: { ops: 320000, rate: 1250 },
    },
    {
      title: 'Capped by the throughput limit',
      inputs: { iops: 3000, block: 64, maxIops: 3000, maxThroughput: 125 },
      outputs: { ops: 2000, rate: 125, limitedBy: 'Throughput limit' },
    },
  ],
  refusals: [{ inputs: { from: 'queue' }, message: 'queue depth' }],
});
