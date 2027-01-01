import { check, defineFormula, f } from 'formulast';

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];

export default defineFormula({
  title: 'BM25 score',
  summary: 'Ranks documents against a query with Okapi BM25 and shows what each term contributes.',
  about:
    'BM25 is the classic ranking function behind keyword search. Rare query terms weigh more, repeated terms give diminishing returns controlled by k1, and b sets how strongly long documents are penalized. The documents you enter form the whole collection, so scores from a handful of them differ from those of a large index. Text is lowercased and split into words without stemming or stop-word removal. The smoothed IDF used by Lucene never goes negative. The original Robertson IDF does for terms in more than half the documents. Lucene also drops the constant factor k1 + 1, which scales every score equally.',
  tags: [
    'bm25',
    'okapi bm25',
    'tf-idf',
    'keyword search',
    'relevance score',
    'information retrieval',
    'lucene',
    'how is bm25 calculated',
  ],
  equation:
    'score = Σ IDF(t) · f(t, d)(k1 + 1) ÷ (f(t, d) + k1(1 − b + b·|d| ÷ avgdl))\nIDF = ln(1 + (N − n + 0.5) ÷ (n + 0.5))\nRobertson IDF = ln((N − n + 0.5) ÷ (n + 0.5))',
  sources: [
    {
      title:
        'Robertson and Zaragoza, The Probabilistic Relevance Framework: BM25 and Beyond (2009)',
      url: 'https://doi.org/10.1561/1500000019',
    },
  ],
  inputs: {
    query: f.text({ label: 'Query', maxLength: 200 }),
    docs: f.text({
      label: 'Documents',
      multiline: true,
      maxLength: 10000,
      help: 'One document per line.',
    }),
    k1: f.number({ label: 'Term saturation k1', min: 0, max: 10, step: 0.1, default: 1.2 }),
    b: f.number({ label: 'Length normalization b', min: 0, max: 1, step: 0.05, default: 0.75 }),
    idf: f.choice({
      label: 'IDF variant',
      default: 'lucene',
      advanced: true,
      options: { lucene: 'Smoothed (Lucene)', classic: 'Original Robertson' },
    }),
  },
  outputs: {
    best: f.number({ label: 'Best score', decimals: 4 }),
    bestDoc: f.integer({ label: 'Best document' }),
    avgLength: f.number({ label: 'Average document length', unit: 'words', decimals: 1 }),
    ranking: f.table({
      label: 'Ranking',
      columns: {
        doc: f.integer({ label: 'Document' }),
        score: f.number({ label: 'Score', decimals: 4 }),
        length: f.integer({ label: 'Words' }),
        text: f.text({ label: 'Text' }),
      },
    }),
    terms: f.table({
      label: 'Contributions to the best document',
      columns: {
        term: f.text({ label: 'Term' }),
        df: f.integer({ label: 'Documents with term' }),
        weight: f.number({ label: 'IDF', decimals: 4 }),
        tf: f.integer({ label: 'Count' }),
        part: f.number({ label: 'Contribution', decimals: 4 }),
      },
    }),
  },
  compute: ({ query, docs, k1, b, idf }) => {
    const terms = [...new Set(words(query))];
    check(terms.length > 0, 'Enter a query with at least one word.', 'query');
    check(terms.length <= 20, 'Use at most 20 query terms.', 'query');
    const slot = new Map(terms.map((t, j) => [t, j]));
    const lines: string[] = [];
    const lens: number[] = [];
    const tf: number[][] = [];
    const df = terms.map(() => 0);
    for (const line of docs.split('\n')) {
      const ws = words(line);
      if (!ws.length) continue;
      check(lines.length < 100, 'Use at most 100 documents.', 'docs');
      const row = terms.map(() => 0);
      for (const w of ws) {
        const j = slot.get(w);
        if (j !== undefined) row[j]++;
      }
      row.forEach((c, j) => {
        if (c) df[j]++;
      });
      lines.push(line.trim());
      lens.push(ws.length);
      tf.push(row);
    }
    const N = lines.length;
    check(N > 0, 'Enter at least one document.', 'docs');
    const avg = lens.reduce((s, x) => s + x, 0) / N;
    const w = df.map((n) => Math.log((N - n + 0.5) / (n + 0.5) + (idf === 'lucene' ? 1 : 0)));
    const part = (d: number, j: number) => {
      const c = tf[d][j];
      return c ? (w[j] * c * (k1 + 1)) / (c + k1 * (1 - b + (b * lens[d]) / avg)) : 0;
    };
    const ranking = lines
      .map((t, d) => ({
        doc: d + 1,
        score: terms.reduce((s, _, j) => s + part(d, j), 0),
        length: lens[d],
        text: t.length > 80 ? `${t.slice(0, 79)}…` : t,
      }))
      .sort((x, y) => y.score - x.score || x.doc - y.doc);
    const top = ranking[0].doc - 1;
    return {
      best: ranking[0].score,
      bestDoc: top + 1,
      avgLength: avg,
      ranking,
      terms: terms.map((term, j) => ({
        term,
        df: df[j],
        weight: w[j],
        tf: tf[top][j],
        part: part(top, j),
      })),
    };
  },
  examples: [
    {
      title: 'Searching short sentences',
      inputs: {
        query: 'quick fox',
        docs: 'The quick brown fox jumps over the lazy dog\nA quick brown dog outpaces a quick fox\nThe lazy cat sleeps all day in the sun\nFoxes and dogs are both canines\nNever jump over a sleeping dog in the garden\nBrown bears eat fish in the river',
      },
      outputs: {
        best: 2.445346116,
        bestDoc: 2,
        avgLength: 8,
        ranking: [
          { doc: 2, score: 2.445346116 },
          { doc: 1, score: 1.959059648 },
          { doc: 3, score: 0 },
          { doc: 4, score: 0 },
          { doc: 5, score: 0 },
          { doc: 6, score: 0 },
        ],
      },
    },
    {
      title: 'Original IDF with k1 = 1.5',
      inputs: {
        query: 'lazy dog',
        docs: 'The quick brown fox jumps over the lazy dog\nA quick brown dog outpaces a quick fox\nThe lazy cat sleeps all day in the sun\nFoxes and dogs are both canines\nNever jump over a sleeping dog in the garden\nBrown bears eat fish in the river',
        k1: 1.5,
        idf: 'classic',
      },
      outputs: {
        best: 0.5564844165,
        bestDoc: 1,
        avgLength: 8,
        ranking: [
          { doc: 1, score: 0.5564844165 },
          { doc: 3, score: 0.5564844165 },
          { doc: 2, score: 0 },
          { doc: 4, score: 0 },
          { doc: 5, score: 0 },
          { doc: 6, score: 0 },
        ],
      },
    },
    {
      title: 'No length normalization',
      inputs: {
        query: 'river fish',
        docs: 'The quick brown fox jumps over the lazy dog\nA quick brown dog outpaces a quick fox\nThe lazy cat sleeps all day in the sun\nFoxes and dogs are both canines\nNever jump over a sleeping dog in the garden\nBrown bears eat fish in the river',
        b: 0,
      },
      outputs: {
        best: 3.080890082,
        bestDoc: 6,
        avgLength: 8,
        ranking: [
          { doc: 6, score: 3.080890082 },
          { doc: 1, score: 0 },
          { doc: 2, score: 0 },
          { doc: 3, score: 0 },
          { doc: 4, score: 0 },
          { doc: 5, score: 0 },
        ],
      },
    },
  ],
  refusals: [{ inputs: { query: '?!', docs: 'a b' }, message: 'at least one word' }],
});
