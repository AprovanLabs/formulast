import { check, clamp, defineFormula, degrees, f } from 'formulast';
import { sameLength, vector } from '../_shared/ml';

export default defineFormula({
  title: 'Cosine similarity',
  summary: 'Measures how closely two vectors point the same way, regardless of their length.',
  about:
    'Cosine similarity compares the direction of two vectors: 1 means identical direction, 0 unrelated, and −1 opposite. It is the usual way to compare embeddings in semantic search and recommendation. What counts as a high score depends on the embedding model, so compare scores within one model. The dot product and Euclidean distance are given alongside for systems that rank by those instead.',
  tags: [
    'cosine similarity',
    'embeddings',
    'vector search',
    'semantic search',
    'dot product',
    'euclidean distance',
    'similarity',
    'rag',
    'how similar are two vectors',
  ],
  equation: 'cos θ = (a · b) ÷ (‖a‖ ‖b‖)\ncosine distance = 1 − cos θ',
  inputs: {
    a: vector('First vector'),
    b: vector('Second vector'),
  },
  outputs: {
    similarity: f.number({ label: 'Cosine similarity', decimals: 4 }),
    distance: f.number({ label: 'Cosine distance', decimals: 4 }),
    angle: f.number({ label: 'Angle', unit: '°', decimals: 2 }),
    dot: f.number({ label: 'Dot product' }),
    euclidean: f.number({ label: 'Euclidean distance' }),
    manhattan: f.number({ label: 'Manhattan distance' }),
    normA: f.number({ label: 'Length of first vector' }),
    normB: f.number({ label: 'Length of second vector' }),
  },
  compute: ({ a, b }) => {
    sameLength(a, b, 'b');
    let dot = 0;
    let aa = 0;
    let bb = 0;
    let sq = 0;
    let man = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
      sq += (a[i] - b[i]) ** 2;
      man += Math.abs(a[i] - b[i]);
    }
    check(aa > 0, 'The first vector is all zeros, so it has no direction.', 'a');
    check(bb > 0, 'The second vector is all zeros, so it has no direction.', 'b');
    const normA = Math.sqrt(aa);
    const normB = Math.sqrt(bb);
    const c = clamp(dot / normA / normB, -1, 1);
    return {
      similarity: c,
      distance: 1 - c,
      angle: degrees(Math.acos(c)),
      dot,
      euclidean: Math.sqrt(sq),
      manhattan: man,
      normA,
      normB,
    };
  },
  examples: [
    {
      title: 'Two short embeddings',
      inputs: { a: [0.12, -0.4, 0.33, 0.8, 0.05], b: [0.2, -0.1, 0.45, 0.6, -0.15] },
      outputs: {
        similarity: 0.8933982977,
        euclidean: 0.4368065934,
      },
    },
    {
      title: 'Word counts',
      inputs: { a: [3, 4, 0], b: [6, 8, 0] },
      outputs: { similarity: 1, dot: 50, euclidean: 5, manhattan: 7, normA: 5, normB: 10 },
    },
    {
      title: 'Perpendicular',
      inputs: { a: [1, 0], b: [0, 5] },
      outputs: { similarity: 0, angle: 90, distance: 1 },
    },
    {
      title: 'Opposite',
      inputs: { a: [1, 2], b: [-2, -4] },
      outputs: { similarity: -1, angle: 180 },
    },
  ],
  refusals: [{ inputs: { a: [0, 0], b: [1, 2] }, message: 'all zeros' }],
});
