import { check, defineFormula, f } from 'formulast';
import { byteText, up } from '../_shared/systems';

const rate = (n: number, m: number, k: number) => (-Math.expm1((-k * n) / m)) ** k;

export default defineFormula({
  title: 'Bloom filter size',
  summary: 'Sizes a Bloom filter for a target false positive rate, or rates a filter of a given size.',
  about:
    'A Bloom filter answers “definitely not in the set” or “probably in the set” with a few bits per item. Each item sets k bits chosen by k hash functions. Size a new filter from the number of items and the false positive rate you can accept, or check how an existing filter behaves as it fills. Rounding k to a whole number can leave the actual rate slightly above the target. The formulas assume independent, uniform hashes and no deletions.',
  tags: [
    'bloom filter',
    'false positive rate',
    'probabilistic data structure',
    'hash functions',
    'membership test',
    'system design',
    'how big should a bloom filter be',
  ],
  equation:
    'm = −n ln p ÷ (ln 2)²\nk = (m ÷ n) ln 2\np = (1 − e^(−kn/m))^k',
  sources: [
    {
      title: 'Broder and Mitzenmacher, Network Applications of Bloom Filters: A Survey (2004)',
      url: 'https://www.eecs.harvard.edu/~michaelm/postscripts/im2005b.pdf',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Task',
      default: 'size',
      options: { size: 'Size a filter for a target rate', rate: 'Rate a filter of known size' },
    }),
    items: f.integer({ label: 'Items stored', min: 1, max: 1e12 }),
    target: f.percent({
      label: 'Target false positive rate',
      min: 1e-10,
      max: 50,
      step: 0.1,
      default: 1,
      when: { mode: 'size' },
    }),
    givenBits: f.optional(
      f.integer({ label: 'Filter size', unit: 'bits', min: 8, max: 1e15, when: { mode: 'rate' } }),
    ),
    givenHashes: f.optional(
      f.integer({
        label: 'Hash functions',
        min: 1,
        max: 64,
        when: { mode: 'rate' },
        help: 'Leave blank to use the best count for this size.',
      }),
    ),
  },
  outputs: {
    size: f.text({ label: 'Filter size' }),
    actual: f.percent({ label: 'False positive rate' }),
    bits: f.integer({ label: 'Bits', unit: 'bits' }),
    hashes: f.integer({ label: 'Hash functions' }),
    bestHashes: f.optional(f.integer({ label: 'Best hash count for this size' })),
    perItem: f.number({ label: 'Bits per item', decimals: 2 }),
    fill: f.percent({ label: 'Share of bits set', decimals: 1 }),
    capacity: f.integer({
      label: 'Items before reaching 1% errors',
      follows: { mode: { size: { label: 'Items before exceeding the target' } } },
    }),
  },
  headline: { mode: { rate: 'actual' } },
  compute: ({ mode, items, target, givenBits, givenHashes }) => {
    let m: number;
    let k: number;
    let limit = 0.01;
    if (mode === 'size') {
      limit = target / 100;
      const ideal = (-items * Math.log(limit)) / Math.LN2 ** 2;
      m = Math.max(1, up(ideal));
      k = Math.max(1, Math.round((ideal / items) * Math.LN2));
    } else {
      check(givenBits !== null, 'Enter the size of the filter in bits.', 'givenBits');
      m = givenBits;
      k = givenHashes ?? Math.min(64, Math.max(1, Math.round((m / items) * Math.LN2)));
    }
    const best = Math.max(1, Math.round((m / items) * Math.LN2));
    const capacity = Math.floor(((-m / k) * Math.log1p(-(limit ** (1 / k)))) * (1 + 1e-12));
    return {
      size: byteText(Math.ceil(m / 8), true),
      actual: rate(items, m, k) * 100,
      bits: m,
      hashes: k,
      bestHashes: mode === 'rate' ? best : null,
      perItem: m / items,
      fill: -Math.expm1((-k * items) / m) * 100,
      capacity,
    };
  },
  examples: [
    {
      title: 'A million items at 1%',
      inputs: { items: 1000000, target: 1 },
      outputs: { bits: 9585059, hashes: 7, actual: 1.00392146, perItem: 9.585059 },
    },
    {
      title: 'A thousand items at 0.1%',
      inputs: { items: 1000, target: 0.1 },
      outputs: { bits: 14378, hashes: 10, actual: 0.099982637 },
    },
    {
      title: 'Loose filter at 10%',
      inputs: { items: 10000, target: 10 },
      outputs: { bits: 47926, hashes: 3, actual: 10.071004 },
    },
    {
      title: 'Existing filter with five hashes',
      inputs: { mode: 'rate', items: 100000, givenBits: 1000000, givenHashes: 5 },
      outputs: { actual: 0.943092923, bestHashes: 7, capacity: 101535 },
    },
  ],
  refusals: [{ inputs: { mode: 'rate', items: 100 }, message: 'size of the filter' }],
});
