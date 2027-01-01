import {
  check,
  defineFormula,
  f,
  formatNumber,
  type Grid,
  refuse,
  round,
  type Scalar,
} from 'formulast';
import { writeCsv } from 'formulast/lib/csv';

const LIMIT = 10;
const RI = {
  classic: [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49],
  revised: [0, 0, 0, 0.52, 0.89, 1.11, 1.25, 1.35, 1.4, 1.45, 1.49],
};
const keyOf = (s: string) => s.trim().toLowerCase();

/** A judgment on Saaty's scale as a signed step: 3 means 3, -3 means 1/3. */
function step(x: number, where: string, field: string): number {
  if (Number.isInteger(x) && x >= 1 && x <= 9) return x;
  if (x > 0 && x < 1) {
    const k = Math.round(1 / x);
    // Rounded decimals such as 0.33 or 0.13 count as the nearest reciprocal.
    if (k >= 2 && k <= 9 && Math.abs(x - 1 / k) <= 0.0051) return -k;
  }
  return refuse(
    `${where}: ${formatNumber(x)} is not on Saaty's scale. Use a whole number from 1 to 9, or its reciprocal such as 1/3.`,
    field,
  );
}
const value = (s: number) => (s > 0 ? s : 1 / -s);

function cell(c: Scalar | null, where: string): number {
  if (c === null) return 0;
  if (typeof c === 'number') return step(c, where, 'matrix');
  if (typeof c === 'string') {
    const t = c.trim();
    if (!t) return 0;
    const frac = /^1\s*\/\s*([1-9])$/.exec(t);
    if (frac) return frac[1] === '1' ? 1 : -Number(frac[1]);
    if (t.length <= 20 && /^(\d+\.?\d*|\.\d+)$/.test(t)) return step(Number(t), where, 'matrix');
  }
  return refuse(
    `${where}: "${String(c).slice(0, 20)}" is not a judgment. Use 1 to 9 or a fraction such as 1/3.`,
    'matrix',
  );
}

type Pair = { first: string; second: string; strength: number };

function fromPairs(pairs: Pair[]) {
  check(pairs.length > 0, 'Add at least one comparison.', 'pairs');
  const index = new Map<string, number>();
  const names: string[] = [];
  const id = (raw: string, r: number) => {
    const n = raw.trim();
    check(n, `Row ${r + 1} needs two item names.`, 'pairs');
    let i = index.get(keyOf(n));
    if (i === undefined) {
      i = names.length;
      check(i < LIMIT, `Compare at most ${LIMIT} items at a time.`, 'pairs');
      index.set(keyOf(n), i);
      names.push(n);
    }
    return i;
  };
  const list = pairs.map((p, r) => {
    const i = id(p.first, r);
    const j = id(p.second, r);
    check(i !== j, `Row ${r + 1} compares "${names[i]}" with itself.`, 'pairs');
    return { i, j, s: step(p.strength, `Row ${r + 1}`, 'pairs') };
  });
  const S = names.map(() => new Array<number>(names.length).fill(0));
  for (const { i, j, s } of list) {
    check(!S[i][j], `"${names[i]}" and "${names[j]}" are compared more than once.`, 'pairs');
    S[i][j] = s;
    S[j][i] = s === 1 ? 1 : -s;
  }
  return { names, S };
}

const auto = (s: string, i: number) => !s || s === String(i + 1) || s === `Column ${i + 1}`;

