import { defineFormula, f } from 'formulast';

type Edit = { op: string; from: string; to: string; at: number };

export default defineFormula({
  title: 'Edit distance',
  summary: 'Counts the fewest single-character edits that turn one string into another.',
  about:
    'Levenshtein distance is the smallest number of insertions, deletions, and substitutions needed to change the first string into the second. Spell checkers and fuzzy search rely on it. Allowing swaps of neighboring characters gives the optimal string alignment variant of Damerau–Levenshtein distance, which treats a common typo as one edit. Similarity is one minus the distance divided by the longer length. When several edit paths tie, one of them is shown.',
  tags: [
    'levenshtein',
    'edit distance',
    'damerau',
    'fuzzy match',
    'string distance',
    'typo',
    'similarity',
    'diff',
    'how different are two strings',
  ],
  equation:
    'd(i, j) = min(d(i−1, j) + 1, d(i, j−1) + 1, d(i−1, j−1) + cost)\nsimilarity = 1 − d ÷ max(len a, len b)',
  sources: [
    {
      title: 'Wagner and Fischer, The String-to-String Correction Problem (1974)',
      url: 'https://doi.org/10.1145/321796.321811',
    },
  ],
  inputs: {
    source: f.text({ label: 'From', maxLength: 300 }),
    target: f.text({ label: 'To', maxLength: 300 }),
    swaps: f.boolean({ label: 'Count a swap of neighbors as one edit', default: false }),
    ignoreCase: f.boolean({ label: 'Ignore case', default: false }),
  },
  outputs: {
    distance: f.integer({ label: 'Edit distance' }),
    similarity: f.percent({ label: 'Similarity', decimals: 1 }),
    substitutions: f.integer({ label: 'Substitutions' }),
    insertions: f.integer({ label: 'Insertions' }),
    deletions: f.integer({ label: 'Deletions' }),
    transpositions: f.integer({ label: 'Swaps' }),
    edits: f.table({
      label: 'Edits',
      max: 300,
      columns: {
        at: f.integer({ label: 'Position' }),
        op: f.text({ label: 'Edit' }),
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
      },
    }),
  },
  compute: ({ source, target, swaps, ignoreCase }) => {
    const A = [...source];
    const B = [...target];
    const fold = (c: string) => (ignoreCase ? c.toLowerCase() : c);
    const a = A.map(fold);
    const b = B.map(fold);
    const n = a.length;
    const m = b.length;
    const W = m + 1;
    const d = new Int32Array((n + 1) * W);
    for (let j = 0; j <= m; j++) d[j] = j;
    for (let i = 1; i <= n; i++) {
      d[i * W] = i;
      for (let j = 1; j <= m; j++) {
        const k = i * W + j;
        let v = d[k - W - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
        if (d[k - W] + 1 < v) v = d[k - W] + 1;
        if (d[k - 1] + 1 < v) v = d[k - 1] + 1;
        if (
          swaps &&
          i > 1 &&
          j > 1 &&
          a[i - 1] === b[j - 2] &&
          a[i - 2] === b[j - 1] &&
          d[k - 2 * W - 2] + 1 < v
        )
          v = d[k - 2 * W - 2] + 1;
        d[k] = v;
      }
    }
    const edits: Edit[] = [];
    let i = n;
    let j = m;
    const tally = { Substitute: 0, Insert: 0, Delete: 0, Swap: 0 };
    const add = (op: keyof typeof tally, from: string, to: string) => {
      tally[op]++;
      edits.push({ at: i, op, from, to });
    };
    while (i > 0 || j > 0) {
      const v = d[i * W + j];
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && v === d[(i - 1) * W + j - 1]) {
        i--;
        j--;
      } else if (
        swaps &&
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1] &&
        v === d[(i - 2) * W + j - 2] + 1
      ) {
        i--;
        add('Swap', A[i - 1] + A[i], B[j - 2] + B[j - 1]);
        i--;
        j -= 2;
      } else if (i > 0 && j > 0 && v === d[(i - 1) * W + j - 1] + 1) {
        add('Substitute', A[i - 1], B[j - 1]);
        i--;
        j--;
      } else if (i > 0 && v === d[(i - 1) * W + j] + 1) {
        add('Delete', A[i - 1], '');
        i--;
      } else {
        i++;
        add('Insert', '', B[j - 1]);
        i--;
        j--;
      }
    }
    const distance = d[n * W + m];
    const longest = Math.max(n, m);
    return {
      distance,
      similarity: longest ? (1 - distance / longest) * 100 : 100,
      substitutions: tally.Substitute,
      insertions: tally.Insert,
      deletions: tally.Delete,
      transpositions: tally.Swap,
      edits: edits.reverse(),
    };
  },
  examples: [
    {
      title: 'Kitten to sitting',
      inputs: { source: 'kitten', target: 'sitting' },
      outputs: {
        distance: 3,
        substitutions: 2,
        insertions: 1,
        deletions: 0,
        similarity: 57.14285714,
      },
    },
    {
      title: 'Saturday to Sunday',
      inputs: { source: 'Saturday', target: 'Sunday' },
      outputs: { distance: 3, deletions: 2, substitutions: 1 },
    },
    {
      title: 'Swapped letters',
      inputs: { source: 'recieve', target: 'receive', swaps: true },
      outputs: { distance: 1, transpositions: 1 },
    },
    {
      title: 'Same typo without swaps',
      inputs: { source: 'recieve', target: 'receive' },
      outputs: { distance: 2 },
    },
    {
      title: 'Intention to execution',
      inputs: { source: 'INTENTION', target: 'execution', ignoreCase: true },
      outputs: { distance: 5 },
    },
  ],
});
