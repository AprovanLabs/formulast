import { defineFormula, f } from 'formulast';
import { GIB } from '../_shared/ml';

const FORMATS = {
  float32: ['float32', 32],
  float16: ['float16', 16],
  int8: ['int8 (scalar quantized)', 8],
  int4: ['int4', 4],
  binary: ['binary (1 bit)', 1],
} as const;
type Format = keyof typeof FORMATS;

export default defineFormula({
  title: 'Embedding storage',
  summary: 'Estimates the memory needed to store embedding vectors and their search index.',
  about:
    'Raw vectors take dimensions times bytes per value. An HNSW graph index adds neighbor links on top: about twice M four-byte links per vector in the base layer and a little more in the upper layers. Quantizing to int8 cuts vector storage fourfold, and binary quantization 32-fold, at some cost in recall. Add the metadata kept beside each vector and any replicas. Engines differ in layout, so treat the overhead figure as a planning margin.',
  tags: [
    'embeddings',
    'vector database',
    'hnsw',
    'rag',
    'vector search',
    'index size',
    'quantization',
    'semantic search',
    'storage',
    'how much ram for embeddings',
  ],
  equation:
    'vectors = n × ceil(d × bits ÷ 8)\nHNSW links ≈ n × 2M × 4 bytes × 16/15\ntotal = (vectors + links + n × metadata) × (1 + overhead) × replicas',
  sources: [
    {
      title:
        'Malkov and Yashunin, Efficient and robust approximate nearest neighbor search using HNSW graphs (2018)',
      url: 'https://arxiv.org/abs/1603.09320',
    },
  ],
  inputs: {
    vectors: f.integer({ label: 'Number of vectors', min: 1, max: 1e13, step: 100000 }),
    dimensions: f.integer({ label: 'Dimensions', min: 1, max: 100000, default: 768 }),
    format: f.choice<Format>({
      label: 'Precision',
      default: 'float32',
      options: Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, v[0]])) as Record<
        Format,
        string
      >,
    }),
    index: f.choice({
      label: 'Index',
      default: 'hnsw',
      options: { hnsw: 'HNSW graph', flat: 'Flat (no index)' },
    }),
    metadata: f.number({
      label: 'Metadata per vector',
      unit: 'bytes',
      min: 0,
      max: 1e9,
      default: 0,
    }),
    replicas: f.integer({ label: 'Copies stored', min: 1, max: 100, default: 1 }),
    links: f.integer({
      label: 'HNSW links (M)',
      min: 2,
      max: 512,
      default: 16,
      advanced: true,
      when: { index: 'hnsw' },
    }),
    overhead: f.percent({ label: 'Overhead', min: 0, max: 500, default: 0, advanced: true }),
  },
  outputs: {
    total: f.number({ label: 'Total storage', unit: 'GiB', decimals: 2 }),
    raw: f.number({ label: 'Vectors', unit: 'GiB', decimals: 2 }),
    graph: f.number({ label: 'Index links', unit: 'GiB', decimals: 2 }),
    meta: f.number({ label: 'Metadata and overhead', unit: 'GiB', decimals: 2 }),
    perVector: f.number({ label: 'Bytes per vector', unit: 'bytes', decimals: 0 }),
    comparison: f.table({
      label: 'By precision',
      columns: {
        name: f.text({ label: 'Precision' }),
        size: f.number({ label: 'Total', unit: 'GiB', decimals: 2 }),
      },
    }),
  },
  compute: ({ vectors, dimensions, format, index, metadata, replicas, links, overhead }) => {
    const link = index === 'hnsw' ? (links * 8 * 16) / 15 : 0;
    const k = 1 + overhead / 100;
    const size = (fmt: Format) => Math.ceil((dimensions * FORMATS[fmt][1]) / 8);
    const scale = (vectors * replicas) / GIB;
    const all = (fmt: Format) => (size(fmt) + link + metadata) * k;
    const v = size(format);
    const per = all(format);
    return {
      total: per * scale,
      raw: v * scale,
      graph: link * scale,
      meta: (per - v - link) * scale,
      perVector: per,
      comparison: (Object.keys(FORMATS) as Format[]).map((fmt) => ({
        name: FORMATS[fmt][0],
        size: all(fmt) * scale,
      })),
    };
  },
  examples: [
    {
      title: 'Ten million document chunks',
      inputs: { vectors: 10000000, dimensions: 1024, metadata: 500 },
      outputs: { total: 44.07515128, raw: 38.14697266, perVector: 4732.533333 },
    },
    {
      title: 'One million flat vectors',
      inputs: { vectors: 1000000, dimensions: 1536, index: 'flat' },
      outputs: { total: 5.722045898, graph: 0, perVector: 6144 },
    },
    {
      title: 'Quantized and replicated',
      inputs: {
        vectors: 50000000,
        dimensions: 768,
        format: 'int8',
        replicas: 2,
        links: 32,
        overhead: 20,
      },
      outputs: { total: 116.3482666 },
    },
    {
      title: 'Binary vectors',
      inputs: { vectors: 1000, dimensions: 100, format: 'binary', index: 'flat' },
      outputs: { perVector: 13 },
    },
  ],
});