function fromGrid(g: Grid) {
  const n = g.columns.length;
  const seen = new Set<string>();
  const names = g.columns.map((c, i) => {
    const col = c.trim();
    const row = (g.labels?.[i] ?? '').trim();
    let name = row || col;
    if (keyOf(row) !== keyOf(col)) {
      if (auto(row, i) && col) name = col;
      else if (!auto(col, i))
        refuse(
          `Row ${i + 1} is "${row}" but column ${i + 1} is "${col}". Use the same names in the same order.`,
          'matrix',
        );
    }
    check(name, `Name item ${i + 1}.`, 'matrix');
    check(
      !seen.has(keyOf(name)),
      `"${name}" appears twice. Give each item its own name.`,
      'matrix',
    );
    seen.add(keyOf(name));
    return name;
  });
  const S = g.rows.map((r, i) => r.map((c, j) => cell(c, `${names[i]} vs ${names[j]}`)));
  for (let i = 0; i < n; i++) {
    check(
      S[i][i] === 0 || S[i][i] === 1,
      `The diagonal cell for "${names[i]}" must be 1 or blank.`,
      'matrix',
    );
    for (let j = i + 1; j < n; j++) {
      const a = S[i][j];
      const b = S[j][i];
      if (a && b)
        check(
          a === (b === 1 ? 1 : -b),
          `${names[i]} vs ${names[j]} and ${names[j]} vs ${names[i]} disagree. Fill in only one of them.`,
          'matrix',
        );
      else if (a) S[j][i] = a === 1 ? 1 : -a;
      else if (b) S[i][j] = b === 1 ? 1 : -b;
    }
  }
  return { names, S };
}

/** Principal eigenvector of a positive matrix by repeated squaring. */
function priorities(A: number[][]): number[] {
  const n = A.length;
  let M = A;
  let w = new Array<number>(n).fill(1 / n);
  for (let it = 0; it < 40; it++) {
    const next = M.map(() => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const a = M[i][k];
        for (let j = 0; j < n; j++) next[i][j] += a * M[k][j];
      }
    const rows = next.map((r) => r.reduce((t, x) => t + x, 0));
    const total = rows.reduce((t, x) => t + x, 0);
    for (const r of next) for (let j = 0; j < n; j++) r[j] /= total;
    const v = rows.map((x) => x / total);
    const moved = Math.max(...v.map((x, i) => Math.abs(x - w[i])));
    w = v;
    M = next;
    if (moved < 1e-15) break;
  }
  return w;
}

const say = (a: string, b: string, x: number) => {
  const big = round(x >= 1 ? x : 1 / x, 1);
  if (big === 1) return `${a} and ${b} about equal`;
  const t = formatNumber(big);
  return x >= 1 ? `${a} over ${b} by ${t}` : `${b} over ${a} by ${t}`;
};
const said = (a: string, b: string, s: number) =>
  s === 1 ? `${a} and ${b} equal` : s > 0 ? `${a} over ${b} by ${s}` : `${b} over ${a} by ${-s}`;

const pair = (first: string, second: string, strength: number): Pair => ({
  first,
  second,
  strength,
});

function grid(names: string[], upper: (number | string)[]): Grid {
  const rows: (Scalar | null)[][] = names.map((_, i) => names.map((_, j) => (i === j ? 1 : null)));
  let k = 0;
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) rows[i][j] = upper[k++];
  return { columns: names, labels: names, rows };
}

const ten = Array.from({ length: LIMIT }, (_, i) => `I${i}`);

