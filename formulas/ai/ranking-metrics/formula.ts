import { check, defineFormula, f } from 'formulast';
import { numbers } from '../_shared/evalkit';

export default defineFormula({
  title: 'Ranking metrics',
  summary:
    'Scores a ranked list of search results with NDCG, reciprocal rank, precision, and recall at k.',
  about:
    'List the relevance of each result in the order the system returned it. Any grade above zero counts as relevant. NDCG compares the discounted gain of the list with the best possible order, so a strong result near the top matters most. Reciprocal rank looks only at the first relevant result; average it over many queries to get MRR, and do the same for average precision to get MAP. If some relevant items were never retrieved, enter the total number that exist so recall and NDCG account for them. Precision divides by k even when the list is shorter.',
  tags: [
    'ndcg',
    'mrr',
    'mean reciprocal rank',
    'precision at k',
    'recall at k',
    'mean average precision',
    'retrieval evaluation',
    'rag evaluation',
    'information retrieval',
    'how to calculate ndcg',
  ],
  equation:
    'DCG@k = Σᵢ≤ₖ gainᵢ ÷ log₂(i + 1)\nNDCG@k = DCG@k ÷ ideal DCG@k\nreciprocal rank = 1 ÷ rank of first relevant result\nprecision@k = hits ÷ k, recall@k = hits ÷ relevant\nAP@k = Σ (precision at each hit) ÷ min(k, relevant)',
  sources: [
    {
      title: 'Järvelin and Kekäläinen, Cumulated gain-based evaluation of IR techniques (2002)',
      url: 'https://doi.org/10.1145/582415.582418',
    },
    {
      title: 'Manning, Raghavan, and Schütze, Introduction to Information Retrieval, chapter 8',
    },
  ],
  inputs: {
    grades: numbers('Relevance in ranked order', {
      max: 1000,
      hi: 100,
      help: 'Use 1 for relevant and 0 otherwise, or graded scores such as 0 to 3.',
    }),
    k: f.integer({ label: 'Cutoff k', min: 1, max: 1000, default: 10 }),
    relevant: f.optional(
      f.integer({
        label: 'Total relevant items',
        min: 1,
        max: 1e9,
        help: 'Blank counts only the relevant items in the list.',
      }),
    ),
    gain: f.choice({
      label: 'Gain',
      default: 'linear',
      advanced: true,
      options: { linear: 'Grade itself', exp: '2^grade − 1' },
    }),
    missing: f.number({
      label: 'Grade of unretrieved items',
      min: 0.01,
      max: 100,
      default: 1,
      advanced: true,
      help: 'Used in the ideal ranking for relevant items missing from the list.',
    }),
  },
  outputs: {
    ndcg: f.number({ label: 'NDCG@k', decimals: 4 }),
    rr: f.number({ label: 'Reciprocal rank@k', decimals: 4 }),
    precision: f.percent({ label: 'Precision@k', decimals: 1 }),
    recall: f.percent({ label: 'Recall@k', decimals: 1 }),
    ap: f.number({ label: 'Average precision@k', decimals: 4 }),
    hit: f.boolean({ label: 'Any hit within k' }),
    firstRank: f.optional(f.integer({ label: 'Rank of first hit' })),
    dcg: f.number({ label: 'DCG@k', decimals: 4 }),
    ideal: f.number({ label: 'Ideal DCG@k', decimals: 4 }),
  },
  compute: ({ grades, k, relevant, gain, missing }) => {
    const g = (r: number) => (gain === 'exp' ? 2 ** r - 1 : r);
    const found = grades.filter((r) => r > 0);
    const total = relevant ?? found.length;
    check(
      total > 0,
      'No result is relevant. Enter the total number of relevant items.',
      'relevant',
    );
    check(
      total >= found.length,
      `The list already has ${found.length} relevant results.`,
      'relevant',
    );
    const extra = Math.min(total - found.length, k);
    const best = found.map(g);
    for (let n = 0; n < extra; n++) best.push(g(missing));
    best.sort((a, b) => b - a);
    const disc = (n: number) => Math.log2(n + 2);
    let dcg = 0;
    let ideal = 0;
    let hits = 0;
    let ap = 0;
    let first = 0;
    for (let n = 0; n < Math.min(k, best.length); n++) ideal += best[n] / disc(n);
    for (let n = 0; n < Math.min(k, grades.length); n++) {
      if (grades[n] <= 0) continue;
      dcg += g(grades[n]) / disc(n);
      hits++;
      ap += hits / (n + 1);
      if (!first) first = n + 1;
    }
    return {
      ndcg: dcg / ideal,
      rr: first ? 1 / first : 0,
      precision: (hits / k) * 100,
      recall: (hits / total) * 100,
      ap: ap / Math.min(k, total),
      hit: hits > 0,
      firstRank: first || null,
      dcg,
      ideal,
    };
  },
  examples: [
    {
      title: 'Graded search results',
      inputs: { grades: [3, 2, 3, 0, 1, 2, 0, 1], k: 6 },
      outputs: {
        ndcg: 0.9151582616,
        rr: 1,
        precision: 83.33333333,
        recall: 83.33333333,
        ap: 0.7722222222,
        dcg: 6.861126689,
        ideal: 7.497202371,
      },
    },
    {
      title: 'Retrieval with missed items',
      inputs: { grades: [0, 1, 1, 0, 1, 0, 0, 0, 1, 0], k: 10, relevant: 8 },
      outputs: {
        ndcg: 0.4600553639,
        rr: 0.5,
        precision: 40,
        recall: 50,
        ap: 0.2763888889,
        dcg: 1.818812556,
        ideal: 3.953464516,
      },
    },
    {
      title: 'Exponential gain',
      inputs: { grades: [3, 2, 3, 0, 1, 2, 0, 1], k: 5, gain: 'exp' },
      outputs: {
        ndcg: 0.8755943764,
        rr: 1,
        precision: 80,
        recall: 66.66666667,
        ap: 0.76,
        dcg: 12.77964207,
        ideal: 14.59539076,
      },
    },
    {
      title: 'No hits within k',
      inputs: { grades: [0, 0, 0, 1], k: 3 },
      outputs: { ndcg: 0, rr: 0, precision: 0, recall: 0, ap: 0, dcg: 0, ideal: 1, hit: false },
    },
  ],
  refusals: [{ inputs: { grades: [0, 0] }, message: 'No result is relevant' }],
});
