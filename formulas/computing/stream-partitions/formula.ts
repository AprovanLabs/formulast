import { check, defineFormula, f } from 'formulast';
import { up } from '../_shared/systems';

export default defineFormula({
  title: 'Stream partitions',
  summary:
    'Works out how many partitions an event log topic needs and how much storage it retains.',
  about:
    'In Kafka and similar logs, a partition is the unit of parallelism, and each partition feeds one consumer in a group. The count has to cover the target throughput on both the producing and the consuming side, so measure what one partition sustains in your setup. Adding partitions later remaps keys, so plan for future growth now. Storage is the average rate over the retention period, reduced by compression and multiplied by the replication factor. Indexes and segment overhead are left out. Sizes are decimal.',
  tags: [
    'kafka',
    'partitions',
    'event streaming',
    'topic',
    'retention',
    'consumer group',
    'kinesis shards',
    'system design',
    'how many kafka partitions',
  ],
  equation:
    'partitions = max(ceil(t ÷ p), ceil(t ÷ c), consumers)\nt = target throughput, p and c = per-partition producer and consumer throughput\nstorage = average rate × retention × replicas ÷ compression',
  sources: [
    {
      title:
        'Jun Rao, How to choose the number of topics/partitions in a Kafka cluster (Confluent)',
      url: 'https://www.confluent.io/blog/how-choose-number-topics-partitions-kafka-cluster/',
    },
  ],
  inputs: {
    events: f.number({ label: 'Average event rate', unit: 'events/s', min: 0.001, max: 1e10 }),
    eventSize: f.number({
      label: 'Average event size',
      unit: 'bytes',
      min: 1,
      max: 1e9,
      default: 1000,
    }),
    peak: f.number({
      label: 'Peak to average ratio',
      unit: '×',
      min: 1,
      max: 1000,
      step: 0.5,
      default: 2,
    }),
    producer: f.number({
      label: 'Producer throughput per partition',
      unit: 'MB/s',
      min: 0.001,
      max: 1e6,
      default: 10,
    }),
    consumer: f.number({
      label: 'Consumer throughput per partition',
      unit: 'MB/s',
      min: 0.001,
      max: 1e6,
      default: 5,
    }),
    retention: f.number({ label: 'Retention', unit: 'days', min: 0.01, max: 36500, default: 7 }),
    replicas: f.integer({ label: 'Replication factor', min: 1, max: 20, default: 3 }),
    growth: f.percent({ label: 'Planned growth', min: 0, max: 10000, default: 0 }),
    consumers: f.integer({
      label: 'Minimum consumers in a group',
      min: 1,
      max: 100000,
      default: 1,
      advanced: true,
    }),
    compression: f.number({
      label: 'Compression ratio on disk',
      unit: '×',
      min: 1,
      max: 100,
      default: 1,
      advanced: true,
      help: 'Original size divided by stored size. 1 means none.',
    }),
    brokers: f.optional(
      f.integer({ label: 'Brokers in the cluster', min: 1, max: 10000, advanced: true }),
    ),
  },
  outputs: {
    partitions: f.integer({ label: 'Partitions' }),
    limit: f.text({ label: 'Set by' }),
    target: f.number({ label: 'Target throughput', unit: 'MB/s' }),
    storage: f.number({ label: 'Retained storage, all replicas', unit: 'GB' }),
    perDay: f.number({ label: 'Stored per day, all replicas', unit: 'GB' }),
    perPartition: f.number({ label: 'Storage per partition replica', unit: 'GB' }),
    eventsPerPartition: f.number({ label: 'Peak events per partition', unit: 'events/s' }),
    totalReplicas: f.integer({ label: 'Partition replicas in the cluster' }),
    perBroker: f.optional(f.integer({ label: 'Most replicas on one broker' })),
    brokerStorage: f.optional(f.number({ label: 'Average storage per broker', unit: 'GB' })),
  },
  compute: (i) => {
    if (i.brokers !== null)
      check(
        i.brokers >= i.replicas,
        'There must be at least as many brokers as replicas.',
        'brokers',
      );
    const rate = i.events * (1 + i.growth / 100);
    const avg = (rate * i.eventSize) / 1e6;
    const target = avg * i.peak;
    const byP = up(target / i.producer);
    const byC = up(target / i.consumer);
    const partitions = Math.max(byP, byC, i.consumers);
    check(partitions <= 1e9, 'That needs over a billion partitions. Check the rates.', 'events');
    const limit =
      partitions > Math.max(byP, byC)
        ? 'Minimum consumers'
        : byC > byP
          ? 'Consumer throughput'
          : byP > byC
            ? 'Producer throughput'
            : 'Producer and consumer throughput';
    const perDay = ((avg * 86400) / 1000 / i.compression) * i.replicas;
    const storage = perDay * i.retention;
    const totalReplicas = partitions * i.replicas;
    return {
      partitions,
      limit,
      target,
      storage,
      perDay,
      perPartition: storage / totalReplicas,
      eventsPerPartition: (rate * i.peak) / partitions,
      totalReplicas,
      perBroker: i.brokers === null ? null : Math.ceil(totalReplicas / i.brokers),
      brokerStorage: i.brokers === null ? null : storage / i.brokers,
    };
  },
  examples: [
    {
      title: 'Clickstream topic',
      inputs: { events: 25000, eventSize: 1000, peak: 2, brokers: 6 },
      outputs: {
        partitions: 10,
        limit: 'Consumer throughput',
        target: 50,
        perDay: 6480,
        storage: 45360,
        perPartition: 1512,
        totalReplicas: 30,
        perBroker: 5,
        brokerStorage: 7560,
      },
    },
    {
      title: 'Producer-bound with compression',
      inputs: {
        events: 10000,
        eventSize: 2000,
        peak: 1,
        producer: 4,
        consumer: 20,
        retention: 3,
        replicas: 2,
        compression: 4,
        growth: 50,
      },
      outputs: {
        partitions: 8,
        limit: 'Producer throughput',
        target: 30,
        perDay: 1296,
        storage: 3888,
      },
    },
    {
      title: 'Small topic sized for its consumers',
      inputs: { events: 100, eventSize: 500, consumers: 6 },
      outputs: { partitions: 6, limit: 'Minimum consumers', storage: 90.72 },
    },
  ],
  refusals: [
    { inputs: { events: 100, replicas: 3, brokers: 2 }, message: 'at least as many brokers' },
  ],
});