export default defineFormula({
  title: 'Pairwise comparison',
  summary:
    'Derives weights from judging items two at a time with the Analytic Hierarchy Process and checks how consistent the judgments are.',
  about:
    'Rate each pair on Saaty’s scale: 1 equal, 3 moderate, 5 strong, 7 very strong, 9 extreme, with 2, 4, 6, and 8 in between. Every pair of 2 to 10 items needs one judgment; missing pairs are not estimated, and this covers a single level of a hierarchy. Weights are the principal eigenvector of the comparison matrix. A consistency ratio up to 0.10 is the usual limit for acceptable judgments. The most inconsistent judgment is the one furthest, as a ratio, from what the weights imply. With three items all three judgments are equally off, so none is singled out. The implied value is a guide for review and can fall outside 1 to 9.',
  tags: [
    'ahp',
    'analytic hierarchy process',
    'pairwise comparison',
    'saaty',
    'consistency ratio',
    'criteria weights',
    'prioritization',
    'decision analysis',
    'weights',
    'how to weight criteria',
  ],
  equation:
    'A·w = λmax·w, with Σ w = 1\nCI = (λmax − n) ÷ (n − 1)\nCR = CI ÷ RI\nerror of a judgment = max(aᵢⱼ·wⱼ ÷ wᵢ, aⱼᵢ·wᵢ ÷ wⱼ)',
  sources: [
    { title: 'Saaty, The Analytic Hierarchy Process, McGraw-Hill, 1980' },
    {
      title:
        'Saaty, Decision making with the analytic hierarchy process, Int. J. Services Sciences, 2008',
      url: 'https://doi.org/10.1504/IJSSCI.2008.017590',
    },
    {
      title:
        'Saaty, Decision-making with the AHP: Why is the principal eigenvector necessary, 2003',
      url: 'https://doi.org/10.1016/S0377-2217(02)00227-8',
    },
    { title: 'Saaty, Theory and Applications of the Analytic Network Process, 2005, p. 31' },
  ],
  inputs: {
    entry: f.choice({
      label: 'Enter judgments as',
      options: { pairs: 'A list of pairs', grid: 'A square grid' },
      default: 'pairs',
    }),
    pairs: f.table({
      label: 'Comparisons',
      help: 'Put the preferred item first and rate how strongly, from 1 (equal) to 9 (extreme). A reciprocal such as 0.5 favors the second item.',
      when: { entry: 'pairs' },
      default: [],
      max: 45,
      columns: {
        first: f.text({ label: 'Preferred', maxLength: 60 }),
        second: f.text({ label: 'Over', maxLength: 60 }),
        strength: f.number({ label: 'Strength (1 to 9)', min: 0.11, max: 9, default: 1 }),
      },
    }),
    matrix: f.grid({
      label: 'Comparison grid',
      help: 'How much the row item is preferred to the column item: 1 to 9, or 1/2 to 1/9. Fill in one side; the other is mirrored.',
      when: { entry: 'grid' },
      square: true,
      labels: true,
      min: 2,
      max: LIMIT,
      minColumns: 2,
      maxColumns: LIMIT,
      default: grid(['A', 'B', 'C'], [1, 1, 1]),
    }),
    randomIndex: f.choice({
      label: 'Random index table',
      help: 'Saaty’s original 1980 values, or his later revised values.',
      options: {
        classic: 'Saaty 1980 (0.58, 0.90, 1.12…)',
        revised: 'Saaty 2005 (0.52, 0.89, 1.11…)',
      },
      default: 'classic',
      advanced: true,
    }),
  },
  outputs: {
    top: f.text({ label: 'Highest priority' }),
    topWeight: f.percent({ label: 'Its weight', decimals: 1 }),
    ratio: f.number({ label: 'Consistency ratio', decimals: 3 }),
    verdict: f.text({ label: 'Consistency' }),
    worst: f.optional(f.text({ label: 'Most inconsistent judgment' })),
    weights: f.table({
      label: 'Weights',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        item: f.text({ label: 'Item' }),
        weight: f.percent({ label: 'Weight', decimals: 1 }),
      },
    }),
    review: f.table({
      label: 'Judgments to review',
      help: 'The judgments furthest from what the weights imply. An error of 1 is perfectly consistent.',
      columns: {
        judgment: f.text({ label: 'You said' }),
        implied: f.text({ label: 'Weights imply' }),
        error: f.number({ label: 'Error', unit: '×', decimals: 2 }),
      },
    }),
    lambda: f.number({ label: 'Principal eigenvalue (λmax)', decimals: 3 }),
    index: f.number({ label: 'Consistency index', decimals: 3 }),
    ri: f.optional(f.number({ label: 'Random index', decimals: 2 })),
    comparisons: f.hidden(
      f.grid({
        label: 'Full comparison matrix',
        labels: true,
        of: f.number({ label: 'Judgment' }),
      }),
    ),
    csv: f.code({ label: 'Weights as CSV', syntax: 'csv' }),
  },
  chart: { type: 'bar', table: 'weights', x: 'item', y: ['weight'], title: 'Weights' },
  compute: ({ entry, pairs, matrix, randomIndex }) => {
    const field = entry === 'pairs' ? 'pairs' : 'matrix';
    const { names, S } = entry === 'pairs' ? fromPairs(pairs) : fromGrid(matrix);
    const n = names.length;
    const missing: string[] = [];
    let gaps = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        if (!S[i][j]) {
          gaps++;
          if (missing.length < 3) missing.push(`${names[i]} vs ${names[j]}`);
        }
    check(
      !gaps,
      `Every pair needs a judgment. Missing: ${missing.join(', ')}${gaps > 3 ? `, and ${gaps - 3} more` : ''}.`,
      field,
    );
    const A = S.map((r, i) => r.map((s, j) => (i === j ? 1 : value(s))));
    const w = priorities(A);
    let lambda = 0;
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let j = 0; j < n; j++) t += A[i][j] * w[j];
      lambda += t / w[i];
    }
    lambda = Math.max(n, lambda / n);
    if (lambda - n < 1e-12) lambda = n;
    const ci = (lambda - n) / (n - 1);
    const ri = n > 2 ? RI[randomIndex][n] : null;
    const cr = ri ? ci / ri : 0;

    const order = names.map((_, i) => i).sort((a, b) => w[b] - w[a] || a - b);
    const weights: { rank: number; item: string; weight: number }[] = [];
    for (let a = 0; a < n; ) {
      let b = a + 1;
      while (b < n && w[order[a]] - w[order[b]] <= 1e-10) b++;
      for (const i of order.slice(a, b).sort((x, y) => x - y))
        weights.push({ rank: a + 1, item: names[i], weight: w[i] * 100 });
      a = b;
    }
    const ties = weights.filter((x) => x.rank === 1);

    const errs: { i: number; j: number; e: number }[] = [];
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const e = (A[i][j] * w[j]) / w[i];
        errs.push({ i, j, e: e < 1 ? 1 / e : e });
      }
    const q = (e: number) => Math.round(e * 1e8);
    errs.sort((a, b) => q(b.e) - q(a.e) || a.i - b.i || a.j - b.j);
    const off = errs.filter((x) => x.e - 1 > 1e-9);
    const review = off.slice(0, 5).map(({ i, j, e }) => ({
      judgment: said(names[i], names[j], S[i][j]),
      implied: say(names[i], names[j], w[i] / w[j]),
      error: e,
    }));
    let worst: string | null = null;
    if (review.length) {
      const same = off.filter((x) => q(x.e) === q(off[0].e)).length;
      worst =
        same > 1
          ? `${same} judgments are equally inconsistent`
          : `${review[0].judgment} (weights imply ${review[0].implied})`;
    }

    return {
      top:
        ties.length === 1
          ? ties[0].item
          : ties.length === 2
            ? `Tie: ${ties[0].item} and ${ties[1].item}`
            : `Tie among ${ties.length} items`,
      topWeight: weights[0].weight,
      ratio: cr,
      verdict:
        n === 2
          ? 'Two items are always consistent'
          : cr <= 0.1
            ? 'Acceptable (0.10 or less)'
            : 'Too inconsistent (above 0.10). Review your judgments.',
      worst,
      weights,
      review,
      lambda,
      index: ci,
      ri,
      comparisons: { columns: names, labels: names, rows: A },
      csv: writeCsv([
        ['Rank', 'Item', 'Weight (%)'],
        ...weights.map((x) => [x.rank, x.item, Number(x.weight.toFixed(6))]),
      ]),
    };
  },
  checks: {
    'Weights total 100%': (o) => Math.abs(o.weights.reduce((t, x) => t + x.weight, 0) - 100) < 1e-8,
    'Consistency ratio is not negative': (o) => o.ratio >= 0,
  },
  probes: [
    {
      entry: 'grid',
      matrix: grid(
        ten,
        Array.from({ length: 45 }, (_, k) => (k % 2 ? `1/${(k % 9) + 1}` : ((k * 7) % 9) + 1)),
      ),
    },
    {
      entry: 'grid',
      matrix: grid(
        ten,
        Array.from({ length: 45 }, () => 9),
      ),
    },
  ],
  examples: [
    {
      title: 'Criteria for choosing a leader',
      inputs: {
        pairs: [
          pair('Experience', 'Education', 4),
          pair('Experience', 'Charisma', 3),
          pair('Experience', 'Age', 7),
          pair('Charisma', 'Education', 3),
          pair('Education', 'Age', 3),
          pair('Charisma', 'Age', 5),
        ],
      },
      tolerance: 0.06,
      outputs: {
        top: 'Experience',
        weights: [
          { item: 'Experience', weight: 54.8 },
          { item: 'Charisma', weight: 27.0 },
          { item: 'Education', weight: 12.7 },
          { item: 'Age', weight: 5.6 },
        ],
      },
    },
    {
      title: 'Saaty’s drink consumption example',
      inputs: {
        entry: 'grid',
        randomIndex: 'revised',
        matrix: grid(
          ['Coffee', 'Wine', 'Tea', 'Beer', 'Soda', 'Milk', 'Water'],
          [
            9,
            5,
            2,
            1,
            1,
            '1/2',
            '1/3',
            '1/9',
            '1/9',
            '1/9',
            '1/9',
            '1/3',
            '1/4',
            '1/3',
            '1/9',
            '1/2',
            1,
            '1/3',
            2,
            '1/2',
            '1/3',
          ],
        ),
      },
      tolerance: 0.06,
      outputs: {
        top: 'Water',
        weights: [
          { item: 'Water', weight: 32.7 },
          { item: 'Soda', weight: 19.0 },
          { item: 'Coffee', weight: 17.7 },
          { item: 'Milk', weight: 12.9 },
          { item: 'Beer', weight: 11.6 },
          { item: 'Tea', weight: 4.2 },
          { item: 'Wine', weight: 1.9 },
        ],
      },
    },
    {
      title: 'Candidate experience, revised index',
      inputs: {
        entry: 'grid',
        randomIndex: 'revised',
        matrix: grid(['Moll', 'Nell', 'Sue'], ['1/4', 4, 9]),
      },
      tolerance: 0.0006,
      outputs: { top: 'Nell', ratio: 0.035, ri: 0.52 },
    },
    {
      title: 'Contradictory vendor criteria',
      inputs: {
        pairs: [
          pair('Price', 'Reliability', 3),
          pair('Support', 'Price', 5),
          pair('Price', 'Features', 4),
          pair('Reliability', 'Support', 5),
          pair('Features', 'Reliability', 3),
          pair('Support', 'Features', 6),
        ],
      },
      outputs: {
        top: 'Support',
        topWeight: 33.358991,
        ratio: 1.257509,
        lambda: 7.395273,
        review: [{ judgment: 'Reliability over Support by 5', error: 5.937812 }, {}, {}, {}, {}],
      },
    },
    {
      title: 'Fully consistent judgments',
      inputs: {
        pairs: [
          pair('Remote', 'Hybrid', 2),
          pair('Remote', 'Office', 8),
          pair('Hybrid', 'Office', 4),
        ],
      },
      outputs: {
        top: 'Remote',
        ratio: 0,
        worst: null,
        weights: [{ weight: 800 / 13 }, { weight: 400 / 13 }, { weight: 100 / 13 }],
      },
    },
    {
      title: 'Just two items',
      inputs: { pairs: [pair('Cargo', 'Passenger', 0.2)] },
      outputs: { top: 'Passenger', topWeight: 500 / 6, ratio: 0, ri: null },
    },
  ],
  refusals: [
    {
      inputs: { pairs: [pair('A', 'B', 3), pair('B', 'C', 2)] },
      message: 'Missing: A vs C',
    },
    { inputs: { pairs: [pair('A', 'B', 2.5)] }, message: "not on Saaty's scale" },
  ],
});
