import { check, defineFormula, f } from 'formulast';
import { tally, wordsOf } from '../_shared/words';

function grams(text: string, mode: string, fold: boolean): string[] {
  const t = fold ? text.toLowerCase() : text;
  if (mode === 'lines')
    return t
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  const chars = mode === 'chars';
  const w = chars ? [...t.replace(/\s+/g, ' ').trim()] : wordsOf(t);
  const n = mode === 'words' ? 1 : mode === 'pairs' ? 2 : 3;
  if (n === 1) return w;
  const sep = chars ? '' : ' ';
  if (w.length < n) return w.length ? [w.join(sep)] : [];
  const out: string[] = [];
  for (let i = 0; i + n <= w.length; i++)
    out.push(n === 2 ? w[i] + sep + w[i + 1] : w[i] + sep + w[i + 1] + sep + w[i + 2]);
  return out;
}

const preview = (xs: string[]) =>
  xs.length
    ? xs
        .slice(0, 50)
        .map((x) => (x.length > 80 ? `${x.slice(0, 80)}…` : x))
        .join(', ') + (xs.length > 50 ? `, … (${xs.length - 50} more)` : '')
    : 'None';

export default defineFormula({
  title: 'Text similarity',
  summary: 'Measures how much two texts overlap by the words or phrases they share.',
  about:
    'The Jaccard index is the number of items two texts share divided by the number found in either. Comparing single words ignores order; pairs or triples of words catch copied phrasing, and three-character pieces tolerate typos. Lines mode compares two lists, such as tags or email addresses. The overlap coefficient stays high when a short text is contained in a long one, and cosine similarity also weighs how often each item repeats. None of these understand synonyms or meaning.',
  tags: [
    'jaccard',
    'jaccard index',
    'text similarity',
    'plagiarism',
    'duplicate detection',
    'dice coefficient',
    'shingles',
    'how similar are two texts',
  ],
  equation:
    'Jaccard = |A ∩ B| ÷ |A ∪ B|\nDice = 2 |A ∩ B| ÷ (|A| + |B|)\noverlap = |A ∩ B| ÷ min(|A|, |B|)',
  inputs: {
    first: f.text({ label: 'First text', multiline: true, maxLength: 5000 }),
    second: f.text({ label: 'Second text', multiline: true, maxLength: 5000 }),
    compare: f.choice({
      label: 'Compare',
      default: 'words',
      options: {
        words: 'Single words',
        pairs: 'Word pairs',
        triples: 'Word triples',
        chars: 'Three-character pieces',
        lines: 'Whole lines',
      },
    }),
    ignoreCase: f.boolean({ label: 'Ignore case', default: true }),
  },
  outputs: {
    jaccard: f.percent({ label: 'Jaccard similarity', decimals: 1 }),
    dice: f.percent({ label: 'Sørensen–Dice coefficient', decimals: 1 }),
    overlap: f.percent({ label: 'Overlap coefficient', decimals: 1 }),
    cosine: f.percent({ label: 'Cosine similarity', decimals: 1 }),
    shared: f.integer({ label: 'Shared items' }),
    sizeA: f.integer({ label: 'Distinct items in first' }),
    sizeB: f.integer({ label: 'Distinct items in second' }),
    common: f.text({ label: 'In both' }),
    onlyA: f.text({ label: 'Only in first' }),
    onlyB: f.text({ label: 'Only in second' }),
  },
  compute: ({ first, second, compare, ignoreCase }) => {
    const A = tally(grams(first, compare, ignoreCase));
    const B = tally(grams(second, compare, ignoreCase));
    const sizeA = A.keys.length;
    const sizeB = B.keys.length;
    check(sizeA, 'The first text has nothing to compare.', 'first');
    check(sizeB, 'The second text has nothing to compare.', 'second');
    const both: string[] = [];
    const onlyA: string[] = [];
    const onlyB: string[] = [];
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (const v of A.counts) na += v * v;
    for (const v of B.counts) nb += v * v;
    let i = 0;
    let j = 0;
    while (i < sizeA || j < sizeB) {
      if (j === sizeB || (i < sizeA && A.keys[i] < B.keys[j])) onlyA.push(A.keys[i++]);
      else if (i === sizeA || A.keys[i] > B.keys[j]) onlyB.push(B.keys[j++]);
      else {
        dot += A.counts[i] * B.counts[j++];
        both.push(A.keys[i++]);
      }
    }
    const c = both.length;
    return {
      jaccard: (100 * c) / (sizeA + sizeB - c),
      dice: (200 * c) / (sizeA + sizeB),
      overlap: (100 * c) / Math.min(sizeA, sizeB),
      cosine: Math.min(100, (100 * dot) / Math.sqrt(na * nb)),
      shared: c,
      sizeA: sizeA,
      sizeB: sizeB,
      common: preview(both),
      onlyA: preview(onlyA),
      onlyB: preview(onlyB),
    };
  },
  examples: [
    {
      title: 'Two similar sentences',
      inputs: {
        first: 'The quick brown fox jumps over the lazy dog',
        second: 'A quick brown dog jumps over the sleepy fox',
      },
      outputs: {
        jaccard: 70,
        dice: 82.35294118,
        overlap: 87.5,
        cosine: 80.40302522,
        shared: 7,
        onlyA: 'lazy',
        onlyB: 'a, sleepy',
      },
    },
    {
      title: 'Word pairs',
      inputs: {
        first: 'The quick brown fox jumps over the lazy dog',
        second: 'A quick brown dog jumps over the sleepy fox',
        compare: 'pairs',
      },
      outputs: { jaccard: 23.07692308, common: 'jumps over, over the, quick brown' },
    },
    {
      title: 'Character trigrams',
      inputs: { first: 'night', second: 'right', compare: 'chars' },
      outputs: { jaccard: 50, common: 'ght, igh' },
    },
    {
      title: 'Contained list',
      inputs: { first: 'red\nblue', second: 'red\nblue\ngreen\ngold', compare: 'lines' },
      outputs: { jaccard: 50, overlap: 100, dice: 66.66666667 },
    },
  ],
  refusals: [{ inputs: { first: '!!!', second: 'hello' }, message: 'nothing to compare' }],
});
