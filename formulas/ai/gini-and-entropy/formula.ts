import { check, defineFormula, f, sum } from 'formulast';
import { entropyBits } from '../_shared/ml';

const gini = (c: number[]) => {
  const n = sum(c);
  return Math.max(0, 1 - sum(c.map((x) => (x / n) ** 2)));
};
const entropy = (c: number[]) => {
  const n = sum(c);
  return entropyBits(c.map((x) => x / n));
};

function readChild(text: string, k: number, i: number): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const c = parts.map(Number);
  check(c.length === k, `Branch ${i + 1} needs ${k} counts, one per class.`, 'branches');
  check(
    c.every((x) => Number.isFinite(x) && x >= 0 && x <= 1e12),
    `Branch ${i + 1} has a count that is not a non-negative number.`,
    'branches',
  );
  check(sum(c) > 0, `Branch ${i + 1} is empty.`, 'branches');
  return c;
}

export default defineFormula({
  title: 'Gini impurity and entropy',
  summary: 'Measures how mixed a set of classes is and how much a decision tree split purifies it.',
  about:
    'Decision trees choose the split that leaves the purest groups. Gini impurity, used by CART, is the chance that two items drawn with replacement have different classes. Entropy, used by ID3 and C4.5, measures the same disorder in bits. Both are zero for a pure node. To score a split, list the class counts in each branch; information gain is the drop from the parent’s entropy to the weighted average of the branches, and gain ratio discounts splits with many branches.',
  tags: [
    'gini',
    'gini impurity',
    'entropy',
    'information gain',
    'decision tree',
    'gain ratio',
    'id3',
    'cart',
    'random forest',
    'how to choose a tree split',
  ],
  equation:
    'Gini = 1 − Σ pᵢ²\nH = −Σ pᵢ log₂ pᵢ\ninformation gain = H(parent) − Σ (nⱼ ÷ n) H(childⱼ)\ngain ratio = gain ÷ H(branch sizes)',
  sources: [
    {
      title: 'Quinlan, Induction of decision trees (1986)',
      url: 'https://doi.org/10.1007/BF00116251',
    },
  ],
  inputs: {
    counts: f.list({
      label: 'Class counts in the node',
      of: f.number({ label: 'Count', min: 0, max: 1e12 }),
      min: 1,
      max: 50,
    }),
    branches: f.list({
      label: 'Class counts in each branch',
      of: f.text({ label: 'Branch', maxLength: 800 }),
      max: 20,
      default: [],
      help: 'Optional. One branch per line, such as “6, 2”. Branches must add up to the node.',
    }),
  },
  outputs: {
    gini: f.number({ label: 'Gini impurity', decimals: 4 }),
    entropy: f.number({ label: 'Entropy', unit: 'bits', decimals: 4 }),
    misclassification: f.number({ label: 'Misclassification rate', decimals: 4 }),
    gain: f.optional(f.number({ label: 'Information gain', unit: 'bits', decimals: 4 })),
    giniDrop: f.optional(f.number({ label: 'Gini decrease', decimals: 4 })),
    gainRatio: f.optional(f.number({ label: 'Gain ratio', decimals: 4 })),
    nodes: f.table({
      label: 'Branches',
      columns: {
        branch: f.integer({ label: 'Branch' }),
        size: f.number({ label: 'Items' }),
        g: f.number({ label: 'Gini', decimals: 4 }),
        h: f.number({ label: 'Entropy (bits)', decimals: 4 }),
      },
    }),
  },
  compute: ({ counts, branches }) => {
    const n = sum(counts);
    check(n > 0, 'The node needs at least one item.', 'counts');
    const g = gini(counts);
    const h = entropy(counts);
    const base = { gini: g, entropy: h, misclassification: 1 - Math.max(...counts) / n };
    const kids = branches.filter((b) => b.trim()).map((b, i) => readChild(b, counts.length, i));
    if (!kids.length) return { ...base, gain: null, giniDrop: null, gainRatio: null, nodes: [] };
    check(kids.length >= 2, 'A split needs at least two branches.', 'branches');
    counts.forEach((c, j) => {
      const s = sum(kids.map((k) => k[j]));
      check(
        Math.abs(s - c) <= 1e-9 * Math.max(1, c),
        `Class ${j + 1} has ${c} items in the node but ${s} across the branches.`,
        'branches',
      );
    });
    const nodes = kids.map((k, i) => ({ branch: i + 1, size: sum(k), g: gini(k), h: entropy(k) }));
    const gain = h - sum(nodes.map((c) => (c.size / n) * c.h));
    const splitInfo = entropy(kids.map(sum));
    return {
      ...base,
      gain,
      giniDrop: g - sum(nodes.map((c) => (c.size / n) * c.g)),
      gainRatio: splitInfo > 0 ? gain / splitInfo : null,
      nodes,
    };
  },
  examples: [
    {
      title: 'Play tennis, split on wind',
      inputs: { counts: [9, 5], branches: ['6, 2', '3, 3'] },
      outputs: { entropy: 0.94, gain: 0.048, nodes: [{ h: 0.811 }, { h: 1 }] },
      tolerance: 0.0006,
    },
    {
      title: 'Play tennis, split on outlook',
      inputs: { counts: [9, 5], branches: ['2, 3', '4, 0', '3, 2'] },
      outputs: {
        gini: 0.4591836735,
        gain: 0.2467498198,
        giniDrop: 0.1163265306,
        gainRatio: 0.1564275624,
      },
    },
    {
      title: 'Four equal classes',
      inputs: { counts: [10, 10, 10, 10] },
      outputs: { gini: 0.75, entropy: 2, misclassification: 0.75, gain: null },
    },
    { title: 'Pure node', inputs: { counts: [12, 0] }, outputs: { gini: 0, entropy: 0 } },
  ],
  refusals: [
    { inputs: { counts: [5, 5], branches: ['5, 0', '1, 5'] }, message: 'across the branches' },
  ],
});
