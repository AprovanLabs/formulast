import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Rank fusion',
  summary: 'Merges several ranked lists into one using reciprocal rank fusion or a Borda count.',
  about:
    'Rank fusion combines results from systems whose scores aren’t comparable, such as keyword and vector search. Reciprocal rank fusion gives each item 1 ÷ (k + rank) from every list it appears in. The usual k of 60 keeps any single top hit from dominating; smaller values favor top positions. A Borda count instead awards points by how many items in the list rank below. Items missing from a list get nothing from it, repeats within a list count once, and ties go to the item with the better single rank.',
  tags: [
    'reciprocal rank fusion',
    'rrf',
    'hybrid search',
    'rank aggregation',
    'borda count',
    'ensemble ranking',
    'rag',
    'how to combine search results',
  ],
  equation: 'RRF(d) = Σ wᵢ ÷ (k + rankᵢ(d))\nBorda(d) = Σ wᵢ × (lengthᵢ − rankᵢ(d) + 1)',
  sources: [
    {
      title:
        'Cormack, Clarke, and Büttcher, Reciprocal rank fusion outperforms Condorcet and individual rank learning methods (2009)',
      url: 'https://doi.org/10.1145/1571941.1572114',
    },
  ],
  inputs: {
    lists: f.text({
      label: 'Ranked lists',
      multiline: true,
      maxLength: 10000,
      help: 'One list per line, best first, items separated by commas.',
    }),
    method: f.choice({
      label: 'Method',
      default: 'rrf',
      options: { rrf: 'Reciprocal rank fusion', borda: 'Borda count' },
    }),
    k: f.number({ label: 'Constant k', min: 0, max: 10000, default: 60, when: { method: 'rrf' } }),
    weights: f.list({
      label: 'Weight per list',
      of: f.number({ label: 'Weight', min: 0, max: 1000 }),
      max: 50,
      default: [],
      advanced: true,
      help: 'Leave empty to weight every list equally.',
    }),
    limit: f.integer({ label: 'Results to show', min: 1, max: 200, default: 20, advanced: true }),
  },
  outputs: {
    winner: f.text({ label: 'Top result' }),
    items: f.integer({ label: 'Distinct items' }),
    count: f.integer({ label: 'Lists merged' }),
    fused: f.table({
      label: 'Fused ranking',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        item: f.text({ label: 'Item' }),
        score: f.number({ label: 'Score', decimals: 5 }),
        lists: f.integer({ label: 'Lists' }),
        ranks: f.text({ label: 'Rank in each list' }),
      },
    }),
  },
  compute: ({ lists, method, k, weights, limit }) => {
    const parsed = lists
      .split('\n')
      .map((l) => {
        const seen = new Set<string>();
        for (const s of l.split(',')) if (s.trim()) seen.add(s.trim());
        return [...seen];
      })
      .filter((l) => l.length);
    check(parsed.length > 0, 'Enter at least one ranked list.', 'lists');
    check(parsed.length <= 50, 'Use at most 50 lists.', 'lists');
    check(
      !weights.length || weights.length === parsed.length,
      `Give ${parsed.length} weights or none.`,
      'weights',
    );
    const all = new Map<
      string,
      { item: string; score: number; n: number; best: number; at: string[] }
    >();
    parsed.forEach((l, j) => {
      const w = weights.length ? weights[j] : 1;
      l.forEach((item, r) => {
        let e = all.get(item);
        if (!e) {
          check(all.size < 1000, 'Use at most 1,000 distinct items.', 'lists');
          e = { item, score: 0, n: 0, best: r + 1, at: parsed.map(() => '–') };
          all.set(item, e);
        }
        e.score += w * (method === 'rrf' ? 1 / (k + r + 1) : l.length - r);
        e.n++;
        e.best = Math.min(e.best, r + 1);
        e.at[j] = String(r + 1);
      });
    });
    const sorted = [...all.values()].sort((a, b) => {
      const d = b.score - a.score;
      return Math.abs(d) > 1e-12 * Math.max(1, a.score) ? d : a.best - b.best;
    });
    return {
      winner: sorted[0].item,
      items: sorted.length,
      count: parsed.length,
      fused: sorted.slice(0, limit).map((e, r) => ({
        rank: r + 1,
        item: e.item,
        score: e.score,
        lists: e.n,
        ranks: e.at.join(', '),
      })),
    };
  },
  examples: [
    {
      title: 'Hybrid search over three retrievers',
      inputs: { lists: 'doc3, doc1, doc7, doc2\ndoc1, doc5, doc3, doc9\ndoc3, doc5, doc1' },
      outputs: {
        winner: 'doc3',
        items: 6,
        fused: [
          { item: 'doc3', score: 0.04865990112 },
          { item: 'doc1', score: 0.04839549075 },
          { item: 'doc5', score: 0.03225806452 },
          { item: 'doc7', score: 0.01587301587 },
          { item: 'doc2', score: 0.015625 },
          { item: 'doc9', score: 0.015625 },
        ],
      },
    },
    {
      title: 'Weighted lists with k = 10',
      inputs: {
        lists: 'doc3, doc1, doc7, doc2\ndoc1, doc5, doc3, doc9\ndoc3, doc5, doc1',
        k: 10,
        weights: [2, 1, 0.5],
      },
      outputs: {
        winner: 'doc3',
        items: 6,
        fused: [
          { item: 'doc3', score: 0.3041958042 },
          { item: 'doc1', score: 0.296037296 },
          { item: 'doc7', score: 0.1538461538 },
          { item: 'doc2', score: 0.1428571429 },
          { item: 'doc5', score: 0.125 },
          { item: 'doc9', score: 0.07142857143 },
        ],
      },
    },
    {
      title: 'Borda count',
      inputs: { lists: 'a, b, c\nb, c, a\nc, b, d', method: 'borda' },
      outputs: {
        winner: 'b',
        items: 4,
        fused: [
          { item: 'b', score: 7 },
          { item: 'c', score: 6 },
          { item: 'a', score: 4 },
          { item: 'd', score: 1 },
        ],
      },
    },
  ],
});
